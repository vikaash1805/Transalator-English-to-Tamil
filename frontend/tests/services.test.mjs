import assert from "node:assert/strict";
import test from "node:test";

// Minimal global mocks for browser APIs before importing services
function createLocalStorageMock() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
  };
}

globalThis.localStorage = createLocalStorageMock();

const storage = await import("../src/services/storage.js");
const speech = await import("../src/services/speech.js");
const api = await import("../src/services/translatorApi.js");

test("storage preferences persist and sanitize invalid values", () => {
  localStorage.clear();
  const initial = storage.loadPreferences();
  assert.equal(initial.theme, "light");
  assert.equal(initial.fontSize, "md");

  storage.savePreferences({
    theme: "dark",
    fontSize: "lg",
    speechRate: 1.25,
    autoCopy: true,
  });
  const loaded = storage.loadPreferences();
  assert.equal(loaded.theme, "dark");
  assert.equal(loaded.fontSize, "lg");
  assert.equal(loaded.speechRate, 1.25);
  assert.equal(loaded.autoCopy, true);

  // Corrupt values fall back safely
  localStorage.setItem(
    "en_ta_translator_prefs_v1",
    JSON.stringify({ theme: "neon", fontSize: "huge", speechRate: 99 })
  );
  const sanitized = storage.loadPreferences();
  assert.equal(sanitized.theme, "light");
  assert.equal(sanitized.fontSize, "md");
  assert.equal(sanitized.speechRate, 1.0);
});

test("storage history appends, deduplicates, removes, and clears", () => {
  localStorage.clear();
  let items = storage.loadHistory();
  assert.deepEqual(items, []);

  items = storage.appendHistoryItem(items, {
    id: "1",
    sourceText: "Hello",
    translatedText: "வணக்கம்",
    sourceLang: "en",
    targetLang: "ta",
    timestamp: 100,
  });
  items = storage.appendHistoryItem(items, {
    id: "2",
    sourceText: "Thank you",
    translatedText: "நன்றி",
    sourceLang: "en",
    targetLang: "ta",
    timestamp: 200,
  });
  assert.equal(items.length, 2);
  assert.equal(items[0].id, "2");

  // Deduplicating identical source + direction moves to top
  items = storage.appendHistoryItem(items, {
    id: "3",
    sourceText: "Hello",
    translatedText: "வணக்கம்",
    sourceLang: "en",
    targetLang: "ta",
    timestamp: 300,
  });
  assert.equal(items.length, 2);
  assert.equal(items[0].id, "3");

  items = storage.removeHistoryItem(items, "3");
  assert.equal(items.length, 1);

  items = storage.clearHistoryStorage();
  assert.deepEqual(items, []);
});

test("speech findBestVoice prioritizes ta-IN and en-IN/en-US", () => {
  const voices = [
    { name: "French", lang: "fr-FR" },
    { name: "English US", lang: "en-US" },
    { name: "Tamil Sri Lanka", lang: "ta-LK" },
    { name: "Tamil India", lang: "ta-IN" },
  ];
  assert.equal(speech.findBestVoice(voices, "ta")?.lang, "ta-IN");
  assert.equal(speech.findBestVoice(voices, "en")?.lang, "en-US");
  assert.equal(speech.findBestVoice([{ name: "English", lang: "en-US" }], "ta"), null);
});

