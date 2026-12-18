from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import get_current_user
from app.rag_pipeline import get_role_suggestions, query_knowledge_base
from app.schemas import ChatQueryRequest, ChatQueryResponse, ChatSuggestionsResponse, UserProfile

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.get("/suggestions", response_model=ChatSuggestionsResponse)
def chat_suggestions(
    user: UserProfile = Depends(get_current_user),
) -> ChatSuggestionsResponse:
    try:
        return get_role_suggestions(user.role)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Upstream LLM request failed: {exc}",
        )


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
