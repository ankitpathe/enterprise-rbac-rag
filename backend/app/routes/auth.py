from fastapi import APIRouter

from app.auth import DEMO_USERS, create_access_token
from app.schemas import LoginRequest, LoginResponse

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest) -> LoginResponse:
    user = DEMO_USERS[payload.role]
    token = create_access_token(user)
    return LoginResponse(access_token=token, user=user)
