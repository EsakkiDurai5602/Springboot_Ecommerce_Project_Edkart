import json
from unittest.mock import AsyncMock

import httpx
import pytest

from app.config.settings import settings
from app.core.rate_limit import AiRateLimiter
from app.core.security import AuthenticatedUser
from app.mcp_client.client import McpClient, McpClientError
from app.providers.base import LLMProvider
from app.services.chat_service import ChatOrchestrationService
from app.services.context_manager import context_manager
from app.services.conversation_manager import ConversationManager
from app.services.intent_classifier import intent_classifier
from app.services.retrieval_service import ProductRetrievalService


class DummyLLM(LLMProvider):
    provider_name = "gemini"

    def __init__(self, text="Grounded response"):
        self._text = text
        self.last_user_prompt = ""

    def is_configured(self):
        return True

    async def generate(self, *, system_prompt, user_prompt, history=None, temperature=0.35, max_tokens=None):
        self.last_user_prompt = user_prompt
        return self._text

    async def health_check(self):
        return {"provider": "gemini", "configured": True}


@pytest.mark.asyncio
async def test_mcp_client_calls_tools_over_json_and_sse(monkeypatch):
    monkeypatch.setattr(settings, "MCP_ENABLED", True)
    monkeypatch.setattr(settings, "MCP_SERVER_URL", "http://mcp-server:3100")
    monkeypatch.setattr(settings, "MCP_AUTH_TOKEN", "test-mcp-token-secret-1234567890123456")

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["X-MCP-Token"] == "test-mcp-token-secret-1234567890123456"
        assert request.headers["Authorization"] == "Bearer user.jwt.token"
        body = json.loads(request.content.decode("utf-8"))
        if body["method"] == "tools/list":
            return httpx.Response(
                200,
                json={"jsonrpc": "2.0", "id": body["id"], "result": {"tools": [{"name": "search_products"}]}},
            )
        sse_body = (
            "event: message\n"
            f'data: {{"jsonrpc":"2.0","id":"{body["id"]}","result":{{"content":[{{"type":"text","text":"{{\\"status\\":\\"SUCCESS\\",\\"products\\":[{{\\"id\\":7,\\"name\\":\\"ThinkPad E14\\"}}]}}" }}]}}}}\n\n'
        )
        return httpx.Response(200, headers={"content-type": "text/event-stream"}, text=sse_body)

    client = McpClient()
    client._client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    try:
        tools = await client.list_tools(user_jwt="user.jwt.token")
        assert tools[0]["name"] == "search_products"

        res = await client.call_tool("search_products", {"category": "Laptops"}, user_jwt="user.jwt.token")
        assert res["status"] == "SUCCESS"
        assert res["products"][0]["name"] == "ThinkPad E14"
    finally:
        await client.aclose()


@pytest.mark.asyncio
async def test_mcp_client_handles_unreachable_server_safely(monkeypatch):
    monkeypatch.setattr(settings, "MCP_ENABLED", True)
    monkeypatch.setattr(settings, "MCP_SERVER_URL", "http://mcp-server:3100")
    monkeypatch.setattr(settings, "MCP_AUTH_TOKEN", "test-mcp-token-secret-1234567890123456")

    def fail_handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Connection refused")

    client = McpClient()
    client._client = httpx.AsyncClient(transport=httpx.MockTransport(fail_handler))
    try:
        with pytest.raises(McpClientError) as exc_info:
            await client.call_tool("get_cart", {"userId": 1}, user_jwt="jwt")
        assert exc_info.value.status_code == 503
        assert "temporarily unreachable" in exc_info.value.user_message
    finally:
        await client.aclose()


@pytest.mark.asyncio
async def test_discount_discovery_and_13_category_extraction(tmp_path, monkeypatch):
    assert intent_classifier.classify("Find the best discounted headphones") == "DISCOUNT_DISCOVERY"
    assert intent_classifier.classify("Show my active discounts", user_role="SELLER", has_seller_profile=True) == "SELLER_DISCOUNTS"

    ctx = context_manager.extract("Find a laptop under ₹60,000 for Java development")
    assert "Laptops" in ctx.categories
    assert ctx.max_price == 60000.0

    ctx_cam = context_manager.extract("Best mirrorless cameras under 1 lakh")
    assert "Cameras" in ctx_cam.categories
    assert ctx_cam.max_price == 100000.0

    conv_mgr = ConversationManager(db_path=str(tmp_path / "disc.db"))
    retriever = ProductRetrievalService(ttl_seconds=60)
    sample_discounted = [
        {
            "id": 9,
            "name": "Sony WH-1000XM5 Wireless ANC Headphones",
            "price": 25491.5,
            "originalPrice": 29990.0,
            "discountPercent": 15.0,
            "category": "Headphones",
            "brand": "Sony",
            "stock": 85,
            "rating": 4.8,
            "description": "ANC wireless headphones",
            "images": [{"url": "/assets/products/sony_headphones.jpg"}],
        }
    ]
    monkeypatch.setattr("app.services.retrieval_service.backend_client.get_all_public_products", AsyncMock(return_value=sample_discounted))

    llm = DummyLLM(text="Top discounted headphones: Sony WH-1000XM5 (15% off).")
    svc = ChatOrchestrationService(provider=llm, conv_manager=conv_mgr, retriever=retriever)
    user = AuthenticatedUser(user_id=101, email="u@edkart.com", role="USER", raw_token="tok")

    res = await svc.process_chat(user, "Find the best discounted headphones")
    assert res.intent == "DISCOUNT_DISCOVERY"
    assert len(res.data["products"]) == 1
    assert res.data["products"][0]["discountPercent"] == 15.0


