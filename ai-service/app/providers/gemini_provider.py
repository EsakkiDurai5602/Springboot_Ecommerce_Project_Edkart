import asyncio
import logging
from typing import Any, Dict, List, Optional

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.config.settings import settings
from app.providers.base import (
    LLMAuthError,
    LLMProvider,
    LLMProviderError,
    LLMRateLimitError,
    LLMTimeoutError,
)

logger = logging.getLogger(__name__)


class GeminiProvider(LLMProvider):
    provider_name = "gemini"

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        timeout_seconds: Optional[float] = None,
        max_retries: Optional[int] = None,
        max_output_tokens: Optional[int] = None,
        max_concurrency: Optional[int] = None,
    ):
        self._api_key = (api_key if api_key is not None else settings.GEMINI_API_KEY).strip()
        self.model = (model if model is not None else settings.GEMINI_MODEL).strip() or "gemini-2.5-flash"
        self.timeout_seconds = timeout_seconds if timeout_seconds is not None else settings.GEMINI_TIMEOUT_SECONDS
        self.max_retries = max(0, max_retries if max_retries is not None else settings.GEMINI_MAX_RETRIES)
        self.max_output_tokens = (
            max_output_tokens if max_output_tokens is not None else settings.GEMINI_MAX_OUTPUT_TOKENS
        )
        self._semaphore = asyncio.Semaphore(max(1, max_concurrency or settings.LLM_MAX_CONCURRENCY))
        self._client: Optional[genai.Client] = genai.Client(api_key=self._api_key) if self._api_key else None

    def is_configured(self) -> bool:
        return bool(self._api_key and self._client is not None)

    def _build_contents(
        self,
        history: Optional[List[Dict[str, str]]],
        user_prompt: str,
    ) -> List[types.Content]:
        contents: List[types.Content] = []
        for turn in history or []:
            role_raw = (turn.get("role") or "user").lower()
            text = (turn.get("content") or "").strip()
            if not text:
                continue
            gemini_role = "model" if role_raw in ("assistant", "model") else "user"
            contents.append(types.Content(role=gemini_role, parts=[types.Part.from_text(text=text)]))
        contents.append(types.Content(role="user", parts=[types.Part.from_text(text=user_prompt)]))
        return contents

    @staticmethod
    def _classify_api_error(exc: Exception) -> LLMProviderError:
        code = getattr(exc, "code", None)
        status = str(getattr(exc, "status", "") or "").upper()
        msg = str(exc)
        upper_msg = msg.upper()

        if code in (401, 403) or "API_KEY_INVALID" in upper_msg or "PERMISSION_DENIED" in status:
            return LLMAuthError("Gemini API authentication failed. Please verify GEMINI_API_KEY.")
        if code == 429 or "RESOURCE_EXHAUSTED" in status or "RATE_LIMIT" in upper_msg or "QUOTA" in upper_msg:
            return LLMRateLimitError("Gemini API rate limit reached. Please try again shortly.")
        return LLMProviderError(f"Gemini request failed (status={code or status or 'unknown'}).")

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
            raise LLMAuthError("GEMINI_API_KEY is not configured.")

        contents = self._build_contents(history, user_prompt)
        config = types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=temperature,
            max_output_tokens=max_tokens or self.max_output_tokens,
        )

        last_err: Optional[Exception] = None
        for attempt in range(self.max_retries + 1):
            try:
                async with self._semaphore:
                    response = await asyncio.wait_for(
                        self._client.aio.models.generate_content(
                            model=self.model,
                            contents=contents,
                            config=config,
                        ),
                        timeout=self.timeout_seconds,
                    )
                text = (getattr(response, "text", None) or "").strip()
                if not text:
                    raise LLMProviderError("Gemini returned an empty response.")
                return text
            except asyncio.TimeoutError as exc:
                last_err = LLMTimeoutError(f"Gemini request timed out after {self.timeout_seconds}s.")
                logger.warning("Gemini timeout on attempt %d/%d", attempt + 1, self.max_retries + 1)
                if attempt >= self.max_retries:
                    raise last_err from exc
            except genai_errors.APIError as exc:
                classified = self._classify_api_error(exc)
                err_code = getattr(exc, "code", None)
                err_status = getattr(exc, "status", None)
                err_detail = str(exc).splitlines()[0][:200]
                if isinstance(classified, (LLMAuthError, LLMRateLimitError)):
                    logger.warning(
                        "Gemini non-retryable API error (%s, model=%s, code=%s, status=%s): %s",
                        type(classified).__name__,
                        self.model,
                        err_code,
                        err_status,
                        err_detail,
                    )
                    raise classified from exc
                last_err = classified
                logger.warning(
                    "Gemini transient API error on attempt %d/%d (model=%s, code=%s, status=%s): %s",
                    attempt + 1,
                    self.max_retries + 1,
                    self.model,
                    err_code,
                    err_status,
                    err_detail,
                )
                if attempt >= self.max_retries:
                    raise classified from exc
            except LLMProviderError:
                raise
            except Exception as exc:
                last_err = LLMProviderError("Unexpected Gemini client failure.")
                logger.warning("Gemini client exception (%s) on attempt %d/%d", type(exc).__name__, attempt + 1, self.max_retries + 1)
                if attempt >= self.max_retries:
                    raise last_err from exc

            await asyncio.sleep(0.5 * (2 ** attempt))

        raise last_err or LLMProviderError("Gemini generation failed.")

    async def health_check(self) -> Dict[str, Any]:
        return {
            "provider": self.provider_name,
            "model": self.model,
            "configured": self.is_configured(),
            "timeout_seconds": self.timeout_seconds,
        }
