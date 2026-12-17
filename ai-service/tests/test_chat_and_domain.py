import asyncio
from unittest.mock import AsyncMock

import pytest

from app.core.security import AuthenticatedUser
from app.providers.base import LLMProvider, LLMRateLimitError
from app.services.chat_service import ChatOrchestrationService
from app.services.conversation_manager import ConversationManager
from app.services.retrieval_service import ProductRetrievalService

SAMPLE_CATALOG = [
    {
        "id": 1,
        "name": "Apple MacBook Pro 16\" M3 Max",
        "price": 349900.0,
        "category": "Laptops",
        "seller": "Apple Authorized Store",
        "stock": 25,
        "status": "ACTIVE",
        "rating": 5.0,
        "description": "Apple M3 Max 16-core CPU, 36GB Unified Memory, 1TB SSD, ideal for software development.",
        "images": [{"url": "/assets/products/macbook_pro.jpg"}],
    },
    {
        "id": 2,
        "name": "Dell XPS 16 OLED Laptop",
        "price": 249990.0,
        "category": "Laptops",
        "seller": "Dell Official Store",
        "stock": 30,
        "status": "ACTIVE",
        "rating": 4.7,
        "description": "Intel Core Ultra 9, 32GB RAM, 1TB NVMe SSD, RTX 4070.",
        "images": [{"url": "https://example.com/xps.jpg"}],
    },
    {
        "id": 3,
        "name": "Google Pixel 9 Pro 5G",
        "price": 109999.0,
        "category": "Smartphones",
        "seller": "Google Authorized Store",
        "stock": 50,
        "status": "ACTIVE",
        "rating": 4.8,
        "description": "Google Tensor G4, Gemini Nano AI, Super Actua LTPO OLED display.",
        "images": [{"url": "/assets/products/pixel_9_pro.jpg"}],
    },
]


class FakeGeminiProvider(LLMProvider):
    provider_name = "gemini"

    def __init__(self, response_text: str = "Structured AI response", fail_exc=None):
        self.calls = 0
        self.last_user_prompt = ""
        self.last_system_prompt = ""
        self.last_history = []
        self._text = response_text
        self._fail_exc = fail_exc

    def is_configured(self) -> bool:
        return True

    async def generate(self, *, system_prompt, user_prompt, history=None, temperature=0.35, max_tokens=None) -> str:
        self.calls += 1
        self.last_system_prompt = system_prompt
        self.last_user_prompt = user_prompt
        self.last_history = history or []
        if self._fail_exc:
            raise self._fail_exc
        return self._text

    async def health_check(self):
        return {"provider": "gemini", "configured": True}


@pytest.mark.asyncio
async def test_recommendations_comparison_unknown_product_and_context(tmp_path, monkeypatch):
    db_file = str(tmp_path / "test_conv.db")
    conv_mgr = ConversationManager(db_path=db_file)
    retriever = ProductRetrievalService(ttl_seconds=60)
    monkeypatch.setattr("app.services.retrieval_service.backend_client.get_all_public_products", AsyncMock(return_value=SAMPLE_CATALOG))

    provider = FakeGeminiProvider(response_text="**Laptop Recommendations**\n1. **Dell XPS 16 OLED Laptop**")
    svc = ChatOrchestrationService(provider=provider, conv_manager=conv_mgr, retriever=retriever)
    user = AuthenticatedUser(user_id=101, email="u1@edkart.com", role="USER", full_name="User One")

    # 1. Recommendation query retrieves real laptops and sends grounded data
    res1 = await svc.process_chat(user, "Suggest a laptop for programming")
    assert res1.intent == "PRODUCT_RECOMMENDATION"
    assert len(res1.data["products"]) == 2
    assert "MacBook Pro" in provider.last_user_prompt
    assert "Dell XPS" in provider.last_user_prompt
    assert "PRODUCT_RECOMMENDATION" not in provider.last_system_prompt or "Laptop" in res1.response

    # 2. Multi-turn ordinal follow-up: "Compare the top two"
    res2 = await svc.process_chat(user, "Compare the top two", conversation_id=res1.conversation_id)
    assert res2.intent == "PRODUCT_COMPARISON"
    assert len(res2.data["products"]) == 2
    assert len(provider.last_history) == 2  # Turn 1 user + assistant, current user NOT duplicated!

    # 3. Multi-turn ordinal cart add: "Add the first one to my cart"
    first_recommended_id = res1.data["products"][0]["id"]
    mock_add_cart = AsyncMock(return_value={"totalItems": 1, "subtotal": 249990.0, "items": [{"id": 9, "productName": res1.data["products"][0]["name"], "quantity": 1, "itemTotal": 249990.0}]})
    monkeypatch.setattr("app.tools.customer_tools.backend_client.add_to_cart", mock_add_cart)
    res3 = await svc.process_chat(user, "Add the first one to my cart", conversation_id=res1.conversation_id)
    assert res3.intent == "CART_ADD"
    mock_add_cart.assert_awaited_once_with(101, first_recommended_id, 1)

    # 4. Unknown product query returns 0 fake matches (never dumps random products!)
    res4 = await svc.process_chat(user, "Do you sell running shoes?", conversation_id=res1.conversation_id)
    assert res4.data is None
    assert '"products": []' in provider.last_user_prompt


