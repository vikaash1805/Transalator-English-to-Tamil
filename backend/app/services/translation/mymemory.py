"""MyMemory Translation API provider (useful as configurable primary or fallback)."""

import html
import httpx

from app.services.translation.base import (
    ProviderRateLimitError,
    ProviderTimeoutError,
    TranslationError,
    TranslationProvider,
)


class MyMemoryProvider(TranslationProvider):
    """Translates text via the MyMemory REST API (500-char safe chunk limit)."""

    name = "mymemory"
    max_chunk_chars = 450
    endpoint = "https://api.mymemory.translated.net/get"

    def __init__(self, email: str = "", api_key: str = "") -> None:
        self._email = email.strip()
        self._api_key = api_key.strip()

    async def translate_chunk(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
        client: httpx.AsyncClient,
    ) -> tuple[str, str | None]:
        params: dict[str, str] = {
            "q": text,
            "langpair": f"{source_lang}|{target_lang}",
        }
        if self._email:
            params["de"] = self._email
        if self._api_key:
            params["key"] = self._api_key

        try:
            response = await client.get(
                self.endpoint,
                params=params,
                headers={"User-Agent": "Mozilla/5.0"},
            )
        except httpx.TimeoutException as exc:
            raise ProviderTimeoutError(
                "MyMemory translation request timed out.",
                provider=self.name,
            ) from exc
        except httpx.HTTPError as exc:
            raise TranslationError(
                f"Unable to connect to MyMemory API: {exc}",
                code="upstream_unreachable",
                status_code=502,
                provider=self.name,
            ) from exc

        if response.status_code == 429:
            raise ProviderRateLimitError(
                "MyMemory daily or rate limit reached.",
                provider=self.name,
            )
        if response.status_code >= 400:
            raise TranslationError(
                f"MyMemory returned HTTP {response.status_code}.",
                code="upstream_error",
                status_code=502,
                provider=self.name,
            )

        try:
            payload = response.json()
            status = int(payload.get("responseStatus", 200))
            detail = str(payload.get("responseDetails") or "")
            if status == 429 or payload.get("quotaFinished") or "LIMIT" in detail.upper() or "FREE TRANSLATIONS" in detail.upper():
                raise ProviderRateLimitError(
                    "MyMemory translation limit exceeded.",
                    provider=self.name,
                )
            if status != 200:
                raise TranslationError(
                    detail or "MyMemory translation error.",
                    code="upstream_error",
                    provider=self.name,
                )
            translated = html.unescape(payload["responseData"]["translatedText"])
        except TranslationError:
            raise
        except (ValueError, KeyError, TypeError) as exc:
            raise TranslationError(
                "Unexpected response from MyMemory API.",
                code="invalid_upstream_response",
                status_code=502,
                provider=self.name,
            ) from exc

        if not translated:
            raise TranslationError(
                "MyMemory returned an empty translation.",
                code="empty_translation",
                status_code=502,
                provider=self.name,
            )

        return translated, source_lang
