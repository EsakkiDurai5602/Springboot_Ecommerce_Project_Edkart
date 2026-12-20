import pytest
from unittest.mock import AsyncMock

from app.core.security import AuthenticatedUser
from app.services.chat_service import ChatOrchestrationService
from app.services.confirmation_guard import (
    confirmation_guard,
    evaluate_discount_risk,
    evaluate_stock_risk,
)
from app.services.conversation_manager import ConversationManager
from app.tools.seller_tools import seller_tools


class _DummyLLM:
    def is_configured(self):
        return True

    async def generate(self, **kwargs):
        return "Done!"


@pytest.mark.asyncio
async def test_seller_discount_over_50_requires_once_confirmation_and_blocks_replay(monkeypatch, tmp_path):
    seller = AuthenticatedUser(user_id=501, email="seller@edkart.test", role="SELLER", seller_id=51)
    prods = [
        {"id": 1, "name": "Prod A", "price": 1000, "stock": 20},
        {"id": 2, "name": "Prod B", "price": 2000, "stock": 15},
    ]
    monkeypatch.setattr(seller_tools, "get_my_products", AsyncMock(return_value={"status": "SUCCESS", "products": prods}))
    create_disc = AsyncMock(return_value={"status": "SUCCESS", "discounts": [{"id": 9, "discountValue": 60}]})
    monkeypatch.setattr(seller_tools, "create_my_discount", create_disc)

    conv_mgr = ConversationManager(db_path=str(tmp_path / "conv.db"))
    svc = ChatOrchestrationService(provider=_DummyLLM(), conv_manager=conv_mgr)

    # 1. Request 60% discount -> MUST ask for confirmation and NOT execute yet
    res1 = await svc.process_chat(seller, "give 60% discount to all products")
    assert res1.data and res1.data.get("confirmation_required") is True
    assert "Confirmation Required" in res1.response
    assert create_disc.call_count == 0

    # 2. Confirm with "okey" -> executes ONCE
    res2 = await svc.process_chat(seller, "okey", conversation_id=res1.conversation_id)
    assert create_disc.call_count == 1
    assert res2.intent == "SELLER_CREATE_DISCOUNT"

    # 3. Replay "okey" -> MUST NOT execute a second time
    await svc.process_chat(seller, "okey", conversation_id=res1.conversation_id)
    assert create_disc.call_count == 1


@pytest.mark.asyncio
async def test_seller_delete_all_products_cancel_and_phrase_confirm(monkeypatch, tmp_path):
    seller = AuthenticatedUser(user_id=502, email="seller2@edkart.test", role="SELLER", seller_id=52)
    prods = [
        {"id": 10, "name": "Alpha", "price": 500, "stock": 5},
        {"id": 11, "name": "Beta", "price": 700, "stock": 8},
    ]
    monkeypatch.setattr(seller_tools, "get_my_products", AsyncMock(return_value={"status": "SUCCESS", "products": prods}))
    delete_mock = AsyncMock(return_value={"status": "SUCCESS", "deletedCount": 2})
    monkeypatch.setattr(seller_tools, "delete_my_products", delete_mock)

    conv_mgr = ConversationManager(db_path=str(tmp_path / "conv2.db"))
    svc = ChatOrchestrationService(provider=_DummyLLM(), conv_manager=conv_mgr)

    # Cancel flow
    r1 = await svc.process_chat(seller, "delete all my products")
    assert r1.data and r1.data.get("confirmation_required") is True
    assert delete_mock.call_count == 0

    r_cancel = await svc.process_chat(seller, "cancel", conversation_id=r1.conversation_id)
    assert r_cancel.intent == "CONFIRMATION_CANCELLED"
    assert delete_mock.call_count == 0

    # Phrase confirmation flow
    r2 = await svc.process_chat(seller, "delete all my products", conversation_id=r1.conversation_id)
    assert r2.data and r2.data.get("confirmation_required") is True
    r_confirm = await svc.process_chat(seller, "delete all products", conversation_id=r1.conversation_id)
    assert r_confirm.intent == "SELLER_DELETE_PRODUCT"
    assert delete_mock.call_count == 1
    assert confirmation_guard.get_pending(seller.user_id, r1.conversation_id) is None


def test_risk_evaluators():
    assert evaluate_discount_risk("PERCENTAGE", 60, 1, False) is not None
    assert evaluate_discount_risk("PERCENTAGE", 10, 1, False) is None
    assert evaluate_discount_risk("PERCENTAGE", 10, 3, True) is not None
    assert evaluate_discount_risk("FIXED", 5000, 1, False) is not None
    assert evaluate_discount_risk("FIXED", 500, 1, False) is None

    assert evaluate_stock_risk([{"productId": 1, "stock": 0}], {1: 10}) is not None
    assert evaluate_stock_risk([{"productId": 1, "stock": 18}, {"productId": 2, "stock": 15}], {1: 10, 2: 20}) is not None
    assert evaluate_stock_risk([{"productId": 1, "stock": 25}], {1: 20}) is None
    assert evaluate_stock_risk([{"productId": 1, "delta": -60}], {1: 100}) is not None
