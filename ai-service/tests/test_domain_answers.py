import pytest
from unittest.mock import AsyncMock

from app.core.security import AuthenticatedUser
from app.services.conversation_manager import conversation_manager
from app.services.rag_service import rag_service
from app.tools.customer_tools import customer_tools
from app.tools.seller_tools import seller_tools


def stub_conversation(monkeypatch):
    monkeypatch.setattr(conversation_manager, "get_or_create", lambda **kwargs: "conv_test")
    monkeypatch.setattr(conversation_manager, "add_message", lambda *args, **kwargs: None)
    monkeypatch.setattr(conversation_manager, "get_recent_history", lambda *args, **kwargs: [])
    monkeypatch.setattr(
        rag_service,
        "_call_ollama_or_fallback",
        AsyncMock(side_effect=AssertionError("verified account data should be returned directly")),
    )


@pytest.mark.asyncio
async def test_delivered_order_question_lists_ordered_products(monkeypatch):
    stub_conversation(monkeypatch)
    monkeypatch.setattr(
        customer_tools,
        "get_my_orders",
        AsyncMock(return_value={
            "status": "SUCCESS",
            "orders_count": 1,
            "orders": [
                {
                    "orderNo": "EDK-1234ABCD",
                    "status": "DELIVERED",
                    "paymentStatus": "PAID",
                    "totalAmount": 59990.0,
                    "createdAt": "2026-12-09T14:06:45.563947",
                    "orderItem": [
                        {"name": "Sony Headphones", "quantity": 1, "price": 59990.0}
                    ],
                }
            ],
        }),
    )

    response = await rag_service.process_chat(
        AuthenticatedUser(user_id=101, email="user@edkart.com", role="USER"),
        "What products were delivered?",
    )

    assert response.intent == "ORDER_DELIVERED"
    assert "Order EDK-1234ABCD · Delivered · Payment: Paid" in response.response
    assert "Sony Headphones × 1 (₹59,990.00 each)" in response.response
    assert "9 Dec 2026" in response.response


@pytest.mark.asyncio
async def test_payment_question_lists_paid_and_failed_order_products(monkeypatch):
    stub_conversation(monkeypatch)
    monkeypatch.setattr(
        customer_tools,
        "get_my_orders",
        AsyncMock(return_value={
            "status": "SUCCESS",
            "orders": [
                {
                    "orderNo": "EDK-PAID",
                    "status": "PROCESSING",
                    "paymentStatus": "PAID",
                    "totalAmount": 115498.95,
                    "orderItem": [{"name": "Google Pixel 9 Pro", "quantity": 1, "price": 109999.0}],
                },
                {
                    "orderNo": "EDK-FAILED",
                    "status": "CANCELLED",
                    "paymentStatus": "FAILED",
                    "totalAmount": 54990.0,
                    "orderItem": [{"name": "PlayStation 5 Slim", "quantity": 1, "price": 54990.0}],
                },
            ],
            "payment_attempts": [
                {
                    "razorpayOrderId": "order_failed",
                    "status": "FAILED",
                    "amountInr": 54990.0,
                    "createdAt": "2026-12-10T10:00:00",
                    "failureDescription": "Payment declined",
                    "items": [
                        {"productId": 9, "name": "Sony PlayStation 5 Slim", "quantity": 1, "unitPrice": 54990.0}
                    ],
                }
            ],
        }),
    )

    response = await rag_service.process_chat(
        AuthenticatedUser(user_id=101, email="user@edkart.com", role="USER"),
        "What are the products I ordered with successful and failed payment?",
    )

    assert response.intent == "ORDER_PAYMENT"
    assert "Google Pixel 9 Pro × 1" in response.response
    assert "Payment: Paid" in response.response
    assert "PlayStation 5 Slim × 1" in response.response
    assert "Payment: Failed" in response.response
    assert "Payment failed · Amount ₹54,990.00" in response.response
    assert "Payment declined" in response.response


@pytest.mark.asyncio
async def test_seller_inventory_answer_reports_catalog_and_stock_counts(monkeypatch):
    stub_conversation(monkeypatch)
    monkeypatch.setattr(
        seller_tools,
        "get_my_inventory",
        AsyncMock(return_value={
            "status": "SUCCESS",
            "total_products": 2,
            "total_stock_units": 4,
            "low_stock_count": 2,
            "out_of_stock_count": 1,
            "products": [
                {"name": "Headphones", "stock": 4, "status": "ACTIVE", "category": "Audio"},
                {"name": "Gaming Mouse", "stock": 0, "status": "OUT_OF_STOCK", "category": "Accessories"},
            ],
        }),
    )

    response = await rag_service.process_chat(
        AuthenticatedUser(user_id=205, email="seller@edkart.com", role="SELLER", seller_id=55),
        "How many products are in my store and what is the stock?",
    )

    assert response.intent == "SELLER_INVENTORY"
    assert "2 product(s) and 4 units in stock" in response.response
    assert "Headphones: 4 unit(s)" in response.response
    assert "Gaming Mouse: 0 unit(s)" in response.response