test("translatorApi falls back to direct browser translation when backend hits rate limit", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/api/v1/translate")) {
      return new Response(
        JSON.stringify({
          error_code: "rate_limited",
          detail: "MyMemory daily or rate limit reached.",
        }),
        { status: 429, headers: { "content-type": "application/json" } }
      );
    }
    return new Response(
      JSON.stringify([[["வணக்கம்", "Hello"]], null, "en"]),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  };

  try {
    const res = await api.translateText({
      text: "Hello",
      sourceLang: "en",
      targetLang: "ta",
    });
    assert.equal(res.translated_text, "வணக்கம்");
    assert.equal(res.provider, "browser_fallback");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("translatorApi parses structured backend errors cleanly when fallback also fails", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ error_code: "rate_limited", detail: "Translation service is busy." }),
      { status: 429, headers: { "content-type": "application/json" } }
    );

  try {
    await assert.rejects(
      () => api.translateText({ text: "Hello", sourceLang: "en", targetLang: "ta" }),
      (err) => {
        assert.equal(err.name, "TranslationApiError");
        assert.equal(err.status, 429);
        assert.equal(err.code, "rate_limited");
        assert.match(err.message, /busy/i);
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("translatorApi returns translated payload on success", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    assert.equal(body.source_lang, "en");
    assert.equal(body.target_lang, "ta");
    return new Response(
      JSON.stringify({
        translated_text: "வணக்கம்",
        source_lang: "en",
        target_lang: "ta",
        provider: "google_gtx",
        character_count: 5,
        chunk_count: 1,
        elapsed_ms: 95,
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  };

  try {
    const res = await api.translateText({
      text: "Hello",
      sourceLang: "en",
      targetLang: "ta",
    });
    assert.equal(res.translated_text, "வணக்கம்");
    assert.equal(res.provider, "google_gtx");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("translatorApi synthesizeSpeechAudio posts truncated text and returns blob", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.match(url, /\/api\/v1\/tts$/);
    const body = JSON.parse(init.body);
    assert.equal(body.lang, "ta");
    assert.equal(body.text.length, 20000);
    return new Response(new Uint8Array([1, 2, 3, 4]), {
      status: 200,
      headers: { "content-type": "audio/mpeg" },
    });
  };

  try {
    const blob = await api.synthesizeSpeechAudio({
      text: "அ".repeat(25000),
      lang: "ta",
    });
    assert.equal(blob.size, 4);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("storage daily usage tracks translations and TTS per day", () => {
  localStorage.clear();
  const initial = storage.loadDailyUsage();
  assert.equal(initial.requests, 0);
  assert.equal(initial.chars, 0);

  const afterTranslate = storage.recordDailyUsage({ chars: 250 });
  assert.equal(afterTranslate.requests, 1);
  assert.equal(afterTranslate.chars, 250);

  const afterTts = storage.recordDailyUsage({ ttsChars: 120 });
  assert.equal(afterTts.requests, 1);
  assert.equal(afterTts.ttsRequests, 1);
  assert.equal(afterTts.ttsChars, 120);
});

test("speechRecognition supports English and Tamil voice sessions and error mapping", async () => {
  const recognitionMod = await import("../src/services/speechRecognition.js");
  assert.equal(recognitionMod.resolveRecognitionLocale("ta"), "ta-IN");
  assert.match(
    recognitionMod.mapSpeechRecognitionError("not-allowed"),
    /permission denied/i
  );

  let latestInstance = null;
  class MockSpeechRecognition {
    constructor() {
      this.lang = "";
      this.interimResults = false;
      this.continuous = false;
      this.maxAlternatives = 1;
      latestInstance = this;
    }
    start() {
      this.onstart?.();
      this.onresult?.({
        results: [
          {
            isFinal: true,
            0: { transcript: this.lang === "ta-IN" ? "வணக்கம் நண்பா" : "Hello friend" },
          },
        ],
      });
      this.onend?.();
    }
    stop() {
      this.onend?.();
    }
    abort() {
      this.onerror?.({ error: "aborted" });
      this.onend?.();
    }
  }

  const orig = globalThis.SpeechRecognition;
  globalThis.SpeechRecognition = MockSpeechRecognition;

  try {
    let enFinal = "";
    const enRes = recognitionMod.startListening({
      lang: "en",
      onFinal: (txt) => {
        enFinal = txt;
      },
    });
    assert.equal(enRes.ok, true);
    assert.equal(enFinal, "Hello friend");

    let taFinal = "";
    const taRes = recognitionMod.startListening({
      lang: "ta",
      onFinal: (txt) => {
        taFinal = txt;
      },
    });
    assert.equal(taRes.ok, true);
    assert.equal(latestInstance.lang, "ta-IN");
    assert.equal(taFinal, "வணக்கம் நண்பா");
  } finally {
    globalThis.SpeechRecognition = orig;
  }
});