def test_ai_rate_limiter_enforces_limit():
    limiter = AiRateLimiter(max_per_minute=2)
    limiter.check(1)
    limiter.check(1)
    with pytest.raises(Exception) as exc:
        limiter.check(1)
    assert getattr(exc.value, "status_code", None) == 429


@pytest.mark.asyncio
async def test_checkout_redirect_selects_requested_item_and_returns_redirect(tmp_path, monkeypatch):
    assert intent_classifier.classify("Pay for Sony WH-1000XM5 and proceed to checkout") == "CHECKOUT_REDIRECT"
    assert intent_classifier.classify("Take me to the payment page with selected items") == "CHECKOUT_REDIRECT"

    conv_mgr = ConversationManager(db_path=str(tmp_path / "checkout.db"))
    retriever = ProductRetrievalService(ttl_seconds=60)
    monkeypatch.setattr(settings, "MCP_ENABLED", False)

    cart_state = {
        "items": [
            {"id": 11, "productId": 1, "name": "MacBook Air M3", "price": 99990, "quantity": 1, "selected": True, "itemTotal": 99990},
            {"id": 12, "productId": 2, "name": "Sony WH-1000XM5", "price": 25491.5, "quantity": 1, "selected": False, "itemTotal": 25491.5},
        ],
        "totalItems": 2,
        "subtotal": 99990,
    }
    selected_after = {
        "items": [
            {"id": 12, "productId": 2, "name": "Sony WH-1000XM5", "price": 25491.5, "quantity": 1, "selected": True, "itemTotal": 25491.5},
        ],
        "selectedItemCount": 1,
        "subtotal": 25491.5,
    }

    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_cart", AsyncMock(return_value=cart_state))
    select_all_mock = AsyncMock(return_value=cart_state)
    select_one_mock = AsyncMock(return_value=selected_after)
    monkeypatch.setattr("app.tools.customer_tools.backend_client.select_all_cart", select_all_mock)
    monkeypatch.setattr("app.tools.customer_tools.backend_client.select_cart_item", select_one_mock)
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_selected_cart", AsyncMock(return_value=selected_after))

    llm = DummyLLM(text="Redirecting you to checkout with Sony WH-1000XM5.")
    svc = ChatOrchestrationService(provider=llm, conv_manager=conv_mgr, retriever=retriever)
    user = AuthenticatedUser(user_id=101, email="u@edkart.com", role="USER", raw_token="tok")

    res = await svc.process_chat(user, "Pay for Sony WH-1000XM5 and proceed to checkout")
    assert res.intent == "CHECKOUT_REDIRECT"
    assert res.tool_executed == "customer_tools.select_cart_items"
    select_all_mock.assert_awaited_once_with(101, False)
    select_one_mock.assert_awaited_once_with(101, 12, True)
    assert res.data["action"] == "REDIRECT_CHECKOUT"
    assert res.data["redirect_url"] == "/checkout"
    assert len(res.data["selected_items"]) == 1
    assert res.data["selected_items"][0]["name"] == "Sony WH-1000XM5"


