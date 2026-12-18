import uuid
from functools import lru_cache

import fitz
from langchain_text_splitters import RecursiveCharacterTextSplitter
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, FieldCondition, Filter, MatchAny, PointStruct, VectorParams

from app.auth import get_allowed_access_levels
from app.config import get_settings
from app.schemas import ChatQueryResponse, Citation, DocumentInfo, Role

ACCESS_DENIED_MESSAGE = (
    "You do not have permission to access this information, or no relevant data was found."
)

SYSTEM_PROMPT = (
    "You are NexaTech Solutions' internal enterprise knowledge assistant. "
    "Answer the user's question strictly and exclusively using the provided context excerpts. "
    "Do not use prior knowledge, speculate, or extrapolate beyond what is explicitly stated. "
    "If the context does not contain enough information to answer, state that clearly. "
    "Keep answers concise, accurate, and grounded with inline references to the source filename and page."
)


@lru_cache
def get_qdrant_client() -> QdrantClient:
    settings = get_settings()
    return QdrantClient(path=settings.qdrant_path)


def _get_provider() -> str:
    provider = get_settings().llm_provider.strip().lower()
    if provider not in {"openai", "gemini"}:
        raise ValueError(f"Unsupported LLM_PROVIDER: {provider}. Use 'openai' or 'gemini'.")
    return provider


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


def generate_answer(query: str, context_blocks: list[dict]) -> str:
    settings = get_settings()
    provider = _get_provider()

    formatted_context = "\n\n".join(
        f"[Source: {b['filename']} | Page {b['page']}]\n{b['text']}" for b in context_blocks
    )
    user_prompt = f"Context:\n{formatted_context}\n\nQuestion: {query}"

    if provider == "openai":
        if not settings.openai_api_key:
            raise RuntimeError("OPENAI_API_KEY is not configured in .env")
        from openai import OpenAI

        client = OpenAI(api_key=settings.openai_api_key)
        resp = client.chat.completions.create(
            model=settings.openai_chat_model,
            temperature=0.1,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
        )
        return (resp.choices[0].message.content or "").strip()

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
            temperature=0.1,
        ),
    )
    return (resp.text or "").strip()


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


def query_knowledge_base(query: str, role: Role) -> ChatQueryResponse:
    settings = get_settings()
    client = get_qdrant_client()
    existing = {c.name for c in client.get_collections().collections}
    if settings.qdrant_collection not in existing:
        return ChatQueryResponse(answer=ACCESS_DENIED_MESSAGE, citations=[], access_denied=True)

    # Step A & B: Embed query and run Qdrant search with strict metadata pre-filtering
    query_vector = embed_query(query)
    role_filter = _build_role_filter(role)

    search_result = client.query_points(
        collection_name=settings.qdrant_collection,
        query=query_vector,
        query_filter=role_filter,
        limit=settings.top_k,
        with_payload=True,
    )
    hits = search_result.points

    # Step C: Strict similarity guardrail — block LLM call if no authorized hits or below threshold
    if not hits or hits[0].score < settings.similarity_threshold:
        return ChatQueryResponse(
            answer=ACCESS_DENIED_MESSAGE,
            citations=[],
            access_denied=True,
        )

    qualified_hits = [h for h in hits if h.score >= settings.similarity_threshold]
    context_blocks = [
        {
            "filename": (h.payload or {}).get("filename", "unknown.pdf"),
            "page": int((h.payload or {}).get("page", 1)),
            "text": (h.payload or {}).get("text", ""),
            "score": float(h.score),
        }
        for h in qualified_hits
    ]

    # Step D: Grounded generation using only authorized, above-threshold chunks
    answer = generate_answer(query, context_blocks)
    citations = [
        Citation(
            filename=b["filename"],
            page=b["page"],
            snippet=b["text"][:240] + ("..." if len(b["text"]) > 240 else ""),
            score=round(b["score"], 3),
        )
        for b in context_blocks
    ]

    return ChatQueryResponse(
        answer=answer,
        citations=citations,
        access_denied=False,
    )
