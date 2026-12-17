import asyncio
import logging
from typing import Any, Dict, List, Optional

import httpx

from app.config.settings import settings
from app.providers.base import LLMProvider, LLMProviderError, LLMTimeoutError

logger = logging.getLogger(__name__)


class OllamaProvider(LLMProvider):
    """Local Ollama chat provider (configuration-switched; no models pulled unless configured)."""

    provider_name = "ollama"

    def __init__(
        self,
        base_url: Optional[str] = None,
        model: Optional[str] = None,
        timeout_seconds: float = 45.0,
        max_concurrency: Optional[int] = None,
    ):
        self.base_url = (base_url or settings.OLLAMA_BASE_URL).rstrip("/")
        self.model = (model or settings.OLLAMA_MODEL).strip()
        self.timeout_seconds = timeout_seconds
        self._semaphore = asyncio.Semaphore(max(1, max_concurrency or settings.LLM_MAX_CONCURRENCY))

    def is_configured(self) -> bool:
        return bool(self.base_url and self.model)

    async def generate(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        history: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.35,
        max_tokens: Optional[int] = None,
    ) -> str:
        if not self.is_configured():
            raise LLMProviderError("Ollama provider is not configured.")

        messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]
        for turn in history or []:
            role_raw = (turn.get("role") or "user").lower()
            content = (turn.get("content") or "").strip()
            if content:
                messages.append({
                    "role": "assistant" if role_raw in ("assistant", "model") else "user",
                    "content": content,
                })
        messages.append({"role": "user", "content": user_prompt})

        payload: Dict[str, Any] = {
            "model": self.model,
            "messages": messages,
            "stream": False,
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens or settings.GEMINI_MAX_OUTPUT_TOKENS,
            },
        }

        try:
            async with self._semaphore:
                async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                    resp = await client.post(f"{self.base_url}/api/chat", json=payload)
                    resp.raise_for_status()
                    data = resp.json()
                    text = (data.get("message", {}).get("content") or "").strip()
                    if not text:
                        raise LLMProviderError("Ollama returned an empty response.")
                    return text
        except httpx.TimeoutException as exc:
            raise LLMTimeoutError(f"Ollama request timed out after {self.timeout_seconds}s.") from exc
        except httpx.HTTPError as exc:
            logger.warning("Ollama HTTP error: %s", type(exc).__name__)
            raise LLMProviderError("Ollama service is unavailable or returned an error.") from exc

    async def health_check(self) -> Dict[str, Any]:
        reachable = False
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
                reachable = resp.status_code == 200
        except Exception:
            reachable = False
        return {
            "provider": self.provider_name,
            "model": self.model,
            "configured": self.is_configured(),
            "reachable": reachable,
        }
