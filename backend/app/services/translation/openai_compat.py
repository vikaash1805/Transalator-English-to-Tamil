"""OpenAI-compatible LLM translation provider for high-context natural Tamil."""

import httpx

from app.services.translation.base import (
    ProviderRateLimitError,
    ProviderTimeoutError,
    TranslationError,
    TranslationProvider,
)

LANG_LABELS = {"en": "English", "ta": "Tamil"}


class OpenAICompatProvider(TranslationProvider):
    """Translates text via an OpenAI-compatible Chat Completions endpoint."""

    name = "openai_compat"
    max_chunk_chars = 4500

    def __init__(self, api_key: str, api_base: str, model: str) -> None:
        self._api_key = api_key.strip()
        self._api_base = api_base.rstrip("/")
        self._model = model.strip()

    def is_configured(self) -> bool:
        return bool(self._api_key and self._api_base and self._model)

    async def translate_chunk(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
        client: httpx.AsyncClient,
    ) -> tuple[str, str | None]:
        src_name = LANG_LABELS.get(source_lang, source_lang)
        tgt_name = LANG_LABELS.get(target_lang, target_lang)

        system_prompt = (
            f"You are an expert native {tgt_name} translator. "
            f"Translate the user's {src_name} text into natural, grammatically accurate {tgt_name}. "
            "Preserve the original meaning, tone, formatting, paragraph breaks, numbers, and punctuation. "
            "Output only the translated text with no explanations, quotes, or commentary."
        )

        try:
            response = await client.post(
                f"{self._api_base}/chat/completions",
                headers={
                    "Authorization": f"Bearer {self._api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": self._model,
                    "temperature": 0.2,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": text},
                    ],
                },
            )
        except httpx.TimeoutException as exc:
            raise ProviderTimeoutError(
                "LLM translation request timed out.",
                provider=self.name,
            ) from exc
        except httpx.HTTPError as exc:
            raise TranslationError(
                f"Failed to connect to translation API: {exc}",
                code="upstream_unreachable",
                status_code=502,
                provider=self.name,
            ) from exc

        if response.status_code == 429:
            raise ProviderRateLimitError(
                "LLM translation rate limit reached.",
                provider=self.name,
            )
        if response.status_code >= 400:
            raise TranslationError(
                f"LLM translation API error (HTTP {response.status_code}).",
                code="upstream_error",
                status_code=502,
                provider=self.name,
            )

        try:
            data = response.json()
            translated = data["choices"][0]["message"]["content"].strip()
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise TranslationError(
                "Invalid response from LLM translation API.",
                code="invalid_upstream_response",
                status_code=502,
                provider=self.name,
            ) from exc

        if not translated:
            raise TranslationError(
                "LLM translation API returned empty output.",
                code="empty_translation",
                status_code=502,
                provider=self.name,
            )

        return translated, source_lang