@pytest.mark.asyncio
async def test_rate_limit_gracefully_falls_back_to_structured_markdown(tmp_path, monkeypatch):
    conv_mgr = ConversationManager(db_path=str(tmp_path / "fallback.db"))
    retriever = ProductRetrievalService(ttl_seconds=60)
    monkeypatch.setattr("app.services.retrieval_service.backend_client.get_all_public_products", AsyncMock(return_value=SAMPLE_CATALOG))

    provider = FakeGeminiProvider(fail_exc=LLMRateLimitError("429"))
    svc = ChatOrchestrationService(provider=provider, conv_manager=conv_mgr, retriever=retriever)
    user = AuthenticatedUser(user_id=202, email="u2@edkart.com", role="USER")

    res = await svc.process_chat(user, "Suggest a smartphone")
    assert "Google Pixel 9 Pro 5G" in res.response
    assert "₹109,999.00" in res.response
    assert "{" not in res.response  # Never raw JSON


@pytest.mark.asyncio
async def test_concurrent_identical_requests_are_deduplicated(tmp_path, monkeypatch):
    conv_mgr = ConversationManager(db_path=str(tmp_path / "dedup.db"))
    retriever = ProductRetrievalService(ttl_seconds=60)
    monkeypatch.setattr("app.services.retrieval_service.backend_client.get_all_public_products", AsyncMock(return_value=SAMPLE_CATALOG))

    provider = FakeGeminiProvider(response_text="Single response")
    svc = ChatOrchestrationService(provider=provider, conv_manager=conv_mgr, retriever=retriever)
    user = AuthenticatedUser(user_id=303, email="u3@edkart.com", role="USER")

    r1, r2 = await asyncio.gather(
        svc.process_chat(user, "Suggest a laptop for programming"),
        svc.process_chat(user, "Suggest a laptop for programming"),
    )
    assert r1.response == "Single response"
    assert r2.response == "Single response"
    assert provider.calls == 1


@pytest.mark.asyncio
async def test_cart_uses_backend_name_field_and_budget_filter_shows_alternatives(tmp_path, monkeypatch):
    conv_mgr = ConversationManager(db_path=str(tmp_path / "cart_budget.db"))
    retriever = ProductRetrievalService(ttl_seconds=60)
    monkeypatch.setattr("app.services.retrieval_service.backend_client.get_all_public_products", AsyncMock(return_value=SAMPLE_CATALOG))

    provider = FakeGeminiProvider(fail_exc=LLMRateLimitError("429"))
    svc = ChatOrchestrationService(provider=provider, conv_manager=conv_mgr, retriever=retriever)
    user = AuthenticatedUser(user_id=404, email="u4@edkart.com", role="USER")

    # 1. Budget query below cheapest laptop lists closest laptops instead of bare empty message
    res_budget = await svc.process_chat(user, "Find laptops under ₹60,000")
    assert "No Laptops found under ₹60,000.00" in res_budget.response
    assert "Dell XPS 16 OLED Laptop" in res_budget.response
    assert "Apple MacBook Pro" in res_budget.response

    # 2. Backend CartItemResponseDto uses "name" (not "productName") - must not display "None"
    monkeypatch.setattr(
        "app.tools.customer_tools.backend_client.get_cart",
        AsyncMock(return_value={
            "totalItems": 1,
            "subtotal": 249990.0,
            "items": [{"id": 5, "name": "Dell XPS 16 OLED Laptop", "quantity": 1, "itemTotal": 249990.0}],
        }),
    )
    res_cart = await svc.process_chat(user, "Give details of the products in my cart")
    assert "Dell XPS 16 OLED Laptop" in res_cart.response
    assert "None" not in res_cart.response

    # 3. Order list includes order items from backend Order.orderItem
    monkeypatch.setattr(
        "app.tools.customer_tools.backend_client.get_orders",
        AsyncMock(return_value=[{
            "orderNo": "EDK-895B6908",
            "status": "PROCESSING",
            "paymentStatus": "PAID",
            "paymentMethod": "Razorpay",
            "totalAmount": 115498.95,
            "orderItem": [{"name": "Google Pixel 9 Pro 5G", "quantity": 1}],
        }]),
    )
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_payment_attempts", AsyncMock(return_value=[]))
    res_orders = await svc.process_chat(user, "My orders details")
    assert "EDK-895B6908" in res_orders.response
    assert "Google Pixel 9 Pro 5G" in res_orders.response
