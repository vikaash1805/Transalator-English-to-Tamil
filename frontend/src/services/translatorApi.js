const API_BASE = (import.meta.env?.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const BROWSER_FALLBACK_ENDPOINT =
  "https://translate.googleapis.com/translate_a/single";
const FALLBACK_CHUNK_CHARS = 3500;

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

function splitLongParagraph(paragraph, maxChars) {
  if (paragraph.length <= maxChars) return [paragraph];
  const sentences = paragraph.split(/(?<=[.!?।])\s+/);
  const chunks = [];
  let buf = "";

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (buf) {
        chunks.push(buf);
        buf = "";
      }
      for (let i = 0; i < sentence.length; i += maxChars) {
        chunks.push(sentence.slice(i, i + maxChars));
      }
      continue;
    }
    const candidate = buf ? `${buf} ${sentence}` : sentence;
    if (candidate.length <= maxChars) {
      buf = candidate;
    } else {
      chunks.push(buf);
      buf = sentence;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

function chunkTextForFallback(text, maxChars = FALLBACK_CHUNK_CHARS) {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (normalized.length <= maxChars) return [{ text: normalized, translate: true }];

  const parts = normalized.split(/(\n+)/);
  const segments = [];
  let buf = "";

  for (const part of parts) {
    if (!part) continue;
    if (!part.trim()) {
      if (buf && buf.length + part.length <= maxChars) {
        buf += part;
      } else {
        if (buf) {
          segments.push({ text: buf, translate: true });
          buf = "";
        }
        segments.push({ text: part, translate: false });
      }
      continue;
    }

    if (part.length > maxChars) {
      if (buf) {
        segments.push({ text: buf, translate: true });
        buf = "";
      }
      const pieces = splitLongParagraph(part, maxChars);
      pieces.forEach((piece, idx) => {
        if (idx > 0) segments.push({ text: " ", translate: false });
        segments.push({ text: piece, translate: Boolean(piece.trim()) });
      });
      continue;
    }

    const candidate = buf ? `${buf}${part}` : part;
    if (candidate.length <= maxChars) {
      buf = candidate;
    } else {
      if (buf) segments.push({ text: buf, translate: true });
      buf = part;
    }
  }
  if (buf) segments.push({ text: buf, translate: true });
  return segments;
}

async function translateChunkDirect(chunk, sourceLang, targetLang, signal) {
  for (const clientTag of ["gtx", "at"]) {
    const url =
      `${BROWSER_FALLBACK_ENDPOINT}?client=${clientTag}` +
      `&sl=${encodeURIComponent(sourceLang)}` +
      `&tl=${encodeURIComponent(targetLang)}&dt=t`;
    const response = await fetch(url, {
      method: "POST",
      body: new URLSearchParams({ q: chunk }),
      signal,
    });
    if (response.status === 403 || response.status === 429) {
      continue;
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const payload = await response.json();
    const sentences = Array.isArray(payload?.[0]) ? payload[0] : null;
    if (!sentences) throw new Error("Unexpected fallback response");
    const translated = sentences
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
      .join("");
    if (!translated) throw new Error("Empty fallback translation");
    const detected = typeof payload[2] === "string" ? payload[2] : sourceLang;
    return { translated, detected };
  }
  throw new Error("Direct translation service busy");
}

export async function translateViaBrowserFallback({
  text,
  sourceLang = "en",
  targetLang = "ta",
  signal,
}) {
  const started = Date.now();
  const segments = chunkTextForFallback(text, FALLBACK_CHUNK_CHARS);
  const out = [];
  let detectedLang = sourceLang;
  let chunkCount = 0;

  for (const segment of segments) {
    if (!segment.translate || !segment.text.trim()) {
      out.push(segment.text);
      continue;
    }
    const res = await translateChunkDirect(
      segment.text,
      sourceLang,
      targetLang,
      signal
    );
    out.push(res.translated);
    chunkCount += 1;
    if (res.detected) detectedLang = res.detected;
  }

  return {
    translated_text: out.join(""),
    source_lang: sourceLang,
    target_lang: targetLang,
    provider: "browser_fallback",
    detected_source_lang: detectedLang,
    character_count: text.length,
    chunk_count: Math.max(1, chunkCount),
    elapsed_ms: Math.max(1, Date.now() - started),
  };
}

function shouldAttemptBrowserFallback(err, textLength) {
  if (!err || err.code === "offline" || err.code === "cancelled") return false;
  if (err.status === 429 || err.status >= 500) return true;
  if (err.code === "network_error" || err.code === "timeout") return true;
  if (
    err.status === 422 &&
    textLength <= 50000 &&
    /exceeds the maximum length/i.test(err.message || "")
  ) {
    return true;
  }
  return false;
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
    let apiError;
    if (err instanceof TranslationApiError) {
      apiError = err;
    } else if (err?.name === "AbortError" || controller.signal.aborted) {
      const reason = controller.signal.reason;
      if (reason === "cancelled") {
        throw new TranslationApiError("Translation cancelled.", { code: "cancelled" });
      }
      apiError = new TranslationApiError(
        "Translation timed out. Please check your connection and try again.",
        { code: "timeout" }
      );
    } else {
      apiError = new TranslationApiError(
        "Could not reach the translation server. Please ensure the backend service is running.",
        { code: "network_error" }
      );
    }

    if (shouldAttemptBrowserFallback(apiError, text.length)) {
      try {
        return await translateViaBrowserFallback({
          text,
          sourceLang,
          targetLang,
          signal: controller.signal,
        });
      } catch {
        // Fall through to report the original API error cleanly
      }
    }

    throw apiError;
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