@pytest.mark.asyncio
async def test_all_category_fashion_add_coupon_checkout_and_mismatch_guard(tmp_path, monkeypatch):
    assert intent_classifier.classify("Allen Solly Merino Blend Crewneck Sweater to my cart") == "CART_ADD"
    assert intent_classifier.classify("buy the Allen Solly Merino Blend Crewneck Sweater only") == "CHECKOUT_REDIRECT"
    assert intent_classifier.classify("SUPER20 use this proceed directlt to checkout") == "CHECKOUT_REDIRECT"

    conv_mgr = ConversationManager(db_path=str(tmp_path / "fashion_checkout.db"))
    retriever = ProductRetrievalService(ttl_seconds=60)
    monkeypatch.setattr(settings, "MCP_ENABLED", False)

    catalog = [
        {"id": 1, "name": "Samsung Galaxy Watch 7 44mm Bluetooth", "category": "Smartwatches", "brand": "Samsung", "price": 26999.10, "stock": 20, "status": "ACTIVE", "rating": 4.5},
        {"id": 2, "name": "Lenovo ThinkPad E14 Gen 5 Developer Laptop", "category": "Laptops", "brand": "Lenovo", "price": 51291.0, "stock": 15, "status": "ACTIVE", "rating": 4.7},
        {"id": 31, "name": "Allen Solly Merino Blend Crewneck Sweater", "category": "Fashion", "brand": "Allen Solly", "price": 2499.0, "stock": 140, "status": "ACTIVE", "rating": 4.4},
    ]
    monkeypatch.setattr("app.services.retrieval_service.backend_client.get_all_public_products", AsyncMock(return_value=catalog))

    fashion_cart = {
        "items": [
            {"id": 11, "productId": 1, "name": "Samsung Galaxy Watch 7 44mm Bluetooth", "price": 26999.10, "quantity": 1, "selected": False, "itemTotal": 26999.10},
            {"id": 99, "productId": 31, "name": "Allen Solly Merino Blend Crewneck Sweater", "price": 2499.0, "quantity": 1, "selected": True, "itemTotal": 2499.0},
        ],
        "totalItems": 2,
        "subtotal": 29498.10,
    }
    selected_fashion_only = {
        "items": [
            {"id": 99, "productId": 31, "name": "Allen Solly Merino Blend Crewneck Sweater", "price": 2499.0, "quantity": 1, "selected": True, "itemTotal": 2499.0},
        ],
        "selectedItemCount": 1,
        "subtotal": 2499.0,
    }

    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_cart", AsyncMock(return_value={"items": fashion_cart["items"][:1], "totalItems": 1, "subtotal": 26999.10}))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.add_to_cart", AsyncMock(return_value=fashion_cart))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.select_all_cart", AsyncMock(return_value=fashion_cart))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.select_cart_item", AsyncMock(return_value=selected_fashion_only))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_selected_cart", AsyncMock(return_value=selected_fashion_only))

    svc = ChatOrchestrationService(provider=DummyLLM(text="Proceeding to checkout with coupon SUPER20."), conv_manager=conv_mgr, retriever=retriever)
    user = AuthenticatedUser(user_id=101, email="u@edkart.com", role="USER", raw_token="tok")

    # 1. "add it in my cart" without prior context does NOT add a random catalog item
    res_no_ctx = await svc.process_chat(user, "add it in my cart")
    assert res_no_ctx.tool_executed == "retrieval_service.resolve_single_product"

    # 2. "checkout the lenovo watch in my cart" does NOT falsely select Samsung Galaxy Watch 7
    res_mismatch = await svc.process_chat(user, "checkout the lenovo watch in my cart")
    assert res_mismatch.data is None or res_mismatch.data.get("action") != "REDIRECT_CHECKOUT"

    # 3. Fashion item + coupon checkout succeeds across all categories
    res_fashion = await svc.process_chat(user, "SUPER20 use this buy Allen Solly Merino Blend Crewneck Sweater only")
    assert res_fashion.intent == "CHECKOUT_REDIRECT"
    assert res_fashion.data["action"] == "REDIRECT_CHECKOUT"
    assert res_fashion.data["coupon_code"] == "SUPER20"
    assert res_fashion.data["selected_items"][0]["name"] == "Allen Solly Merino Blend Crewneck Sweater"


