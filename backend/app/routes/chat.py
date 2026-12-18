from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import get_current_user
from app.rag_pipeline import query_knowledge_base
from app.schemas import ChatQueryRequest, ChatQueryResponse, UserProfile

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("/query", response_model=ChatQueryResponse)
def chat_query(
    payload: ChatQueryRequest,
    user: UserProfile = Depends(get_current_user),
) -> ChatQueryResponse:
    try:
        return query_knowledge_base(payload.query.strip(), user.role)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Upstream LLM/embedding request failed: {exc}",
        )
