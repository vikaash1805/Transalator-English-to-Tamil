"""Secondary Google Chrome Extension translation endpoint provider."""

import httpx

from app.services.translation.base import (
    ProviderRateLimitError,
    ProviderTimeoutError,
    TranslationError,
    TranslationProvider,
)


class GoogleClients5Provider(TranslationProvider):
    """Translates text via Google's Chrome extension endpoint as a resilient fallback."""

    name = "google_clients5"
    max_chunk_chars = 3500
    endpoint = "https://clients5.google.com/translate_a/t"

    async def translate_chunk(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
        client: httpx.AsyncClient,
    ) -> tuple[str, str | None]:
        try:
            response = await client.post(
                self.endpoint,
                params={
                    "client": "dict-chrome-ex",
                    "sl": source_lang,
                    "tl": target_lang,
                },
                data={"q": text},
                headers={"User-Agent": "Mozilla/5.0"},
            )
        except httpx.TimeoutException as exc:
            raise ProviderTimeoutError(
                "Translation request timed out. Please try again.",
                provider=self.name,
            ) from exc
        except httpx.HTTPError as exc:
            raise TranslationError(
                f"Unable to reach translation service: {exc}",
                code="upstream_unreachable",
                status_code=502,
                provider=self.name,
            ) from exc

        if response.status_code == 429:
            raise ProviderRateLimitError(
                "Translation service is temporarily busy. Please try again shortly.",
                provider=self.name,
            )
        if response.status_code >= 400:
            raise TranslationError(
                f"Translation service returned HTTP {response.status_code}.",
                code="upstream_error",
                status_code=502,
                provider=self.name,
            )

        try:
            payload = response.json()
            if not isinstance(payload, list) or not payload:
                raise ValueError("Unexpected response structure")
            first = payload[0]
            if isinstance(first, str):
                translated = "".join(item for item in payload if isinstance(item, str))
                detected = source_lang
            elif isinstance(first, list) and first and isinstance(first[0], str):
                translated = first[0]
                detected = first[1] if len(first) > 1 and isinstance(first[1], str) else None
            else:
                raise ValueError("Unsupported response item shape")
        except (ValueError, IndexError, TypeError) as exc:
            raise TranslationError(
                "Received an invalid response from the translation service.",
                code="invalid_upstream_response",
                status_code=502,
                provider=self.name,
            ) from exc

        if not translated:
            raise TranslationError(
                "Translation service returned an empty translation.",
                code="empty_translation",
                status_code=502,
                provider=self.name,
            )

        return translated, detected