@pytest.mark.asyncio
async def test_bulk_cart_delete_except_clear_all_coupon_and_after_sales(tmp_path, monkeypatch):
    assert intent_classifier.classify("Remove all items from my cart except the camera") == "CART_REMOVE"
    assert intent_classifier.classify("Delete all the items from my cart") == "CART_REMOVE"
    assert intent_classifier.classify("I tell you to remove all the items") == "CART_REMOVE"
    assert intent_classifier.classify("use the coupen code SUPER20") == "APPLY_COUPON"
    assert intent_classifier.classify("Request order cancellation for Lenovo ThinkPad") == "AFTER_SALES_REQUEST"
    assert intent_classifier.classify("Cancel all products in order EDK-1111") == "AFTER_SALES_REQUEST"
    assert intent_classifier.classify("Return Sony WH-1000XM5") == "AFTER_SALES_REQUEST"

    conv_mgr = ConversationManager(db_path=str(tmp_path / "bulk_aftersales.db"))
    retriever = ProductRetrievalService(ttl_seconds=60)
    monkeypatch.setattr(settings, "MCP_ENABLED", False)

    cart_three = {
        "items": [
            {"id": 11, "productId": 1, "name": "Samsung Galaxy Watch 7", "category": "Smartwatches", "price": 26999, "quantity": 1},
            {"id": 12, "productId": 2, "name": "Lenovo ThinkPad E14", "category": "Laptops", "price": 51291, "quantity": 1},
            {"id": 13, "productId": 3, "name": "Sony Alpha ILCE-7M4 Camera", "category": "Cameras", "price": 199940, "quantity": 1},
        ],
        "totalItems": 3,
        "subtotal": 278230,
    }
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_cart", AsyncMock(return_value=cart_three))
    remove_mock = AsyncMock(return_value={"items": [cart_three["items"][2]], "totalItems": 1, "subtotal": 199940})
    monkeypatch.setattr("app.tools.customer_tools.backend_client.remove_cart_item", remove_mock)
    clear_mock = AsyncMock(return_value={"items": [], "totalItems": 0, "subtotal": 0})
    monkeypatch.setattr("app.tools.customer_tools.backend_client.clear_cart", clear_mock)
    validate_coupon_mock = AsyncMock(return_value={"valid": True, "code": "SUPER20", "discountType": "PERCENTAGE", "discountValue": 20})
    monkeypatch.setattr("app.tools.customer_tools.backend_client.validate_coupon", validate_coupon_mock)

    orders_sample = [
        {
            "orderNo": "EDK-1111",
            "status": "PROCESSING",
            "orderItem": [
                {"id": 501, "name": "Lenovo ThinkPad E14", "quantity": 1, "fulfillmentStatus": "PROCESSING"},
                {"id": 502, "name": "Logitech MX Master 3S", "quantity": 2, "fulfillmentStatus": "PROCESSING"},
            ],
        },
        {
            "orderNo": "EDK-2222",
            "status": "DELIVERED",
            "orderItem": [
                {"id": 601, "name": "Sony WH-1000XM5", "quantity": 1, "fulfillmentStatus": "DELIVERED"},
            ],
        },
    ]
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_orders", AsyncMock(return_value=orders_sample))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_payment_attempts", AsyncMock(return_value=[]))
    after_sales_mock = AsyncMock(side_effect=lambda _uid, payload: [{"id": 900, "orderNo": payload["orderNo"], "caseType": payload["caseType"], "status": "REQUESTED"}])
    monkeypatch.setattr("app.tools.customer_tools.backend_client.request_customer_after_sales", after_sales_mock)

    svc = ChatOrchestrationService(provider=DummyLLM(text="Action completed."), conv_manager=conv_mgr, retriever=retriever)
    user = AuthenticatedUser(user_id=101, email="u@edkart.com", role="USER", raw_token="tok")

    # 1. Remove all except camera keeps ID 13 and deletes IDs 11 and 12 (never deletes 13!)
    res_except = await svc.process_chat(user, "Remove all items from my cart except the camera")
    assert res_except.tool_executed == "customer_tools.remove_my_cart_item"
    deleted_ids = [call.args[1] for call in remove_mock.await_args_list]
    assert deleted_ids == [11, 12]
    assert len(res_except.data["cart"]["items"]) == 1
    assert res_except.data["cart"]["items"][0]["id"] == 13

    # 2. Delete all items calls clear_cart cleanly
    res_clear = await svc.process_chat(user, "Delete all the items from my cart")
    assert res_clear.tool_executed == "customer_tools.clear_my_cart"
    clear_mock.assert_awaited_once_with(101)
    assert res_clear.data["cart"]["items"] == []

    # 3. Use coupon code validates SUPER20 and returns APPLY_COUPON action
    res_coupon = await svc.process_chat(user, "use the coupen code SUPER20")
    assert res_coupon.tool_executed == "customer_tools.validate_coupon"
    assert res_coupon.data["action"] == "APPLY_COUPON"
    assert res_coupon.data["coupon_code"] == "SUPER20"

    # 4. Cancel specific product
    res_cancel_one = await svc.process_chat(user, "Request order cancellation for Lenovo ThinkPad")
    assert res_cancel_one.tool_executed == "customer_tools.request_after_sales_case"
    first_payload = after_sales_mock.await_args_list[0].args[1]
    assert first_payload["orderNo"] == "EDK-1111"
    assert first_payload["caseType"] == "CANCELLATION"
    assert first_payload["items"] == [{"orderItemId": 501, "quantity": 1}]

    # 5. Cancel ALL products in order
    res_cancel_all = await svc.process_chat(user, "Cancel all products in order EDK-1111")
    assert res_cancel_all.tool_executed == "customer_tools.request_after_sales_case"
    all_payload = after_sales_mock.await_args_list[1].args[1]
    assert all_payload["items"] == [{"orderItemId": 501, "quantity": 1}, {"orderItemId": 502, "quantity": 2}]

    # 6. Return delivered product
    res_return = await svc.process_chat(user, "Return Sony WH-1000XM5")
    assert res_return.tool_executed == "customer_tools.request_after_sales_case"
    ret_payload = after_sales_mock.await_args_list[2].args[1]
    assert ret_payload["orderNo"] == "EDK-2222"
    assert ret_payload["caseType"] == "RETURN"
    assert ret_payload["items"] == [{"orderItemId": 601, "quantity": 1}]


