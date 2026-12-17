from app.config.settings import settings
from app.providers.base import LLMProvider
from app.providers.gemini_provider import GeminiProvider
from app.providers.ollama_provider import OllamaProvider


def get_llm_provider() -> LLMProvider:
    provider_key = (settings.LLM_PROVIDER or "gemini").strip().lower()
    if provider_key == "ollama":
        return OllamaProvider()
    return GeminiProvider()
