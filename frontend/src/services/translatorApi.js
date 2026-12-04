const API_BASE = (import.meta.env?.VITE_API_BASE_URL || "").replace(/\/+$/, "");

function parseApiError(payload, fallbackMessage) {
  if (!payload) return fallbackMessage;
  if (typeof payload.detail === "string" && payload.detail.trim()) {
    return payload.detail;
  }
  if (Array.isArray(payload.detail) && payload.detail.length > 0) {
    const first = payload.detail[0];
    if (first && typeof first.msg === "string") {
      return first.msg.replace(/^Value error,\s*/i, "");
    }
  }
  if (typeof payload.message === "string" && payload.message.trim()) {
    return payload.message;
  }
  return fallbackMessage;
}

export class TranslationApiError extends Error {
  constructor(message, { status = 0, code = "api_error" } = {}) {
    super(message);
    this.name = "TranslationApiError";
    this.status = status;
    this.code = code;
  }
}

export async function translateText({
  text,
  sourceLang = "en",
  targetLang = "ta",
  signal,
}) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new TranslationApiError(
      "You appear to be offline. Please reconnect to translate new text.",
      { code: "offline" }
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort("timeout"), 45000);

  const onExternalAbort = () => controller.abort("cancelled");
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      throw new TranslationApiError("Translation cancelled.", { code: "cancelled" });
    }
    signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(`${API_BASE}/api/v1/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        source_lang: sourceLang,
        target_lang: targetLang,
      }),
      signal: controller.signal,
    });

    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : null;

    if (!response.ok) {
      const detail = parseApiError(
        payload,
        `Translation failed with status ${response.status}.`
      );
      throw new TranslationApiError(detail, {
        status: response.status,
        code: payload?.error_code || "http_error",
      });
    }

    if (!payload || typeof payload.translated_text !== "string") {
      throw new TranslationApiError("Invalid response received from translation server.", {
        status: response.status,
        code: "invalid_response",
      });
    }

    return payload;
  } catch (err) {
    if (err instanceof TranslationApiError) {
      throw err;
    }
    if (err?.name === "AbortError" || controller.signal.aborted) {
      const reason = controller.signal.reason;
      if (reason === "cancelled") {
        throw new TranslationApiError("Translation cancelled.", { code: "cancelled" });
      }
      throw new TranslationApiError(
        "Translation timed out. Please check your connection and try again.",
        { code: "timeout" }
      );
    }
    throw new TranslationApiError(
      "Could not reach the translation server. Please ensure the backend service is running.",
      { code: "network_error" }
    );
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function fetchHealthStatus() {
  try {
    const response = await fetch(`${API_BASE}/api/v1/health`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function synthesizeSpeechAudio({ text, lang = "ta", signal }) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new TranslationApiError(
      "You appear to be offline. Tamil cloud speech requires an internet connection.",
      { code: "offline" }
    );
  }

  const response = await fetch(`${API_BASE}/api/v1/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: text.slice(0, 20000),
      lang,
    }),
    signal,
  });

  if (!response.ok) {
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : null;
    const detail = parseApiError(
      payload,
      `Speech synthesis failed with status ${response.status}.`
    );
    throw new TranslationApiError(detail, {
      status: response.status,
      code: payload?.error_code || "tts_error",
    });
  }

  return await response.blob();
}
