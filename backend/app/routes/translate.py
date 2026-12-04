"""REST API routes for translation, health status, and language metadata."""

from dataclasses import asdict
import time
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response

from app.config import Settings, get_settings
from app.schemas import (
    LANGUAGE_CATALOG,
    HealthResponse,
    LanguageInfo,
    TranslateRequest,
    TranslateResponse,
    TtsRequest,
    UsageStats,
)
from app.services.translation.factory import TranslationService
from app.services.tts import synthesize_speech
from app.services.usage import UsageTracker

router = APIRouter(prefix="/api/v1", tags=["translation"])


def get_translation_service(request: Request) -> TranslationService:
    """Retrieve the shared TranslationService from application state."""
    return request.app.state.translation_service


def get_http_client(request: Request) -> httpx.AsyncClient:
    """Retrieve the shared async HTTP client from application state."""
    return request.app.state.http_client


def get_usage_tracker(request: Request) -> UsageTracker:
    """Retrieve the shared UsageTracker from application state."""
    return request.app.state.usage_tracker


@router.get("/health", response_model=HealthResponse)
async def health_check(
    settings: Settings = Depends(get_settings),
    service: TranslationService = Depends(get_translation_service),
    usage_tracker: UsageTracker = Depends(get_usage_tracker),
) -> HealthResponse:
    """Return service health, active translation provider, and limits."""
    return HealthResponse(
        status="ok",
        provider=service.primary_name,
        fallback_providers=service.fallback_names,
        supported_languages=[LanguageInfo(**lang) for lang in LANGUAGE_CATALOG],
        max_input_chars=settings.max_input_chars,
        usage=UsageStats(**asdict(usage_tracker.snapshot())),
    )


@router.get("/languages", response_model=list[LanguageInfo])
async def list_languages() -> list[LanguageInfo]:
    """Return supported languages."""
    return [LanguageInfo(**lang) for lang in LANGUAGE_CATALOG]


@router.post("/translate", response_model=TranslateResponse)
async def translate_text(
    payload: TranslateRequest,
    settings: Settings = Depends(get_settings),
    service: TranslationService = Depends(get_translation_service),
    client: httpx.AsyncClient = Depends(get_http_client),
    usage_tracker: UsageTracker = Depends(get_usage_tracker),
) -> TranslateResponse:
    """Translate text between English and Tamil."""
    if len(payload.text) > settings.max_input_chars:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Input text exceeds the maximum length of "
                f"{settings.max_input_chars:,} characters."
            ),
        )

    started = time.perf_counter()
    result = await service.translate(
        text=payload.text,
        source_lang=payload.source_lang,
        target_lang=payload.target_lang,
        client=client,
    )
    elapsed_ms = max(1, int((time.perf_counter() - started) * 1000))
    usage_snapshot = usage_tracker.record_translation(
        len(payload.text), cache_hit=result.cached
    )

    return TranslateResponse(
        translated_text=result.translated_text,
        source_lang=payload.source_lang,
        target_lang=payload.target_lang,
        provider=result.provider,
        detected_source_lang=result.detected_source_lang,
        character_count=len(payload.text),
        chunk_count=result.chunk_count,
        elapsed_ms=elapsed_ms,
        usage=UsageStats(**asdict(usage_snapshot)),
    )


@router.post("/tts")
async def text_to_speech(
    payload: TtsRequest,
    client: httpx.AsyncClient = Depends(get_http_client),
    usage_tracker: UsageTracker = Depends(get_usage_tracker),
) -> Response:
    """Synthesize MP3 speech audio for Tamil or English text."""
    audio_bytes = await synthesize_speech(
        text=payload.text,
        lang=payload.lang,
        client=client,
    )
    usage_tracker.record_tts(len(payload.text))
    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={"Cache-Control": "no-store"},
    )