@pytest.mark.asyncio
async def test_laptop_search_applies_category_and_budget_filters(monkeypatch):
    stub_conversation(monkeypatch)
    search = AsyncMock(return_value={
        "status": "SUCCESS",
        "products": [
            {
                "id": 20,
                "name": "EdKart Laptop",
                "category": "Laptops",
                "price": 55000.0,
                "stock": 4,
                "seller": "EdKart Store",
                "description": "16GB RAM, 512GB SSD",
            }
        ],
    })
    monkeypatch.setattr(customer_tools, "search_public_products", search)

    response = await rag_service.process_chat(
        AuthenticatedUser(user_id=101, email="user@edkart.com", role="USER"),
        "Find laptops under ₹60,000",
    )

    search.assert_awaited_once_with(
        query="Find laptops under ₹60,000",
        category="Laptops",
        max_price=60000.0,
    )
    assert "EdKart Laptop" in response.response
    assert "16GB RAM, 512GB SSD" in response.response


@pytest.mark.asyncio
async def test_stock_update_requires_a_product_match(monkeypatch):
    stub_conversation(monkeypatch)
    monkeypatch.setattr(
        seller_tools,
        "get_my_products",
        AsyncMock(return_value={
            "status": "SUCCESS",
            "products": [{"id": 9, "name": "Sony PlayStation 5 Slim 1TB"}],
        }),
    )
    update_stock = AsyncMock()
    monkeypatch.setattr(seller_tools, "update_my_stock", update_stock)

    response = await rag_service.process_chat(
        AuthenticatedUser(user_id=205, email="seller@edkart.com", role="SELLER", seller_id=55),
        "Update stock to 50 units",
    )

    assert response.intent == "SELLER_INVENTORY_UPDATE"
    assert "specify which of your products" in response.response
    update_stock.assert_not_awaited()


@pytest.mark.asyncio
async def test_adding_numbered_product_does_not_use_model_number_as_quantity(monkeypatch):
    stub_conversation(monkeypatch)
    monkeypatch.setattr(
        customer_tools,
        "search_public_products",
        AsyncMock(return_value={
            "status": "SUCCESS",
            "products": [{"id": 29, "name": "Google Pixel 9 Pro 5G"}],
        }),
    )
    add_item = AsyncMock(return_value={
        "status": "SUCCESS",
        "cart": {
            "items": [{"name": "Google Pixel 9 Pro 5G", "quantity": 1, "price": 109999.0}],
            "totalItems": 1,
            "subtotal": 109999.0,
        },
    })
    monkeypatch.setattr(customer_tools, "add_item_to_my_cart", add_item)

    response = await rag_service.process_chat(
        AuthenticatedUser(user_id=101, email="user@edkart.com", role="USER"),
        "Add Google Pixel 9 Pro 5G to my cart",
    )

    add_item.assert_awaited_once_with(101, 29, 1)
    assert "Google Pixel 9 Pro 5G" in response.response


@pytest.mark.asyncio
async def test_ambiguous_product_add_asks_instead_of_adding_first_result(monkeypatch):
    stub_conversation(monkeypatch)
    monkeypatch.setattr(
        customer_tools,
        "search_public_products",
        AsyncMock(return_value={
            "status": "SUCCESS",
            "products": [
                {"id": 7, "name": "Sony WH-1000XM5 Wireless ANC"},
                {"id": 8, "name": "Bose QuietComfort Headphones"},
            ],
        }),
    )
    add_item = AsyncMock()
    monkeypatch.setattr(customer_tools, "add_item_to_my_cart", add_item)

    response = await rag_service.process_chat(
        AuthenticatedUser(user_id=101, email="user@edkart.com", role="USER"),
        "Add headphones to my cart",
    )

    assert "several possible products" in response.response
    add_item.assert_not_awaited()


@pytest.mark.asyncio
async def test_cart_backend_error_is_not_reported_as_empty_cart(monkeypatch):
    stub_conversation(monkeypatch)
    monkeypatch.setattr(
        customer_tools,
        "get_my_cart",
        AsyncMock(return_value={
            "status": "ERROR",
            "message": "Failed to retrieve your cart: backend unavailable",
        }),
    )

    response = await rag_service.process_chat(
        AuthenticatedUser(user_id=101, email="user@edkart.com", role="USER"),
        "Show my cart",
    )

    assert "backend unavailable" in response.response
    assert "currently empty" not in response.response
