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
