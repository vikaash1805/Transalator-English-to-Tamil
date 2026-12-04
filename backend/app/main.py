"""FastAPI application entrypoint for English to Tamil Translator."""

from contextlib import asynccontextmanager
from pathlib import Path
import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import BACKEND_DIR, Settings, get_settings
from app.routes.translate import router as translate_router
from app.services.translation.base import TranslationError
from app.services.translation.factory import TranslationService
from app.services.tts import TtsError
from app.services.usage import UsageTracker


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    """Build and configure the FastAPI application instance."""
    settings = custom_settings or get_settings()

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        timeout = httpx.Timeout(settings.request_timeout_seconds)
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            application.state.http_client = client
            application.state.translation_service = TranslationService(settings)
            application.state.usage_tracker = UsageTracker(
                daily_request_limit=settings.daily_request_limit,
                daily_char_limit=settings.daily_char_limit,
            )
            yield

    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="Modular backend translation API for English to Tamil Translator.",
        lifespan=lifespan,
    )
    app.state.settings = settings
    if custom_settings is not None:
        app.dependency_overrides[get_settings] = lambda: settings

    allow_wildcard = "*" in settings.cors_origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=not allow_wildcard,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.exception_handler(TranslationError)
    async def handle_translation_error(_request: Request, exc: TranslationError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error_code": exc.code, "detail": exc.message},
        )

    @app.exception_handler(TtsError)
    async def handle_tts_error(_request: Request, exc: TtsError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error_code": exc.code, "detail": exc.message},
        )

    app.include_router(translate_router)

    # Optionally serve the compiled React PWA bundle in single-origin deployments
    if settings.serve_frontend:
        dist_path = (BACKEND_DIR / settings.frontend_dist_dir).resolve()
        if dist_path.is_dir() and (dist_path / "index.html").is_file():
            assets_dir = dist_path / "assets"
            if assets_dir.is_dir():
                app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

            @app.get("/{full_path:path}", include_in_schema=False)
            async def serve_spa(full_path: str) -> FileResponse:
                if full_path.startswith("api/"):
                    return JSONResponse(
                        status_code=404,
                        content={"error_code": "not_found", "detail": "API endpoint not found."},
                    )
                candidate = (dist_path / full_path).resolve()
                if full_path and candidate.is_file() and candidate.is_relative_to(dist_path):
                    if full_path == "sw.js":
                        return FileResponse(
                            str(candidate),
                            media_type="application/javascript",
                            headers={"Cache-Control": "no-cache, no-store, must-revalidate"},
                        )
                    if full_path == "manifest.json":
                        return FileResponse(
                            str(candidate),
                            media_type="application/manifest+json",
                        )
                    return FileResponse(str(candidate))
                return FileResponse(str(dist_path / "index.html"))

    return app


app = create_app()
