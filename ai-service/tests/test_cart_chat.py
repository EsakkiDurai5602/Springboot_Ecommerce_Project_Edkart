import pytest
from unittest.mock import AsyncMock

from app.core.security import AuthenticatedUser
from app.services.conversation_manager import conversation_manager
from app.tools.customer_tools import customer_tools
from app.services.rag_service import rag_service


@pytest.mark.asyncio
async def test_cart_question_lists_exact_products_and_does_not_use_llm(monkeypatch):
    cart = {
        "totalItems": 2,
        "subtotal": 164989.0,
        "items": [
            {
                "productId": 3,
                "name": "Google Pixel 9 Pro 5G",
                "category": "Smartphones",
                "description": "Google Tensor G4 with on-device AI",
                "price": 109999.0,
                "quantity": 1,
                "itemTotal": 109999.0,
                "seller": "Google Authorized Store",
                "stock": 50,
            },
            {
                "productId": 9,
                "name": "Sony PlayStation 5 Slim 1TB",
                "price": 54990.0,
                "quantity": 1,
                "itemTotal": 54990.0,
                "seller": "Sony Official Store",
                "stock": 65,
            },
        ],
    }

    monkeypatch.setattr(conversation_manager, "get_or_create", lambda **kwargs: "conv_test")
    monkeypatch.setattr(conversation_manager, "add_message", lambda *args, **kwargs: None)
    monkeypatch.setattr(conversation_manager, "get_recent_history", lambda *args, **kwargs: [])
    monkeypatch.setattr(
        customer_tools,
        "get_my_cart",
        AsyncMock(return_value={"status": "SUCCESS", "cart": cart}),
    )
    monkeypatch.setattr(
        rag_service,
        "_call_ollama_or_fallback",
        AsyncMock(side_effect=AssertionError("cart responses must use verified data directly")),
    )

    response = await rag_service.process_chat(
        AuthenticatedUser(user_id=101, email="user@edkart.com", role="USER"),
        "What are the products in my shopping cart?",
    )

    assert response.intent == "CART_VIEW"
    assert "Google Pixel 9 Pro 5G" in response.response
    assert "Sony PlayStation 5 Slim 1TB" in response.response
    assert "Google Tensor G4 with on-device AI" in response.response
    assert "category: Smartphones" in response.response
    assert "quantity 1" in response.response
    assert "₹164,989.00" in response.response


@pytest.mark.asyncio
async def test_empty_cart_response_is_explicit(monkeypatch):
    monkeypatch.setattr(conversation_manager, "get_or_create", lambda **kwargs: "conv_test")
    monkeypatch.setattr(conversation_manager, "add_message", lambda *args, **kwargs: None)
    monkeypatch.setattr(conversation_manager, "get_recent_history", lambda *args, **kwargs: [])
    monkeypatch.setattr(
        customer_tools,
        "get_my_cart",
        AsyncMock(return_value={
            "status": "SUCCESS",
            "cart": {"items": [], "totalItems": 0, "subtotal": 0.0},
        }),
    )

    response = await rag_service.process_chat(
        AuthenticatedUser(user_id=101, email="user@edkart.com", role="USER"),
        "Show products in my cart",
    )

    assert response.intent == "CART_VIEW"
    assert "currently empty" in response.response