@pytest.mark.asyncio
async def test_natural_buy_checkout_wordings_always_redirect(tmp_path, monkeypatch):
    for phrase in [
        "Buy product in my cart",
        "help me to buy the product in the cart",
        "checkout for buy",
        "proceed to buy",
    ]:
        assert intent_classifier.classify(phrase) == "CHECKOUT_REDIRECT", f"Failed for phrase: {phrase}"

    conv_mgr = ConversationManager(db_path=str(tmp_path / "natural_buy.db"))
    retriever = ProductRetrievalService(ttl_seconds=60)
    monkeypatch.setattr(settings, "MCP_ENABLED", False)

    cart_one_selected = {
        "items": [
            {"id": 201, "productId": 7, "name": "OnePlus 12 5G (16GB RAM)", "price": 64999.0, "quantity": 1, "selected": True, "itemTotal": 64999.0}
        ],
        "totalItems": 1,
        "subtotal": 64999.0,
    }
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_cart", AsyncMock(return_value=cart_one_selected))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_selected_cart", AsyncMock(return_value=cart_one_selected))

    svc = ChatOrchestrationService(provider=DummyLLM(text="Redirecting you to /checkout."), conv_manager=conv_mgr, retriever=retriever)
    user = AuthenticatedUser(user_id=101, email="u@edkart.com", role="USER", raw_token="tok")

    for phrase in ["Buy product in my cart", "help me to buy the product in the cart", "checkout for buy"]:
        res = await svc.process_chat(user, phrase)
        assert res.intent == "CHECKOUT_REDIRECT"
        assert res.data["action"] == "REDIRECT_CHECKOUT"
        assert res.data["redirect_url"] == "/checkout"
        assert res.data["selected_items"][0]["name"] == "OnePlus 12 5G (16GB RAM)"


