import logging
import re
import uuid
from functools import lru_cache

import fitz
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pydantic import BaseModel
from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    FieldCondition,
    Filter,
    FilterSelector,
    MatchAny,
    MatchValue,
    PointStruct,
    VectorParams,
)

from app.auth import get_allowed_access_levels
from app.config import get_settings
from app.schemas import ChatQueryResponse, Citation, DocumentInfo, Role

logger = logging.getLogger("nexatech.rag")
if not logger.handlers:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")

ACCESS_DENIED_MESSAGE = "No relevant information was found in the documents accessible to your role."

_STOPWORDS = {
    "the", "and", "for", "with", "from", "that", "this", "what", "when", "where",
    "which", "every", "list", "exact", "mentioned", "nexatech", "solutions",
    "document", "documents", "handbook", "policy", "report", "2026", "are", "was",
    "were", "have", "has", "how", "many", "much", "does", "can", "into", "about",
}

SYSTEM_PROMPT = (
    "You are NexaTech Solutions' internal enterprise knowledge assistant. "
    "Answer the user's question strictly and exclusively using the provided numbered context chunks. "
    "Do not use prior knowledge, speculate, or extrapolate beyond what is explicitly stated.\n\n"
    "Output rules:\n"
    "1. Return valid JSON with keys: has_answer (bool), answer (string), used_chunk_ids (list of strings).\n"
    "2. In used_chunk_ids, include ONLY the chunk IDs (e.g. ['C1', 'C3']) that directly support facts in your answer.\n"
    "3. NEVER include a source footer such as '*(Source: ...)*' in the answer text; the UI renders citations separately.\n"
    "4. If the provided chunks do NOT contain enough information to answer the question, set has_answer to false, "
    "answer to '', and used_chunk_ids to []."
)


class GroundedLLMOutput(BaseModel):
    has_answer: bool
    answer: str
    used_chunk_ids: list[str]


@lru_cache
def get_qdrant_client() -> QdrantClient:
    settings = get_settings()
    return QdrantClient(path=settings.qdrant_path)


def _get_provider() -> str:
    provider = get_settings().llm_provider.strip().lower()
    if provider not in {"openai", "gemini"}:
        raise ValueError(f"Unsupported LLM_PROVIDER: {provider}. Use 'openai' or 'gemini'.")
    return provider


def _extract_terms(text: str) -> set[str]:
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return {t for t in tokens if len(t) >= 3 and t not in _STOPWORDS}


def embed_texts(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    settings = get_settings()
    provider = _get_provider()

    if provider == "openai":
        if not settings.openai_api_key:
            raise RuntimeError("OPENAI_API_KEY is not configured in .env")
        from openai import OpenAI

        client = OpenAI(api_key=settings.openai_api_key)
        resp = client.embeddings.create(model=settings.openai_embedding_model, input=texts)
        return [item.embedding for item in resp.data]

    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured in .env")
    from google import genai

    client = genai.Client(api_key=settings.gemini_api_key)
    resp = client.models.embed_content(model=settings.gemini_embedding_model, contents=texts)
    return [emb.values for emb in resp.embeddings]


def embed_query(text: str) -> list[float]:
    return embed_texts([text])[0]


def generate_answer(query: str, context_blocks: list[dict]) -> GroundedLLMOutput:
    settings = get_settings()
    provider = _get_provider()

    formatted_context = "\n\n".join(
        f"[{b['chunk_id']} | File: {b['filename']} | Page {b['page']}]\n{b['text']}"
        for b in context_blocks
    )
    user_prompt = f"Context:\n{formatted_context}\n\nQuestion: {query}"

    if provider == "openai":
        if not settings.openai_api_key:
            raise RuntimeError("OPENAI_API_KEY is not configured in .env")
        from openai import OpenAI

        client = OpenAI(api_key=settings.openai_api_key)
        resp = client.chat.completions.create(
            model=settings.openai_chat_model,
            temperature=0.0,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
        )
        return GroundedLLMOutput.model_validate_json(resp.choices[0].message.content or "{}")

    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured in .env")
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=settings.gemini_api_key)
    resp = client.models.generate_content(
        model=settings.gemini_chat_model,
        contents=user_prompt,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            temperature=0.0,
            response_mime_type="application/json",
            response_schema=GroundedLLMOutput,
        ),
    )
    return GroundedLLMOutput.model_validate_json(resp.text or "{}")


