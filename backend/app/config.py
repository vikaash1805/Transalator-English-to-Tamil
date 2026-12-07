"""Application configuration loaded securely from environment variables."""

from functools import lru_cache
from pathlib import Path
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Runtime settings sourced from environment variables or backend/.env."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "English to Tamil Translator API"
    app_env: str = "development"
    debug: bool = False
    host: str = "0.0.0.0"
    port: int = 8000

    # Translation engine settings
    translation_provider: str = "google_gtx"
    translation_fallback_providers: str = "google_clients5,mymemory"
    request_timeout_seconds: float = Field(default=30.0, ge=1.0, le=120.0)
    max_input_chars: int = Field(default=50000, ge=100, le=500000)
    daily_request_limit: int = Field(default=10000, ge=10, le=1000000)
    daily_char_limit: int = Field(default=5000000, ge=1000, le=100000000)

    # Provider credentials (server-side only; never exposed to the client)
    google_translate_api_key: str = ""
    mymemory_email: str = ""
    mymemory_api_key: str = ""
    translation_api_key: str = ""
    translation_api_base: str = "https://api.openai.com/v1"
    translation_model: str = "gpt-4o-mini"

    # CORS and optional single-container static frontend serving
    allowed_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:4173,http://localhost:3000"
    )
    serve_frontend: bool = False
    frontend_dist_dir: str = "../frontend/dist"

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        origins = [item.strip() for item in self.allowed_origins.split(",") if item.strip()]
        return origins or ["*"]

    @property
    def fallback_provider_names(self) -> list[str]:
        """Parse comma-separated fallback translation provider identifiers."""
        return [
            item.strip().lower()
            for item in self.translation_fallback_providers.split(",")
            if item.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
