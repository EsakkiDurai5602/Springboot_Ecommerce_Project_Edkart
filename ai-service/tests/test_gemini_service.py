from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.config.settings import settings
from app.services.rag_service import RAGService


@pytest.mark.asyncio
async def test_gemini_generation_uses_model_and_grounded_prompt(monkeypatch):
    create_interaction = AsyncMock(return_value=SimpleNamespace(output_text="  Answer  "))
    service = RAGService()
    service.gemini_client = SimpleNamespace(
        aio=SimpleNamespace(
            interactions=SimpleNamespace(create=create_interaction),
        ),
    )
    monkeypatch.setattr(settings, "GEMINI_MODEL", "gemini-test")

    response = await service._call_gemini(
        system_prompt="System instructions",
        history=[],
        user_message="Where is my order?",
        grounded_context="Order EDK-123 is processing.",
    )

    assert response == "Answer"
    create_interaction.assert_awaited_once_with(
        model="gemini-test",
        system_instruction="System instructions",
        input=(
            "GROUNDED DATABASE CONTEXT & TOOL RESULTS:\n"
            "Order EDK-123 is processing.\n\n"
            "CUSTOMER / SELLER QUESTION: Where is my order?\n\n"
            "Provide a direct, helpful, and concise response:"
        ),
        generation_config={"temperature": 0.2},
    )


@pytest.mark.asyncio
async def test_gemini_generation_requires_api_key(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    service = RAGService()

    with pytest.raises(RuntimeError, match="GEMINI_API_KEY is not configured"):
        await service._call_gemini(
            system_prompt="System instructions",
            history=[],
            user_message="Hello",
            grounded_context="",
        )


@pytest.mark.asyncio
async def test_gemini_generation_includes_recent_history(monkeypatch):
    create_interaction = AsyncMock(return_value=SimpleNamespace(output_text="Recommended Pixel 9 Pro"))
    service = RAGService()
    service.gemini_client = SimpleNamespace(
        aio=SimpleNamespace(
            interactions=SimpleNamespace(create=create_interaction),
        ),
    )
    monkeypatch.setattr(settings, "GEMINI_MODEL", "gemini-2.5-flash")

    response = await service._call_gemini(
        system_prompt="System instructions",
        history=[
            {"role": "user", "content": "Show phones under 90000"},
            {"role": "assistant", "content": "Here are 2 phones."},
        ],
        user_message="Compare those two phones",
        grounded_context="1. Pixel 9 Pro ₹89,999\n2. Galaxy S25 ₹82,000",
    )

    assert response == "Recommended Pixel 9 Pro"
    sent_input = create_interaction.await_args.kwargs["input"]
    assert "RECENT CONVERSATION:" in sent_input
    assert "USER: Show phones under 90000" in sent_input
    assert "ASSISTANT: Here are 2 phones." in sent_input


@pytest.mark.asyncio
async def test_gemini_falls_back_to_models_generate_content(monkeypatch):
    create_interaction = AsyncMock(side_effect=RuntimeError("interactions unavailable"))
    generate_content = AsyncMock(return_value=SimpleNamespace(text="  Fallback Gemini answer  "))
    service = RAGService()
    service.gemini_client = SimpleNamespace(
        aio=SimpleNamespace(
            interactions=SimpleNamespace(create=create_interaction),
            models=SimpleNamespace(generate_content=generate_content),
        ),
    )
    monkeypatch.setattr(settings, "GEMINI_MODEL", "gemini-2.5-flash")

    response = await service._call_gemini(
        system_prompt="System instructions",
        history=[],
        user_message="Recommend a laptop",
        grounded_context="MacBook Air M3 ₹1,14,900",
    )

    assert response == "Fallback Gemini answer"
    generate_content.assert_awaited_once()


@pytest.mark.asyncio
async def test_rag_synthesizes_product_search_with_gemini(monkeypatch):
    from app.core.security import AuthenticatedUser
    from app.services.conversation_manager import conversation_manager
    from app.tools.customer_tools import customer_tools

    service = RAGService()
    service.gemini_client = object()  # Live Gemini configured

    monkeypatch.setattr(conversation_manager, "get_or_create", lambda **kwargs: "conv_gem")
    monkeypatch.setattr(conversation_manager, "add_message", lambda *args, **kwargs: None)
    monkeypatch.setattr(conversation_manager, "get_recent_history", lambda *args, **kwargs: [])
    monkeypatch.setattr(
        customer_tools,
        "search_public_products",
        AsyncMock(return_value={
            "status": "SUCCESS",
            "products": [
                {
                    "id": 10,
                    "name": "OnePlus 13 5G",
                    "category": "Smartphones",
                    "price": 69999,
                    "stock": 12,
                    "rating": 4.8,
                    "seller": "EdKart Direct",
                }
            ],
        }),
    )
    mock_call = AsyncMock(return_value="Here is the top smartphone under ₹80,000: OnePlus 13 5G at ₹69,999.")
    monkeypatch.setattr(service, "_call_gemini", mock_call)

    user = AuthenticatedUser(user_id=7, email="buyer@example.com", role="USER")
    reply = await service.process_chat(user, "Best smartphones under ₹80,000")

    assert "OnePlus 13 5G" in reply.response
    mock_call.assert_awaited_once()


@pytest.mark.asyncio
async def test_customer_tools_falls_back_to_sql_catalog_when_vector_empty(monkeypatch):
    from app.rag.embeddings import embedding_service
    from app.rag.vector_store import vector_store
    from app.services.backend_client import backend_client
    from app.tools.customer_tools import customer_tools

    monkeypatch.setattr(
        embedding_service,
        "get_embedding",
        AsyncMock(side_effect=RuntimeError("Ollama unavailable")),
    )
    monkeypatch.setattr(
        vector_store,
        "search_products",
        lambda **kwargs: [],
    )
    monkeypatch.setattr(
        backend_client,
        "search_public_catalog",
        AsyncMock(return_value=[
            {
                "id": 22,
                "name": "Samsung Galaxy S25",
                "category": "Smartphones",
                "price": 74999,
                "stock": 5,
                "rating": 4.7,
                "seller": "Samsung Store",
            }
        ]),
    )

    result = await customer_tools.search_public_products(
        query="smartphones",
        category="Smartphones",
        max_price=80000,
    )

    assert result["status"] == "SUCCESS"
    assert result["results_count"] == 1
    assert result["products"][0]["name"] == "Samsung Galaxy S25"