def ensure_collection(vector_size: int) -> None:
    settings = get_settings()
    client = get_qdrant_client()
    existing = {c.name for c in client.get_collections().collections}
    if settings.qdrant_collection not in existing:
        client.create_collection(
            collection_name=settings.qdrant_collection,
            vectors_config=VectorParams(size=vector_size, distance=Distance.COSINE),
        )


def _build_role_filter(role: Role) -> Filter:
    allowed = get_allowed_access_levels(role)
    return Filter(
        must=[
            FieldCondition(
                key="access_level",
                match=MatchAny(any=allowed),
            )
        ]
    )


def index_pdf_bytes(pdf_bytes: bytes, filename: str, access_level: Role) -> tuple[int, int]:
    settings = get_settings()
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=settings.chunk_size,
        chunk_overlap=settings.chunk_overlap,
    )

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    chunks: list[dict] = []
    pages_processed = len(doc)

    try:
        for page_idx, page in enumerate(doc):
            text = page.get_text("text").strip()
            if not text:
                continue
            for piece in splitter.split_text(text):
                cleaned = piece.strip()
                if cleaned:
                    chunks.append(
                        {
                            "text": cleaned,
                            "page": page_idx + 1,
                            "filename": filename,
                            "access_level": access_level,
                        }
                    )
    finally:
        doc.close()

    if not chunks:
        raise ValueError(f"No extractable text found in '{filename}'.")

    vectors = embed_texts([c["text"] for c in chunks])
    ensure_collection(len(vectors[0]))

    points = [
        PointStruct(
            id=str(uuid.uuid4()),
            vector=vec,
            payload=chunk,
        )
        for chunk, vec in zip(chunks, vectors)
    ]

    client = get_qdrant_client()
    client.upsert(collection_name=settings.qdrant_collection, points=points)
    return pages_processed, len(points)


def list_accessible_documents(role: Role) -> list[DocumentInfo]:
    settings = get_settings()
    client = get_qdrant_client()
    existing = {c.name for c in client.get_collections().collections}
    if settings.qdrant_collection not in existing:
        return []

    role_filter = _build_role_filter(role)
    doc_stats: dict[tuple[str, Role], dict] = {}
    offset = None

    while True:
        records, next_offset = client.scroll(
            collection_name=settings.qdrant_collection,
            scroll_filter=role_filter,
            limit=256,
            offset=offset,
            with_payload=True,
            with_vectors=False,
        )
        for rec in records:
            payload = rec.payload or {}
            fname = payload.get("filename")
            level = payload.get("access_level")
            page = payload.get("page")
            if not fname or not level:
                continue
            key = (fname, level)
            if key not in doc_stats:
                doc_stats[key] = {"pages": set(), "chunks": 0}
            if isinstance(page, int):
                doc_stats[key]["pages"].add(page)
            doc_stats[key]["chunks"] += 1

        if next_offset is None:
            break
        offset = next_offset

    return sorted(
        [
            DocumentInfo(
                filename=fname,
                access_level=level,
                page_count=len(stats["pages"]),
                chunk_count=stats["chunks"],
            )
            for (fname, level), stats in doc_stats.items()
        ],
        key=lambda d: (d.access_level, d.filename),
    )


def delete_document_chunks(filename: str, access_level: Role) -> int:
    settings = get_settings()
    client = get_qdrant_client()
    existing = {c.name for c in client.get_collections().collections}
    if settings.qdrant_collection not in existing:
        return 0

    doc_filter = Filter(
        must=[
            FieldCondition(key="filename", match=MatchValue(value=filename)),
            FieldCondition(key="access_level", match=MatchValue(value=access_level)),
        ]
    )
    count = client.count(
        collection_name=settings.qdrant_collection,
        count_filter=doc_filter,
        exact=True,
    ).count
    if count == 0:
        return 0

    client.delete(
        collection_name=settings.qdrant_collection,
        points_selector=FilterSelector(filter=doc_filter),
        wait=True,
    )
    logger.info("Deleted document chunks | file=%s | level=%s | chunks=%d", filename, access_level, count)
    return count


