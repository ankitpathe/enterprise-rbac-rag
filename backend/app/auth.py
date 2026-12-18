from datetime import datetime, timedelta, timezone
from typing import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import get_settings
from app.schemas import Role, UserProfile

ROLE_HIERARCHY: dict[Role, list[Role]] = {
    "employee": ["employee"],
    "hr": ["employee", "hr"],
    "admin": ["employee", "hr", "admin"],
}

DEMO_USERS: dict[Role, UserProfile] = {
    "employee": UserProfile(user_id="emp-101", name="Alex Rivera", role="employee"),
    "hr": UserProfile(user_id="hr-201", name="Priya Sharma", role="hr"),
    "admin": UserProfile(user_id="adm-001", name="Jordan Vance", role="admin"),
}

_bearer_scheme = HTTPBearer(auto_error=True)


def get_allowed_access_levels(role: Role) -> list[Role]:
    return ROLE_HIERARCHY[role]


def create_access_token(user: UserProfile) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user.user_id,
        "user_id": user.user_id,
        "name": user.name,
        "role": user.role,
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expire_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer_scheme),
) -> UserProfile:
    settings = get_settings()
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
        )
        return UserProfile(
            user_id=payload["user_id"],
            name=payload["name"],
            role=payload["role"],
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token expired")
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")


def require_roles(*allowed_roles: Role) -> Callable[[UserProfile], UserProfile]:
    def _checker(user: UserProfile = Depends(get_current_user)) -> UserProfile:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.role}' is not permitted to perform this action.",
            )
        return user

    return _checker
