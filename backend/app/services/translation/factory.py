"""Factory and orchestration service for pluggable translation providers."""

import asyncio
from collections import OrderedDict
import logging
import time
import httpx

from app.config import Settings
from app.services.translation.base import (
    ProviderNotConfiguredError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    TranslationError,
    TranslationProvider,
    TranslationResult,
)
from app.services.translation.google_clients5 import GoogleClients5Provider
from app.services.translation.google_cloud import GoogleCloudProvider
from app.services.translation.google_gtx import GoogleGtxProvider
from app.services.translation.mymemory import MyMemoryProvider
from app.services.translation.openai_compat import OpenAICompatProvider

logger = logging.getLogger(__name__)

CACHE_MAX_ENTRIES = 500
CACHE_TTL_SECONDS = 3600.0


def build_provider_registry(settings: Settings) -> dict[str, TranslationProvider]:
    """Instantiate all supported translation providers from application settings."""
    return {
        "google_gtx": GoogleGtxProvider(),
        "google_clients5": GoogleClients5Provider(),
        "google_cloud": GoogleCloudProvider(api_key=settings.google_translate_api_key),
        "mymemory": MyMemoryProvider(
            email=settings.mymemory_email,
            api_key=settings.mymemory_api_key,
        ),
        "openai_compat": OpenAICompatProvider(
            api_key=settings.translation_api_key,
            api_base=settings.translation_api_base,
            model=settings.translation_model,
        ),
    }


class TranslationService:
    """Executes translations using a configured primary provider, cache, and fallbacks."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._registry = build_provider_registry(settings)
        self._cache: OrderedDict[tuple[str, str, str], tuple[float, TranslationResult]] = (
            OrderedDict()
        )

        primary_name = settings.translation_provider.strip().lower()
        if primary_name not in self._registry:
            supported = ", ".join(sorted(self._registry))
            raise ValueError(
                f"Unknown TRANSLATION_PROVIDER '{primary_name}'. Supported: {supported}"
            )

        self.primary_name = primary_name
        self.fallback_names = [
            name
            for name in settings.fallback_provider_names
            if name in self._registry and name != primary_name
        ]

    def _ordered_providers(self) -> list[TranslationProvider]:
        chain = [self._registry[self.primary_name]]
        for name in self.fallback_names:
            provider = self._registry[name]
            if provider.is_configured():
                chain.append(provider)
        return chain

    def _get_cached(
        self, text: str, source_lang: str, target_lang: str
    ) -> TranslationResult | None:
        key = (source_lang, target_lang, text)
        entry = self._cache.get(key)
        if entry is None:
            return None
        expires_at, result = entry
        if time.monotonic() > expires_at:
            self._cache.pop(key, None)
            return None
        self._cache.move_to_end(key)
        return result

    def _set_cached(
        self, text: str, source_lang: str, target_lang: str, result: TranslationResult
    ) -> None:
        key = (source_lang, target_lang, text)
        self._cache[key] = (time.monotonic() + CACHE_TTL_SECONDS, result)
        self._cache.move_to_end(key)
        while len(self._cache) > CACHE_MAX_ENTRIES:
            self._cache.popitem(last=False)

    async def _translate_with_retry(
        self,
        provider: TranslationProvider,
        text: str,
        source_lang: str,
        target_lang: str,
        client: httpx.AsyncClient,
    ) -> TranslationResult:
        try:
            return await provider.translate(text, source_lang, target_lang, client)
        except (ProviderRateLimitError, ProviderTimeoutError):
            await asyncio.sleep(0.4)
            return await provider.translate(text, source_lang, target_lang, client)

    async def translate(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
        client: httpx.AsyncClient,
    ) -> TranslationResult:
        """Translate text using cache, primary provider, and configured fallbacks."""
        cached = self._get_cached(text, source_lang, target_lang)
        if cached is not None:
            return TranslationResult(
                translated_text=cached.translated_text,
                provider=cached.provider,
                detected_source_lang=cached.detected_source_lang,
                chunk_count=cached.chunk_count,
                cached=True,
            )

        providers = self._ordered_providers()
        last_error: TranslationError | None = None

        for idx, provider in enumerate(providers):
            try:
                result = await self._translate_with_retry(
                    provider, text, source_lang, target_lang, client
                )
                self._set_cached(text, source_lang, target_lang, result)
                return result
            except ProviderNotConfiguredError as exc:
                last_error = exc
                logger.warning("Provider '%s' is not configured: %s", provider.name, exc.message)
                if idx == 0 and not self.fallback_names:
                    raise
            except TranslationError as exc:
                last_error = exc
                logger.warning(
                    "Provider '%s' failed (%s): %s", provider.name, exc.code, exc.message
                )

        if last_error is not None:
            raise last_error

        raise TranslationError("No translation provider is available.")