@pytest.mark.asyncio
async def test_multi_product_add_category_cart_checkout_and_followup_redirect(tmp_path, monkeypatch):
    assert intent_classifier.classify("buy the mobiles in my cart") == "CHECKOUT_REDIRECT"
    assert intent_classifier.classify("checkout the mobiles in my cart") == "CHECKOUT_REDIRECT"
    assert intent_classifier.classify("i use bank payment") == "CHECKOUT_REDIRECT"
    assert (
        intent_classifier.classify(
            "yes proceed",
            history=[{"role": "assistant", "content": "Would you like to proceed to checkout or continue shopping?"}],
        )
        == "CHECKOUT_REDIRECT"
    )
    assert (
        intent_classifier.classify(
            "okey",
            history=[{"role": "assistant", "content": "Would you like to proceed to payment?"}],
        )
        == "CHECKOUT_REDIRECT"
    )

    conv_mgr = ConversationManager(db_path=str(tmp_path / "multi_checkout.db"))
    retriever = ProductRetrievalService(ttl_seconds=60)
    monkeypatch.setattr(settings, "MCP_ENABLED", False)

    catalog = [
        {"id": 10, "name": "Google Pixel 9 Pro 5G", "category": "Smartphones", "brand": "Google", "price": 109999.0, "stock": 40, "status": "ACTIVE", "rating": 4.8},
        {"id": 11, "name": "Apple iPhone 16 Pro Max", "category": "Smartphones", "brand": "Apple", "price": 144900.0, "stock": 30, "status": "ACTIVE", "rating": 4.9},
        {"id": 12, "name": "OnePlus 12 5G (16GB RAM)", "category": "Smartphones", "brand": "OnePlus", "price": 64999.0, "stock": 50, "status": "ACTIVE", "rating": 4.7},
        {"id": 20, "name": "Dell XPS 16 OLED Laptop", "category": "Laptops", "brand": "Dell", "price": 249990.0, "stock": 10, "status": "ACTIVE", "rating": 4.7},
    ]
    monkeypatch.setattr("app.services.retrieval_service.backend_client.get_all_public_products", AsyncMock(return_value=catalog))

    full_cart = {
        "items": [
            {"id": 301, "productId": 10, "name": "Google Pixel 9 Pro 5G", "category": "Smartphones", "price": 109999.0, "quantity": 1, "selected": True, "itemTotal": 109999.0},
            {"id": 302, "productId": 11, "name": "Apple iPhone 16 Pro Max", "category": "Smartphones", "price": 144900.0, "quantity": 1, "selected": True, "itemTotal": 144900.0},
            {"id": 303, "productId": 12, "name": "OnePlus 12 5G (16GB RAM)", "category": "Smartphones", "price": 64999.0, "quantity": 1, "selected": True, "itemTotal": 64999.0},
            {"id": 304, "productId": 20, "name": "Dell XPS 16 OLED Laptop", "category": "Laptops", "price": 249990.0, "quantity": 1, "selected": False, "itemTotal": 249990.0},
        ],
        "totalItems": 4,
        "subtotal": 319898.0,
    }
    mobiles_only_cart = {
        "items": full_cart["items"][:3],
        "selectedItemCount": 3,
        "subtotal": 319898.0,
    }

    add_mock = AsyncMock(return_value=full_cart)
    select_all_mock = AsyncMock(return_value=full_cart)
    select_one_mock = AsyncMock(return_value=mobiles_only_cart)
    monkeypatch.setattr("app.tools.customer_tools.backend_client.add_to_cart", add_mock)
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_cart", AsyncMock(return_value=full_cart))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_selected_cart", AsyncMock(return_value=mobiles_only_cart))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.select_all_cart", select_all_mock)
    monkeypatch.setattr("app.tools.customer_tools.backend_client.select_cart_item", select_one_mock)
    monkeypatch.setattr(
        "app.tools.customer_tools.backend_client.validate_coupon",
        AsyncMock(return_value={"valid": True, "code": "SUPER20", "discountType": "PERCENTAGE", "discountValue": 20.0, "discountAmount": 63979.6}),
    )

    llm = DummyLLM(text="Would you like to proceed to checkout?")
    svc = ChatOrchestrationService(provider=llm, conv_manager=conv_mgr, retriever=retriever)
    user = AuthenticatedUser(user_id=101, email="u@edkart.com", role="USER", raw_token="tok")

    # 1. "Add the google and Apple iphone to my cart" adds BOTH products
    res_add = await svc.process_chat(user, "Add the google and Apple iphone to my cart")
    assert res_add.intent == "CART_ADD"
    added_ids = [call.args[1] for call in add_mock.await_args_list]
    assert 10 in added_ids and 11 in added_ids

    # 2. "buy the mobiles in my cart" selects all 3 smartphones exclusively & redirects to /checkout
    res_mobiles = await svc.process_chat(user, "buy the mobiles in my cart", conversation_id=res_add.conversation_id)
    assert res_mobiles.intent == "CHECKOUT_REDIRECT"
    assert res_mobiles.data["action"] == "REDIRECT_CHECKOUT"
    assert res_mobiles.data["redirect_url"] == "/checkout"
    selected_ids_passed = [call.args[1] for call in select_one_mock.await_args_list]
    assert set(selected_ids_passed) == {301, 302, 303}

    # 3. Apply SUPER20 then reply "yes proceed" -> redirects to /checkout with SUPER20 carried forward
    res_coupon = await svc.process_chat(user, "yes apply SUPER20", conversation_id=res_add.conversation_id)
    assert res_coupon.data["action"] == "APPLY_COUPON"

    res_proceed = await svc.process_chat(user, "yes proceed", conversation_id=res_add.conversation_id)
    assert res_proceed.intent == "CHECKOUT_REDIRECT"
    assert res_proceed.data["action"] == "REDIRECT_CHECKOUT"
    assert res_proceed.data["redirect_url"] == "/checkout"
    assert res_proceed.data["coupon_code"] == "SUPER20"

    # 4. Saying "i use bank payment" also redirects to /checkout cleanly
    res_bank = await svc.process_chat(user, "i use bank payment", conversation_id=res_add.conversation_id)
    assert res_bank.intent == "CHECKOUT_REDIRECT"
    assert res_bank.data["action"] == "REDIRECT_CHECKOUT"
    assert res_bank.data["redirect_url"] == "/checkout"


