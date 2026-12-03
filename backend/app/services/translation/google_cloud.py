"""Official Google Cloud Translation API v2 provider."""

import html
import httpx

from app.services.translation.base import (
    ProviderRateLimitError,
    ProviderTimeoutError,
    TranslationError,
    TranslationProvider,
)


class GoogleCloudProvider(TranslationProvider):
    """Uses Google Cloud Translation v2 REST API with server-side API key."""

    name = "google_cloud"
    max_chunk_chars = 4000
    endpoint = "https://translation.googleapis.com/language/translate/v2"

    def __init__(self, api_key: str) -> None:
        self._api_key = api_key.strip()

    def is_configured(self) -> bool:
        return bool(self._api_key)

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
                params={"key": self._api_key},
                json={
                    "q": text,
                    "source": source_lang,
                    "target": target_lang,
                    "format": "text",
                },
            )
        except httpx.TimeoutException as exc:
            raise ProviderTimeoutError(
                "Google Cloud Translation request timed out.",
                provider=self.name,
            ) from exc
        except httpx.HTTPError as exc:
            raise TranslationError(
                f"Failed to connect to Google Cloud Translation: {exc}",
                code="upstream_unreachable",
                status_code=502,
                provider=self.name,
            ) from exc

        if response.status_code == 429:
            raise ProviderRateLimitError(
                "Google Cloud Translation quota exceeded.",
                provider=self.name,
            )
        if response.status_code >= 400:
            raise TranslationError(
                f"Google Cloud Translation error (HTTP {response.status_code}).",
                code="upstream_error",
                status_code=502,
                provider=self.name,
            )

        try:
            data = response.json()
            item = data["data"]["translations"][0]
            translated = html.unescape(item["translatedText"])
            detected = item.get("detectedSourceLanguage")
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise TranslationError(
                "Unexpected response format from Google Cloud Translation.",
                code="invalid_upstream_response",
                status_code=502,
                provider=self.name,
            ) from exc

        return translated, detected
