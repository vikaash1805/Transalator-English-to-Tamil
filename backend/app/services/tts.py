"""Server-side Text-to-Speech synthesis service for Tamil and English audio fallback."""

import asyncio
import httpx

from app.services.translation.chunker import chunk_text

MAX_TTS_CHARS = 20000
MAX_TTS_CHUNK_CHARS = 180
TTS_ENDPOINT = "https://translate.google.com/translate_tts"


class TtsError(Exception):
    """Raised when text-to-speech synthesis fails."""

    def __init__(
        self,
        message: str,
        *,
        code: str = "tts_failed",
        status_code: int = 502,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


async def _fetch_chunk_audio(
    chunk: str,
    lang: str,
    client: httpx.AsyncClient,
    semaphore: asyncio.Semaphore,
) -> bytes:
    async with semaphore:
        try:
            response = await client.get(
                TTS_ENDPOINT,
                params={
                    "ie": "UTF-8",
                    "client": "tw-ob",
                    "tl": lang,
                    "q": chunk,
                },
                headers={"User-Agent": "Mozilla/5.0"},
            )
        except httpx.TimeoutException as exc:
            raise TtsError(
                "Speech synthesis timed out. Please try again.",
                code="tts_timeout",
                status_code=504,
            ) from exc
        except httpx.HTTPError as exc:
            raise TtsError(
                f"Unable to reach speech service: {exc}",
                code="tts_unreachable",
                status_code=502,
            ) from exc

        if response.status_code == 429:
            raise TtsError(
                "Speech service is temporarily busy. Please try again shortly.",
                code="tts_rate_limited",
                status_code=429,
            )
        if response.status_code >= 400 or not response.content:
            raise TtsError(
                f"Speech service returned HTTP {response.status_code}.",
                code="tts_upstream_error",
                status_code=502,
            )
        return response.content


async def synthesize_speech(
    text: str,
    lang: str,
    client: httpx.AsyncClient,
) -> bytes:
    """Synthesize MP3 speech audio for English or Tamil text."""
    cleaned = " ".join(text.split())
    if not cleaned:
        raise TtsError("No text provided for speech playback.", code="empty_text", status_code=422)

    bounded = cleaned[:MAX_TTS_CHARS]
    segments = chunk_text(bounded, max_chunk_chars=MAX_TTS_CHUNK_CHARS)
    chunks = [seg.text.strip() for seg in segments if seg.translatable and seg.text.strip()]

    if not chunks:
        raise TtsError("No speakable text found.", code="empty_text", status_code=422)

    semaphore = asyncio.Semaphore(4)
    audio_parts = await asyncio.gather(
        *(_fetch_chunk_audio(chunk, lang, client, semaphore) for chunk in chunks)
    )
    return b"".join(audio_parts)