@pytest.mark.asyncio
async def test_mixed_cart_asks_selected_unselected_or_all_and_trailing_quantity(tmp_path, monkeypatch):
    # Trailing quantity extraction without breaking model numbers
    assert context_manager.extract("add the Sony WH-1000XM5 2 to my cart").quantity == 2
    assert context_manager.extract("Add iPhone 16 to my cart").quantity == 1

    # Intent recognition for multi-word "check out" and typo "vheck out"
    assert intent_classifier.classify("check out all the items in my cart") == "CHECKOUT_REDIRECT"
    assert intent_classifier.classify("check out all selected and unselected items in my cart") == "CHECKOUT_REDIRECT"
    assert intent_classifier.classify("vheck out now") == "CHECKOUT_REDIRECT"

    conv_mgr = ConversationManager(db_path=str(tmp_path / "mixed_choice.db"))
    retriever = ProductRetrievalService(ttl_seconds=60)
    monkeypatch.setattr(settings, "MCP_ENABLED", False)

    catalog = [
        {"id": 9, "name": "Sony WH-1000XM5 Wireless ANC Headphones", "category": "Headphones", "brand": "Sony", "price": 25491.5, "stock": 40, "status": "ACTIVE", "rating": 4.8},
        {"id": 31, "name": "Allen Solly Merino Blend Crewneck Sweater", "category": "Fashion", "brand": "Allen Solly", "price": 2499.0, "stock": 140, "status": "ACTIVE", "rating": 4.4},
    ]
    monkeypatch.setattr("app.services.retrieval_service.backend_client.get_all_public_products", AsyncMock(return_value=catalog))

    mixed_cart = {
        "items": [
            {"id": 401, "productId": 9, "name": "Sony WH-1000XM5 Wireless ANC Headphones", "category": "Headphones", "price": 25491.5, "quantity": 1, "selected": False, "itemTotal": 25491.5},
            {"id": 402, "productId": 31, "name": "Allen Solly Merino Blend Crewneck Sweater", "category": "Fashion", "price": 2499.0, "quantity": 1, "selected": True, "itemTotal": 2499.0},
        ],
        "totalItems": 2,
        "subtotal": 27990.5,
    }
    all_selected_cart = {
        "items": [
            {**mixed_cart["items"][0], "selected": True},
            {**mixed_cart["items"][1], "selected": True},
        ],
        "selectedItemCount": 2,
        "subtotal": 27990.5,
    }

    add_mock = AsyncMock(return_value=mixed_cart)
    select_all_mock = AsyncMock(return_value=mixed_cart)
    select_one_mock = AsyncMock(return_value=all_selected_cart)
    monkeypatch.setattr("app.tools.customer_tools.backend_client.add_to_cart", add_mock)
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_cart", AsyncMock(return_value=mixed_cart))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_selected_cart", AsyncMock(return_value=all_selected_cart))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.select_all_cart", select_all_mock)
    monkeypatch.setattr("app.tools.customer_tools.backend_client.select_cart_item", select_one_mock)

    # Dummy LLM deliberately tries to say "You are now being redirected to `/checkout`" even on choice turn
    svc = ChatOrchestrationService(
        provider=DummyLLM(text="You are now being redirected to `/checkout` to complete payment."),
        conv_manager=conv_mgr,
        retriever=retriever,
    )
    user = AuthenticatedUser(user_id=101, email="u@edkart.com", role="USER", raw_token="tok")

    # 1. Trailing quantity "add the Sony WH-1000XM5 2 to my cart" sends qty=2
    res_add = await svc.process_chat(user, "add the Sony WH-1000XM5 2 to my cart")
    assert res_add.intent == "CART_ADD"
    assert add_mock.await_args.args[2] == 2

    # 2. Mixed cart checkout asks whether user wants selected, unselected, or all items AND blocks false redirect prose
    res_choice = await svc.process_chat(user, "check out all the items in my cart", conversation_id=res_add.conversation_id)
    assert res_choice.intent == "CHECKOUT_REDIRECT"
    assert res_choice.data["action"] == "CHECKOUT_CHOICE_REQUIRED"
    assert "selected items only" in res_choice.response.lower()
    assert "redirected to `/checkout`" not in res_choice.response.lower()
    assert "Checkout all items in cart" in res_choice.suggested_queries

    # 3. Answering "Checkout all items in cart" selects all items and redirects to /checkout
    res_all = await svc.process_chat(user, "Checkout all items in cart", conversation_id=res_add.conversation_id)
    assert res_all.data["action"] == "REDIRECT_CHECKOUT"
    assert res_all.data["redirect_url"] == "/checkout"
    assert {c.args[1] for c in select_one_mock.await_args_list} >= {401, 402}

    # 4. Typo "vheck out now" on mixed cart prompts choice; "yes include the Sony WH-1000XM5 headphones" merges & redirects
    res_typo = await svc.process_chat(user, "vheck out now", conversation_id=res_add.conversation_id)
    assert res_typo.data["action"] == "CHECKOUT_CHOICE_REQUIRED"

    select_all_mock.reset_mock()
    select_one_mock.reset_mock()
    res_inc = await svc.process_chat(
        user,
        "yes include the Sony WH-1000XM5 headphones",
        conversation_id=res_add.conversation_id,
    )
    assert res_inc.intent == "CHECKOUT_REDIRECT"
    assert res_inc.data["action"] == "REDIRECT_CHECKOUT"
    assert res_inc.data["redirect_url"] == "/checkout"
    select_all_mock.assert_not_called()
    assert select_one_mock.await_args.args[1] == 401

    # 5. Explicit "check out all selected and unselected items in my cart" skips extra prompt & redirects directly
    res_direct_all = await svc.process_chat(user, "check out all selected and unselected items in my cart")
    assert res_direct_all.data["action"] == "REDIRECT_CHECKOUT"
    assert res_direct_all.data["redirect_url"] == "/checkout"


