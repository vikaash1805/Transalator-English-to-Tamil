"""Base abstractions and error hierarchy for translation providers."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
import httpx

from app.services.translation.chunker import chunk_text


class TranslationError(Exception):
    """Base error raised when a translation provider fails."""

    def __init__(
        self,
        message: str,
        *,
        code: str = "translation_failed",
        status_code: int = 502,
        provider: str = "",
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.provider = provider


class ProviderNotConfiguredError(TranslationError):
    """Raised when a selected provider requires credentials that are missing."""

    def __init__(self, message: str, *, provider: str = "") -> None:
        super().__init__(
            message,
            code="provider_not_configured",
            status_code=503,
            provider=provider,
        )


class ProviderRateLimitError(TranslationError):
    """Raised when an upstream translation API rate-limits requests."""

    def __init__(self, message: str, *, provider: str = "") -> None:
        super().__init__(
            message,
            code="rate_limited",
            status_code=429,
            provider=provider,
        )


class ProviderTimeoutError(TranslationError):
    """Raised when an upstream translation API times out."""

    def __init__(self, message: str, *, provider: str = "") -> None:
        super().__init__(
            message,
            code="provider_timeout",
            status_code=504,
            provider=provider,
        )


@dataclass(frozen=True)
class TranslationResult:
    """Normalized translation output from any provider."""

    translated_text: str
    provider: str
    detected_source_lang: str | None = None
    chunk_count: int = 1
    cached: bool = False


class TranslationProvider(ABC):
    """Abstract interface implemented by every translation backend provider."""

    name: str = "base"
    max_chunk_chars: int = 3000

    def is_configured(self) -> bool:
        """Return True if this provider has all required configuration."""
        return True

    @abstractmethod
    async def translate_chunk(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
        client: httpx.AsyncClient,
    ) -> tuple[str, str | None]:
        """Translate a single bounded chunk and return (translated_text, detected_lang)."""

    async def translate(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
        client: httpx.AsyncClient,
    ) -> TranslationResult:
        """Translate arbitrarily long text by preserving paragraphs and chunking safely."""
        if not self.is_configured():
            raise ProviderNotConfiguredError(
                f"Translation provider '{self.name}' is not configured.",
                provider=self.name,
            )

        segments = chunk_text(text, self.max_chunk_chars)
        output_parts: list[str] = []
        detected_lang: str | None = None
        translated_chunks = 0

        for segment in segments:
            if not segment.translatable:
                output_parts.append(segment.text)
                continue

            translated_piece, detected = await self.translate_chunk(
                segment.text,
                source_lang,
                target_lang,
                client,
            )
            output_parts.append(translated_piece)
            translated_chunks += 1
            if detected_lang is None and detected:
                detected_lang = detected

        return TranslationResult(
            translated_text="".join(output_parts),
            provider=self.name,
            detected_source_lang=detected_lang,
            chunk_count=max(translated_chunks, 1),
        )
