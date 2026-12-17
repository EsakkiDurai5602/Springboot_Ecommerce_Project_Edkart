from typing import Optional
from fastapi import Header, HTTPException, status
from jose import JWTError, jwt
from pydantic import BaseModel
from app.config.settings import settings


class AuthenticatedUser(BaseModel):
    user_id: int
    email: str
    role: str
    full_name: Optional[str] = None
    seller_id: Optional[int] = None
    raw_token: Optional[str] = None


def _get_jwt_secret() -> bytes:
    secret = (settings.JWT_SECRET or "").strip()
    if not secret:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Authentication configuration error on AI service.",
        )
    secret_bytes = secret.encode("utf-8")
    if len(secret_bytes) < 32:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Authentication secret does not meet minimum length requirements.",
        )
    return secret_bytes


def get_current_user(authorization: Optional[str] = Header(None)) -> AuthenticatedUser:
    """Derives authenticated identity strictly from a verified HS256 JWT Bearer token."""
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header",
        )

    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Authorization header format. Expected 'Bearer <token>'",
        )

    token = parts[1]
    secret_bytes = _get_jwt_secret()
    try:
        payload = jwt.decode(
            token,
            secret_bytes,
            algorithms=["HS256"],
            options={"require_exp": True, "verify_exp": True},
        )
        user_id = payload.get("userId")
        email = payload.get("sub") or payload.get("email")
        role = str(payload.get("role", "USER")).upper()
        full_name = payload.get("fullName")
        seller_id = payload.get("sellerId")

        if not user_id or not email:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token claims: missing user identifier",
            )

        return AuthenticatedUser(
            user_id=int(user_id),
            email=str(email),
            role=role,
            full_name=full_name,
            seller_id=int(seller_id) if seller_id is not None else None,
            raw_token=token,
        )
    except HTTPException:
        raise
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
        )
