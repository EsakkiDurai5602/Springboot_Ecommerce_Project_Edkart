from fastapi import Header, HTTPException, status, Depends
from jose import jwt, JWTError
from pydantic import BaseModel
from typing import Optional
from app.config.settings import settings

class AuthenticatedUser(BaseModel):
    user_id: int
    email: str
    role: str
    full_name: Optional[str] = None
    seller_id: Optional[int] = None

def get_current_user(authorization: Optional[str] = Header(None)) -> AuthenticatedUser:
    """
    Derives authenticated identity strictly from the verified JWT Bearer token.
    Never trusts user identity passed as raw body parameters or headers.
    """
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header"
        )

    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Authorization header format. Expected 'Bearer <token>'"
        )

    token = parts[1]
    try:
        secret_bytes = settings.JWT_SECRET.encode("utf-8")
        if len(secret_bytes) < 32:
            secret_bytes = secret_bytes.ljust(32, b"\x00")
        payload = jwt.decode(token, secret_bytes, algorithms=["HS256"])
        user_id = payload.get("userId")
        email = payload.get("sub") or payload.get("email")
        role = payload.get("role", "USER")
        full_name = payload.get("fullName")
        seller_id = payload.get("sellerId")

        if not user_id or not email:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token claims: missing user identifier"
            )

        return AuthenticatedUser(
            user_id=int(user_id),
            email=str(email),
            role=str(role),
            full_name=full_name,
            seller_id=int(seller_id) if seller_id is not None else None
        )
    except JWTError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Token validation failed: {str(e)}"
        )
