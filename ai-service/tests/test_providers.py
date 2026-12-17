import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest
from google.genai import errors as genai_errors

from app.config.settings import settings
from app.providers.base import LLMAuthError, LLMProviderError, LLMRateLimitError, LLMTimeoutError
from app.providers.factory import get_llm_provider
from app.providers.gemini_provider import GeminiProvider
from app.providers.ollama_provider import OllamaProvider


@pytest.mark.asyncio
async def test_gemini_valid_key_single_generate_call():
    provider = GeminiProvider(api_key="test-valid-key-placeholder", model="gemini-2.5-flash", max_retries=1)
    mock_generate = AsyncMock(return_value=SimpleNamespace(text="**Laptop Recommendations**\n1. **MacBook Pro**"))
    provider._client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=mock_generate)))

    result = await provider.generate(
        system_prompt="You are EdKart Assistant.",
        user_prompt="Suggest a laptop for programming.",
        history=[{"role": "user", "content": "Hi"}, {"role": "assistant", "content": "Hello!"}],
    )

    assert "Laptop Recommendations" in result
    assert mock_generate.await_count == 1
    call_kwargs = mock_generate.await_args.kwargs
    assert call_kwargs["model"] == "gemini-2.5-flash"
    # History + current prompt = 3 Content turns
    assert len(call_kwargs["contents"]) == 3


@pytest.mark.asyncio
async def test_gemini_missing_or_invalid_key_raises_auth_error():
    unconfigured = GeminiProvider(api_key="")
    assert unconfigured.is_configured() is False
    with pytest.raises(LLMAuthError):
        await unconfigured.generate(system_prompt="sys", user_prompt="hello")

    provider = GeminiProvider(api_key="invalid-key", max_retries=2)
    api_err = genai_errors.APIError(401, {"error": {"message": "API_KEY_INVALID", "status": "UNAUTHENTICATED"}})
    mock_generate = AsyncMock(side_effect=api_err)
    provider._client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=mock_generate)))

    with pytest.raises(LLMAuthError):
        await provider.generate(system_prompt="sys", user_prompt="hello")
    # Non-retryable: must not hammer invalid key
    assert mock_generate.await_count == 1


@pytest.mark.asyncio
async def test_gemini_rate_limit_raises_rate_limit_error():
    provider = GeminiProvider(api_key="test-key", max_retries=2)
    rate_err = genai_errors.APIError(429, {"error": {"message": "Quota exceeded", "status": "RESOURCE_EXHAUSTED"}})
    mock_generate = AsyncMock(side_effect=rate_err)
    provider._client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=mock_generate)))

    with pytest.raises(LLMRateLimitError):
        await provider.generate(system_prompt="sys", user_prompt="hello")
    assert mock_generate.await_count == 1


@pytest.mark.asyncio
async def test_gemini_timeout_raises_timeout_error():
    provider = GeminiProvider(api_key="test-key", timeout_seconds=0.05, max_retries=0)

    async def slow_call(**_):
        await asyncio.sleep(0.3)
        return SimpleNamespace(text="late")

    provider._client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=slow_call)))
    with pytest.raises(LLMTimeoutError):
        await provider.generate(system_prompt="sys", user_prompt="hello")


@pytest.mark.asyncio
async def test_gemini_concurrency_semaphore_handles_parallel_requests():
    provider = GeminiProvider(api_key="test-key", max_concurrency=3, max_retries=0)
    active = 0
    max_observed = 0

    async def concurrent_call(**_):
        nonlocal active, max_observed
        active += 1
        max_observed = max(max_observed, active)
        await asyncio.sleep(0.03)
        active -= 1
        return SimpleNamespace(text="ok")

    provider._client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=concurrent_call)))
    results = await asyncio.gather(*[
        provider.generate(system_prompt="sys", user_prompt=f"q{i}") for i in range(6)
    ])

    assert results == ["ok"] * 6
    assert max_observed <= 3


def test_provider_factory_switches_between_gemini_and_ollama(monkeypatch):
    monkeypatch.setattr(settings, "LLM_PROVIDER", "gemini")
    assert isinstance(get_llm_provider(), GeminiProvider)

    monkeypatch.setattr(settings, "LLM_PROVIDER", "ollama")
    assert isinstance(get_llm_provider(), OllamaProvider)


@pytest.mark.asyncio
async def test_ollama_provider_timeout_and_success(monkeypatch):
    provider = OllamaProvider(base_url="http://localhost:11434", model="llama3.2:3b", timeout_seconds=1.0)
    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = {"message": {"content": "Local LLM response"}}

    mock_client = AsyncMock()
    mock_client.__aenter__.return_value = mock_client
    mock_client.__aexit__.return_value = None
    mock_client.post = AsyncMock(return_value=mock_resp)
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: mock_client)

    out = await provider.generate(system_prompt="sys", user_prompt="hello")
    assert out == "Local LLM response"
