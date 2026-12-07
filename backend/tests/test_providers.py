"""Unit tests for translation providers and fallback orchestration."""

import asyncio
import httpx
import pytest

from app.config import Settings
from app.services.translation.base import (
    ProviderNotConfiguredError,
    ProviderRateLimitError,
    TranslationError,
)
from app.services.translation.factory import TranslationService
from app.services.translation.google_clients5 import GoogleClients5Provider
from app.services.translation.google_cloud import GoogleCloudProvider
from app.services.translation.google_gtx import GoogleGtxProvider
from app.services.translation.mymemory import MyMemoryProvider
from app.services.translation.openai_compat import OpenAICompatProvider


def test_google_gtx_parses_multisentence_response():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/translate_a/single"
        return httpx.Response(
            200,
            json=[
                [
                    ["வணக்கம்! ", "Hello! "],
                    ["எப்படி இருக்கிறீர்கள்?", "How are you?"],
                ],
                None,
                "en",
            ],
        )

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            provider = GoogleGtxProvider()
            return await provider.translate("Hello! How are you?", "en", "ta", client)

    res = asyncio.run(run())
    assert res.translated_text == "வணக்கம்! எப்படி இருக்கிறீர்கள்?"
    assert res.provider == "google_gtx"
    assert res.detected_source_lang == "en"


def test_google_gtx_raises_rate_limit_on_429():
    async def run():
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(lambda _req: httpx.Response(429))
        ) as client:
            provider = GoogleGtxProvider()
            await provider.translate("Hello", "en", "ta", client)

    with pytest.raises(ProviderRateLimitError):
        asyncio.run(run())


def test_google_gtx_falls_back_to_client_at_on_429():
    seen_clients: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        client_tag = request.url.params.get("client", "")
        seen_clients.append(client_tag)
        if client_tag == "gtx":
            return httpx.Response(429)
        return httpx.Response(200, json=[[["வணக்கம்", "Hello"]], None, "en"])

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            provider = GoogleGtxProvider()
            return await provider.translate("Hello", "en", "ta", client)

    res = asyncio.run(run())
    assert seen_clients == ["gtx", "at"]
    assert res.translated_text == "வணக்கம்"


def test_mymemory_quota_finished_raises_rate_limit():
    async def run():
        transport = httpx.MockTransport(
            lambda _req: httpx.Response(
                200,
                json={
                    "responseStatus": 403,
                    "quotaFinished": True,
                    "responseDetails": "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.",
                    "responseData": {"translatedText": ""},
                },
            )
        )
        async with httpx.AsyncClient(transport=transport) as client:
            provider = MyMemoryProvider()
            await provider.translate("Hello", "en", "ta", client)

    with pytest.raises(ProviderRateLimitError):
        asyncio.run(run())


def test_google_cloud_requires_api_key():
    async def run():
        async with httpx.AsyncClient() as client:
            provider = GoogleCloudProvider(api_key="")
            await provider.translate("Hello", "en", "ta", client)

    with pytest.raises(ProviderNotConfiguredError):
        asyncio.run(run())


def test_openai_compat_provider_parses_response():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["Authorization"] == "Bearer test-secret"
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": "வணக்கம் உலகம்"}}]},
        )

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            provider = OpenAICompatProvider(
                api_key="test-secret",
                api_base="https://api.example.com/v1",
                model="gpt-4o-mini",
            )
            return await provider.translate("Hello world", "en", "ta", client)

    res = asyncio.run(run())
    assert res.translated_text == "வணக்கம் உலகம்"
    assert res.provider == "openai_compat"


def test_mymemory_unescapes_html_entities():
    async def run():
        transport = httpx.MockTransport(
            lambda _req: httpx.Response(
                200,
                json={
                    "responseStatus": 200,
                    "responseData": {"translatedText": "நலமா &amp; மகிழ்ச்சியா?"},
                },
            )
        )
        async with httpx.AsyncClient(transport=transport) as client:
            provider = MyMemoryProvider()
            return await provider.translate("Fine & happy?", "en", "ta", client)

    res = asyncio.run(run())
    assert res.translated_text == "நலமா & மகிழ்ச்சியா?"


def test_service_falls_back_when_primary_fails():
    def handler(request: httpx.Request) -> httpx.Response:
        if "translate.googleapis.com" in str(request.url):
            return httpx.Response(503)
        return httpx.Response(
            200,
            json={
                "responseStatus": 200,
                "responseData": {"translatedText": "வணக்கம்"},
            },
        )

    settings = Settings(
        translation_provider="google_gtx",
        translation_fallback_providers="mymemory",
    )
    service = TranslationService(settings)

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await service.translate("Hello", "en", "ta", client)

    res = asyncio.run(run())
    assert res.translated_text == "வணக்கம்"
    assert res.provider == "mymemory"


def test_service_raises_when_all_providers_fail():
    settings = Settings(
        translation_provider="google_gtx",
        translation_fallback_providers="",
    )
    service = TranslationService(settings)

    async def run():
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(lambda _req: httpx.Response(502))
        ) as client:
            await service.translate("Hello", "en", "ta", client)

    with pytest.raises(TranslationError):
        asyncio.run(run())


def test_google_clients5_provider_parses_response():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/translate_a/t"
        return httpx.Response(200, json=["வணக்கம் உலகம்"])

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            provider = GoogleClients5Provider()
            return await provider.translate("Hello world", "en", "ta", client)

    res = asyncio.run(run())
    assert res.translated_text == "வணக்கம் உலகம்"
    assert res.provider == "google_clients5"


def test_service_caches_repeated_translations_and_retries_429():
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            return httpx.Response(429)
        return httpx.Response(200, json=[[["வணக்கம்", "Hello"]], None, "en"])

    settings = Settings(
        translation_provider="google_gtx",
        translation_fallback_providers="",
    )
    service = TranslationService(settings)

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            first = await service.translate("Hello", "en", "ta", client)
            second = await service.translate("Hello", "en", "ta", client)
            return first, second

    first, second = asyncio.run(run())
    assert first.translated_text == "வணக்கம்"
    assert second.translated_text == "வணக்கம்"
    assert calls == 2  # 1st attempt 429, 2nd retry succeeded, 3rd served from cache!