@pytest.mark.asyncio
async def test_wishlist_view_move_copy_remove_and_checkout_redirect(tmp_path, monkeypatch):
    # Including common typo "whislist" from real user query
    assert intent_classifier.classify("What are the products in my whislist") == "WISHLIST_VIEW"
    assert intent_classifier.classify("Copy Dell XPS from wishlist to cart") == "WISHLIST_COPY_TO_CART"
    assert intent_classifier.classify("Move Dell XPS from wishlist to cart") == "WISHLIST_MOVE_TO_CART"
    assert intent_classifier.classify("Buy Dell XPS from my wishlist") == "WISHLIST_CHECKOUT"
    assert intent_classifier.classify("Remove Dell XPS from my wishlist") == "WISHLIST_REMOVE"

    conv_mgr = ConversationManager(db_path=str(tmp_path / "wishlist.db"))
    retriever = ProductRetrievalService(ttl_seconds=60)
    monkeypatch.setattr(settings, "MCP_ENABLED", False)

    wl_with_xps = {
        "userId": 101,
        "totalItems": 1,
        "items": [
            {"id": 2, "productId": 2, "name": "Dell XPS 16 OLED Laptop", "category": "Laptops", "price": 249990.0, "stock": 10, "rating": 4.7}
        ],
    }
    wl_empty = {"userId": 101, "totalItems": 0, "items": []}
    cart_with_xps = {
        "items": [
            {"id": 501, "productId": 2, "name": "Dell XPS 16 OLED Laptop", "category": "Laptops", "price": 249990.0, "quantity": 1, "selected": True, "itemTotal": 249990.0}
        ],
        "totalItems": 1,
        "selectedItemCount": 1,
        "subtotal": 249990.0,
    }

    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_wishlist", AsyncMock(return_value=wl_with_xps))
    copy_mock = AsyncMock(return_value={"status": "SUCCESS", "wishlist": wl_with_xps, "cart": cart_with_xps})
    move_mock = AsyncMock(return_value={"status": "SUCCESS", "wishlist": wl_empty, "cart": cart_with_xps})
    monkeypatch.setattr("app.tools.customer_tools.backend_client.copy_wishlist_to_cart", copy_mock)
    monkeypatch.setattr("app.tools.customer_tools.backend_client.move_wishlist_to_cart", move_mock)
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_cart", AsyncMock(return_value=cart_with_xps))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.select_all_cart", AsyncMock(return_value=cart_with_xps))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.select_cart_item", AsyncMock(return_value=cart_with_xps))
    monkeypatch.setattr("app.tools.customer_tools.backend_client.get_selected_cart", AsyncMock(return_value=cart_with_xps))

    svc = ChatOrchestrationService(provider=DummyLLM(text="Wishlist updated."), conv_manager=conv_mgr, retriever=retriever)
    user = AuthenticatedUser(user_id=101, email="u@edkart.com", role="USER", raw_token="tok")

    # 1. View wishlist (with typo)
    res_view = await svc.process_chat(user, "What are the products in my whislist")
    assert res_view.intent == "WISHLIST_VIEW"
    assert res_view.data["wishlist"]["items"][0]["name"] == "Dell XPS 16 OLED Laptop"

    # 2. Copy from wishlist to cart (keeps item in wishlist)
    res_copy = await svc.process_chat(user, "Copy Dell XPS from wishlist to cart")
    assert res_copy.intent == "WISHLIST_COPY_TO_CART"
    copy_mock.assert_awaited_once_with(101, 2, 1)
    assert res_copy.data["wishlist"]["totalItems"] == 1

    # 3. Move from wishlist to cart (removes item from wishlist)
    res_move = await svc.process_chat(user, "Move Dell XPS from wishlist to cart")
    assert res_move.intent == "WISHLIST_MOVE_TO_CART"
    move_mock.assert_awaited_once_with(101, 2, 1)
    assert res_move.data["wishlist"]["totalItems"] == 0

    # 4. Buy/checkout directly from wishlist redirects to /checkout
    res_checkout = await svc.process_chat(user, "Buy Dell XPS from my wishlist")
    assert res_checkout.intent == "WISHLIST_CHECKOUT"
    assert res_checkout.data["action"] == "REDIRECT_CHECKOUT"
    assert res_checkout.data["redirect_url"] == "/checkout"
    assert res_checkout.data["source"] == "WISHLIST"
    assert res_checkout.data["selected_items"][0]["name"] == "Dell XPS 16 OLED Laptop"
