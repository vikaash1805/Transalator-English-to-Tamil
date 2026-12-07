"""Google Neural MT web endpoint provider (zero-config default)."""

import httpx

from app.services.translation.base import (
    ProviderRateLimitError,
    ProviderTimeoutError,
    TranslationError,
    TranslationProvider,
)


class GoogleGtxProvider(TranslationProvider):
    """Translates text via Google's public Neural MT endpoint using POST form data."""

    name = "google_gtx"
    max_chunk_chars = 3500
    endpoint = "https://translate.googleapis.com/translate_a/single"

    async def translate_chunk(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
        client: httpx.AsyncClient,
    ) -> tuple[str, str | None]:
        response: httpx.Response | None = None
        for client_tag in ("gtx", "at"):
            try:
                response = await client.post(
                    self.endpoint,
                    params={
                        "client": client_tag,
                        "sl": source_lang,
                        "tl": target_lang,
                        "dt": "t",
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

            if response.status_code not in (403, 429):
                break

        assert response is not None
        if response.status_code in (403, 429):
            raise ProviderRateLimitError(
                "Translation service is busy. Please wait a moment and try again.",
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
            sentences = payload[0]
            if not isinstance(sentences, list):
                raise ValueError("Unexpected response structure")
            translated = "".join(
                segment[0]
                for segment in sentences
                if isinstance(segment, list) and segment and isinstance(segment[0], str)
            )
            detected = payload[2] if len(payload) > 2 and isinstance(payload[2], str) else None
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
