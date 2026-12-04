"""FastAPI endpoint tests covering validation, translation, and error handling."""

import httpx
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_health_and_languages_endpoints():
    app = create_app(Settings(translation_provider="google_gtx", translation_fallback_providers=""))
    with TestClient(app) as client:
        health = client.get("/api/v1/health")
        assert health.status_code == 200
        body = health.json()
        assert body["status"] == "ok"
        assert body["provider"] == "google_gtx"
        assert len(body["supported_languages"]) == 2

        langs = client.get("/api/v1/languages")
        assert langs.status_code == 200
        assert [lang["code"] for lang in langs.json()] == ["en", "ta"]


def test_translate_endpoint_success_and_swap():
    def handler(request: httpx.Request) -> httpx.Response:
        sl = request.url.params.get("sl")
        tl = request.url.params.get("tl")
        if sl == "en" and tl == "ta":
            return httpx.Response(200, json=[[["காலை வணக்கம்", "Good morning"]], None, "en"])
        return httpx.Response(200, json=[[["Good morning", "காலை வணக்கம்"]], None, "ta"])

    settings = Settings(translation_provider="google_gtx", translation_fallback_providers="")
    app = create_app(settings)
    with TestClient(app) as client:
        app.state.http_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))

        en_to_ta = client.post(
            "/api/v1/translate",
            json={"text": "Good morning", "source_lang": "en", "target_lang": "ta"},
        )
        assert en_to_ta.status_code == 200
        data = en_to_ta.json()
        assert data["translated_text"] == "காலை வணக்கம்"
        assert data["provider"] == "google_gtx"

        ta_to_en = client.post(
            "/api/v1/translate",
            json={"text": "காலை வணக்கம்", "source_lang": "ta", "target_lang": "en"},
        )
        assert ta_to_en.status_code == 200
        assert ta_to_en.json()["translated_text"] == "Good morning"


def test_translate_validation_errors():
    settings = Settings(
        translation_provider="google_gtx",
        translation_fallback_providers="",
        max_input_chars=100,
    )
    app = create_app(settings)
    with TestClient(app) as client:
        # Whitespace only
        blank = client.post("/api/v1/translate", json={"text": "   \n  "})
        assert blank.status_code == 422

        # Same source and target language
        same = client.post(
            "/api/v1/translate",
            json={"text": "Hello", "source_lang": "en", "target_lang": "en"},
        )
        assert same.status_code == 422

        # Exceeds max_input_chars
        too_long = client.post(
            "/api/v1/translate",
            json={"text": "A" * 105, "source_lang": "en", "target_lang": "ta"},
        )
        assert too_long.status_code == 422


def test_translate_upstream_failure_returns_structured_error():
    settings = Settings(translation_provider="google_gtx", translation_fallback_providers="")
    app = create_app(settings)
    with TestClient(app) as client:
        app.state.http_client = httpx.AsyncClient(
            transport=httpx.MockTransport(lambda _req: httpx.Response(503))
        )
        resp = client.post(
            "/api/v1/translate",
            json={"text": "Hello world", "source_lang": "en", "target_lang": "ta"},
        )
        assert resp.status_code == 502
        body = resp.json()
        assert body["error_code"] == "upstream_error"
        assert "HTTP 503" in body["detail"]


def test_spa_serving_and_pwa_assets():
    settings = Settings(
        translation_provider="google_gtx",
        translation_fallback_providers="",
        serve_frontend=True,
        frontend_dist_dir="../frontend/dist",
    )
    app = create_app(settings)
    with TestClient(app) as client:
        index_resp = client.get("/")
        assert index_resp.status_code == 200
        assert "English to Tamil Translator" in index_resp.text

        manifest_resp = client.get("/manifest.json")
        assert manifest_resp.status_code == 200
        assert manifest_resp.headers["content-type"].startswith("application/manifest+json")
        manifest = manifest_resp.json()
        assert manifest["display"] == "standalone"
        assert manifest["name"] == "English to Tamil Translator"
        assert len(manifest["icons"]) >= 3

        sw_resp = client.get("/sw.js")
        assert sw_resp.status_code == 200
        assert "no-cache" in sw_resp.headers.get("cache-control", "")

        icon_resp = client.get("/icons/icon-192.png")
        assert icon_resp.status_code == 200
        assert icon_resp.headers["content-type"].startswith("image/png")

        missing_api = client.get("/api/v1/does-not-exist")
        assert missing_api.status_code == 404


def test_tts_endpoint_returns_mpeg_audio_and_chunks_long_text():
    seen_chunks: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/translate_tts"
        assert request.url.params.get("tl") == "ta"
        q = request.url.params.get("q", "")
        seen_chunks.append(q)
        return httpx.Response(200, content=b"ID3-MP3-CHUNK-" + q[:8].encode("utf-8"))

    settings = Settings(translation_provider="google_gtx", translation_fallback_providers="")
    app = create_app(settings)
    with TestClient(app) as client:
        app.state.http_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))

        long_tamil = "வணக்கம் நண்பரே. " * 25  # ~425 chars -> multiple TTS chunks
        resp = client.post("/api/v1/tts", json={"text": long_tamil, "lang": "ta"})
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("audio/mpeg")
        assert len(seen_chunks) >= 2
        assert resp.content.startswith(b"ID3-MP3-CHUNK-")

        blank_resp = client.post("/api/v1/tts", json={"text": "   ", "lang": "ta"})
        assert blank_resp.status_code == 422


def test_tts_endpoint_upstream_failure_returns_structured_error():
    settings = Settings(translation_provider="google_gtx", translation_fallback_providers="")
    app = create_app(settings)
    with TestClient(app) as client:
        app.state.http_client = httpx.AsyncClient(
            transport=httpx.MockTransport(lambda _req: httpx.Response(503))
        )
        resp = client.post("/api/v1/tts", json={"text": "வணக்கம்", "lang": "ta"})
        assert resp.status_code == 502
        body = resp.json()
        assert body["error_code"] == "tts_upstream_error"


def test_usage_stats_increment_on_translate_and_tts():
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/translate_tts":
            return httpx.Response(200, content=b"MP3DATA")
        return httpx.Response(200, json=[[["வணக்கம்", "Hello"]], None, "en"])

    settings = Settings(
        translation_provider="google_gtx",
        translation_fallback_providers="",
        daily_request_limit=100,
        daily_char_limit=10000,
    )
    app = create_app(settings)
    with TestClient(app) as client:
        app.state.http_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))

        initial_health = client.get("/api/v1/health").json()
        assert initial_health["usage"]["daily_requests"] == 0
        assert initial_health["usage"]["usage_percent"] == 0.0

        tr = client.post(
            "/api/v1/translate",
            json={"text": "Hello", "source_lang": "en", "target_lang": "ta"},
        ).json()
        assert tr["usage"]["daily_requests"] == 1
        assert tr["usage"]["daily_chars"] == 5
        assert tr["usage"]["usage_percent"] == 1.0  # 1 / 100 * 100%

        tts_resp = client.post("/api/v1/tts", json={"text": "வணக்கம்", "lang": "ta"})
        assert tts_resp.status_code == 200

        after_health = client.get("/api/v1/health").json()
        assert after_health["usage"]["tts_requests"] == 1
        assert after_health["usage"]["tts_chars"] == len("வணக்கம்")
