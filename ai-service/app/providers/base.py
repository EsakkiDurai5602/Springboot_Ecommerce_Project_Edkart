from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional


class LLMProviderError(Exception):
    """Base error raised by an LLM provider."""


class LLMAuthError(LLMProviderError):
    """Raised when the provider API key is missing, invalid, or unauthorized."""


class LLMRateLimitError(LLMProviderError):
    """Raised when the provider throttles requests (HTTP 429 / quota exceeded)."""


class LLMTimeoutError(LLMProviderError):
    """Raised when the provider call exceeds its configured timeout."""


class LLMProvider(ABC):
    provider_name: str = "base"

    @abstractmethod
    def is_configured(self) -> bool:
        """Returns True if required provider credentials/settings are present."""

    @abstractmethod
    async def generate(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        history: Optional[List[Dict[str, str]]] = None,
        temperature: float = 0.35,
        max_tokens: Optional[int] = None,
    ) -> str:
        """Generates a structured response string from the configured LLM."""

    @abstractmethod
    async def health_check(self) -> Dict[str, Any]:
        """Reports lightweight configuration/connectivity metadata without leaking secrets."""