def query_knowledge_base(query: str, role: Role) -> ChatQueryResponse:
    settings = get_settings()
    client = get_qdrant_client()
    existing = {c.name for c in client.get_collections().collections}
    if settings.qdrant_collection not in existing:
        return ChatQueryResponse(answer=ACCESS_DENIED_MESSAGE, citations=[], access_denied=True)

    # Step A & B: Embed query and run Qdrant search with strict metadata pre-filtering
    query_vector = embed_query(query)
    role_filter = _build_role_filter(role)
    candidate_limit = max(settings.top_k * 3, 12)

    search_result = client.query_points(
        collection_name=settings.qdrant_collection,
        query=query_vector,
        query_filter=role_filter,
        limit=candidate_limit,
        with_payload=True,
    )
    hits = search_result.points

    # Step C: Strict similarity guardrail — block LLM call if no authorized hits or below threshold
    if not hits or hits[0].score < settings.similarity_threshold:
        logger.info("Query blocked by threshold guardrail | role=%s | hits=%d | top_score=%.4f",
                    role, len(hits), hits[0].score if hits else 0.0)
        return ChatQueryResponse(answer=ACCESS_DENIED_MESSAGE, citations=[], access_denied=True)

    # Hybrid re-ranking: combine dense vector score with domain-term keyword overlap
    query_terms = _extract_terms(query)
    ranked_candidates: list[dict] = []
    for h in hits:
        if h.score < settings.similarity_threshold:
            continue
        payload = h.payload or {}
        text = payload.get("text", "")
        kw_score = (
            len(query_terms & _extract_terms(text)) / len(query_terms)
            if query_terms
            else 0.0
        )
        hybrid_score = 0.75 * float(h.score) + 0.25 * kw_score
        ranked_candidates.append(
            {
                "filename": payload.get("filename", "unknown.pdf"),
                "access_level": payload.get("access_level", "unknown"),
                "page": int(payload.get("page", 1)),
                "text": text,
                "vector_score": float(h.score),
                "hybrid_score": hybrid_score,
            }
        )

    ranked_candidates.sort(key=lambda c: c["hybrid_score"], reverse=True)
    top_blocks = ranked_candidates[: settings.top_k]

    for idx, b in enumerate(top_blocks, start=1):
        b["chunk_id"] = f"C{idx}"
        logger.info(
            "Retrieved chunk | role=%s | id=%s | file=%s | level=%s | page=%d | vec=%.4f | hybrid=%.4f",
            role, b["chunk_id"], b["filename"], b["access_level"], b["page"], b["vector_score"], b["hybrid_score"],
        )

    # Step D: Grounded structured generation using only authorized pre-filtered chunks
    llm_out = generate_answer(query, top_blocks)
    chunk_by_id = {b["chunk_id"]: b for b in top_blocks}
    used_blocks = [chunk_by_id[cid] for cid in llm_out.used_chunk_ids if cid in chunk_by_id]

    if not llm_out.has_answer or not llm_out.answer.strip() or not used_blocks:
        logger.info("LLM reported no grounded answer | role=%s | has_answer=%s", role, llm_out.has_answer)
        return ChatQueryResponse(answer=ACCESS_DENIED_MESSAGE, citations=[], access_denied=True)

    citations = [
        Citation(
            filename=b["filename"],
            page=b["page"],
            snippet=b["text"][:240] + ("..." if len(b["text"]) > 240 else ""),
            score=round(b["vector_score"], 3),
        )
        for b in used_blocks
    ]

    return ChatQueryResponse(
        answer=llm_out.answer.strip(),
        citations=citations,
        access_denied=False,
    )
