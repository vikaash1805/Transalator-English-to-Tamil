"""Factory and orchestration service for pluggable translation providers."""

import logging
import httpx

from app.config import Settings
from app.services.translation.base import (
    ProviderNotConfiguredError,
    TranslationError,
    TranslationProvider,
    TranslationResult,
)
from app.services.translation.google_cloud import GoogleCloudProvider
from app.services.translation.google_gtx import GoogleGtxProvider
from app.services.translation.mymemory import MyMemoryProvider
from app.services.translation.openai_compat import OpenAICompatProvider

logger = logging.getLogger(__name__)


def build_provider_registry(settings: Settings) -> dict[str, TranslationProvider]:
    """Instantiate all supported translation providers from application settings."""
    return {
        "google_gtx": GoogleGtxProvider(),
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
    """Executes translations using a configured primary provider with optional fallbacks."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._registry = build_provider_registry(settings)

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

    async def translate(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
        client: httpx.AsyncClient,
    ) -> TranslationResult:
        """Translate text using the primary provider and fall back if enabled and needed."""
        providers = self._ordered_providers()
        last_error: TranslationError | None = None

        for idx, provider in enumerate(providers):
            try:
                return await provider.translate(text, source_lang, target_lang, client)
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
