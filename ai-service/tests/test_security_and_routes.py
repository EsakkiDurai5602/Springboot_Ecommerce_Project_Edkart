from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock

from fastapi.testclient import TestClient
from jose import jwt

from app.config.settings import settings
from app.main import app


def _make_token(user_id: int, email: str, role: str, expired: bool = False) -> str:
    delta = timedelta(minutes=-5) if expired else timedelta(minutes=30)
    payload = {
        "userId": user_id,
        "sub": email,
        "role": role,
        "exp": datetime.now(timezone.utc) + delta,
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256")


def test_jwt_auth_and_catalog_refresh_authorization(monkeypatch):
    client = TestClient(app)

    # 1. Missing token -> 401
    assert client.post("/api/ai/chat", json={"message": "hi"}).status_code == 401

    # 2. Expired token -> 401
    expired = _make_token(1, "user@edkart.com", "USER", expired=True)
    assert client.post("/api/ai/chat", json={"message": "hi"}, headers={"Authorization": f"Bearer {expired}"}).status_code == 401

    # 3. Non-admin cannot refresh catalog cache -> 403
    user_tok = _make_token(1, "user@edkart.com", "USER")
    assert client.post("/api/ai/catalog/refresh", headers={"Authorization": f"Bearer {user_tok}"}).status_code == 403

    # 4. Admin can refresh catalog cache -> 200
    monkeypatch.setattr("app.services.retrieval_service.backend_client.get_all_public_products", AsyncMock(return_value=[]))
    admin_tok = _make_token(99, "admin@edkart.com", "ADMIN")
    res = client.post("/api/ai/catalog/refresh", headers={"Authorization": f"Bearer {admin_tok}"})
    assert res.status_code == 200
    assert res.json()["status"] == "SUCCESS"


def test_cross_user_conversation_isolation():
    client = TestClient(app)
    u1_tok = _make_token(11, "u1@edkart.com", "USER")
    u2_tok = _make_token(22, "u2@edkart.com", "USER")

    res = client.post(
        "/api/ai/chat",
        json={"message": "hello"},
        headers={"Authorization": f"Bearer {u1_tok}"},
    )
    assert res.status_code == 200
    conv_id = res.json()["conversation_id"]

    # User 1 can read own conversation
    assert client.get(f"/api/ai/conversations/{conv_id}", headers={"Authorization": f"Bearer {u1_tok}"}).status_code == 200

    # User 2 gets 404 (cannot read or delete User 1's conversation)
    assert client.get(f"/api/ai/conversations/{conv_id}", headers={"Authorization": f"Bearer {u2_tok}"}).status_code == 404
    assert client.delete(f"/api/ai/conversations/{conv_id}", headers={"Authorization": f"Bearer {u2_tok}"}).status_code == 404
