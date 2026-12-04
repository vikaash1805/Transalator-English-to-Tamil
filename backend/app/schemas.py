"""Pydantic request and response schemas for the translation API."""

from typing import Literal
from pydantic import BaseModel, Field, model_validator

SupportedLanguage = Literal["en", "ta"]

LANGUAGE_CATALOG = [
    {"code": "en", "name": "English", "native_name": "English"},
    {"code": "ta", "name": "Tamil", "native_name": "தமிழ்"},
]


class TranslateRequest(BaseModel):
    """Payload for translating text between English and Tamil."""

    text: str = Field(..., min_length=1, description="Source text to translate.")
    source_lang: SupportedLanguage = Field(
        default="en", description="Source language ISO code ('en' or 'ta')."
    )
    target_lang: SupportedLanguage = Field(
        default="ta", description="Target language ISO code ('ta' or 'en')."
    )

    @model_validator(mode="after")
    def validate_request(self) -> "TranslateRequest":
        """Ensure text is non-blank and source/target languages differ."""
        if not self.text.strip():
            raise ValueError("Please enter some text to translate.")
        if self.source_lang == self.target_lang:
            raise ValueError("Source and target languages must be different.")
        return self


class UsageStats(BaseModel):
    """Daily API usage counters and percentage completed."""

    date: str
    daily_requests: int
    daily_request_limit: int
    daily_chars: int
    daily_char_limit: int
    tts_requests: int
    tts_chars: int
    cache_hits: int
    usage_percent: float


class TranslateResponse(BaseModel):
    """Successful translation response payload."""

    translated_text: str
    source_lang: SupportedLanguage
    target_lang: SupportedLanguage
    provider: str
    detected_source_lang: str | None = None
    character_count: int
    chunk_count: int = 1
    elapsed_ms: int
    usage: UsageStats | None = None


class ErrorResponse(BaseModel):
    """Structured error response returned when validation or translation fails."""

    error_code: str
    detail: str


class LanguageInfo(BaseModel):
    """Language descriptor item."""

    code: str
    name: str
    native_name: str


class HealthResponse(BaseModel):
    """Health and capability status response."""

    status: str
    provider: str
    fallback_providers: list[str]
    supported_languages: list[LanguageInfo]
    max_input_chars: int
    usage: UsageStats | None = None


class TtsRequest(BaseModel):
    """Payload for server-side Text-to-Speech synthesis."""

    text: str = Field(..., min_length=1, max_length=20000, description="Text to speak.")
    lang: SupportedLanguage = Field(
        default="ta", description="Language ISO code ('ta' or 'en')."
    )

    @model_validator(mode="after")
    def validate_text(self) -> "TtsRequest":
        if not self.text.strip():
            raise ValueError("Please provide text to speak.")
        return self
