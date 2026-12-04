import { synthesizeSpeechAudio } from "./translatorApi.js";

const PREFERRED_LOCALES = {
  en: ["en-IN", "en-US", "en-GB", "en"],
  ta: ["ta-IN", "ta-LK", "ta-SG", "ta"],
};

let activeAudio = null;
let activeAudioUrl = null;
let activeAbortController = null;
let activePlaybackId = 0;

export function isSpeechSupported() {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

export function isAudioFallbackSupported() {
  return typeof Audio !== "undefined";
}

export function getVoicesAsync(timeoutMs = 500) {
  if (!isSpeechSupported()) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const existing = synth.getVoices();
  if (existing && existing.length > 0) {
    return Promise.resolve(existing);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener?.("voiceschanged", finish);
      resolve(synth.getVoices() || []);
    };
    synth.addEventListener?.("voiceschanged", finish, { once: true });
    setTimeout(finish, timeoutMs);
  });
}

export function findBestVoice(voices, lang) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const prefs = PREFERRED_LOCALES[lang] || [lang];

  for (const locale of prefs) {
    const exact = voices.find(
      (voice) => voice.lang?.toLowerCase() === locale.toLowerCase()
    );
    if (exact) return exact;
  }

  return (
    voices.find((voice) =>
      voice.lang?.toLowerCase().startsWith(`${lang.toLowerCase()}-`)
    ) ||
    voices.find((voice) => voice.lang?.toLowerCase() === lang.toLowerCase()) ||
    null
  );
}

function cleanupAudioElement() {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.pause();
    activeAudio.src = "";
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
}

export function stopSpeech() {
  activePlaybackId += 1;
  cleanupAudioElement();
  if (isSpeechSupported()) {
    window.speechSynthesis.cancel();
  }
}

async function playWithBackendFallback({
  text,
  lang,
  rate,
  playbackId,
  onLoading,
  onStart,
  onEnd,
  onError,
}) {
  if (!isAudioFallbackSupported()) {
    onError?.("Audio playback is not supported in this browser.");
    return { ok: false, reason: "unsupported" };
  }

  const controller = new AbortController();
  activeAbortController = controller;
  onLoading?.();

  try {
    const blob = await synthesizeSpeechAudio({
      text: text.slice(0, 20000),
      lang,
      signal: controller.signal,
    });

    if (playbackId !== activePlaybackId) {
      return { ok: false, reason: "cancelled" };
    }

    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.playbackRate = rate;
    activeAudio = audio;
    activeAudioUrl = url;
    activeAbortController = null;

    audio.onended = () => {
      if (playbackId === activePlaybackId) {
        cleanupAudioElement();
        onEnd?.();
      }
    };
    audio.onerror = () => {
      if (playbackId === activePlaybackId) {
        cleanupAudioElement();
        onError?.("Unable to play synthesized speech audio.");
      }
    };

    onStart?.();
    await audio.play();
    return { ok: true, mode: "cloud" };
  } catch (err) {
    if (err?.name === "AbortError" || playbackId !== activePlaybackId) {
      onEnd?.();
      return { ok: false, reason: "cancelled" };
    }
    cleanupAudioElement();
    onError?.(err?.message || "Unable to play speech audio.");
    return { ok: false, reason: "cloud_tts_failed" };
  }
}

export async function speakText({
  text,
  lang,
  rate = 1.0,
  onLoading,
  onStart,
  onEnd,
  onError,
}) {
  const trimmed = text?.trim();
  if (!trimmed) {
    return { ok: false, reason: "empty" };
  }

  stopSpeech();
  const playbackId = activePlaybackId;

  const voices = await getVoicesAsync();
  if (playbackId !== activePlaybackId) {
    return { ok: false, reason: "cancelled" };
  }

  const matchedVoice = findBestVoice(voices, lang);

  // Use native browser TTS if a voice for the requested language exists;
  // otherwise seamlessly synthesize Tamil/English audio via the backend.
  if (isSpeechSupported() && matchedVoice) {
    const utterance = new window.SpeechSynthesisUtterance(trimmed);
    utterance.lang = lang === "ta" ? "ta-IN" : "en-US";
    utterance.rate = rate;
    utterance.voice = matchedVoice;

    utterance.onstart = () => {
      if (playbackId === activePlaybackId) onStart?.();
    };
    utterance.onend = () => {
      if (playbackId === activePlaybackId) onEnd?.();
    };
    utterance.onerror = (event) => {
      if (playbackId !== activePlaybackId) return;
      if (event?.error === "canceled" || event?.error === "interrupted") {
        onEnd?.();
        return;
      }
      // Fall back to backend TTS if native speech fails
      playWithBackendFallback({
        text: trimmed,
        lang,
        rate,
        playbackId,
        onLoading,
        onStart,
        onEnd,
        onError,
      });
    };

    window.speechSynthesis.speak(utterance);
    return { ok: true, mode: "native" };
  }

  return playWithBackendFallback({
    text: trimmed,
    lang,
    rate,
    playbackId,
    onLoading,
    onStart,
    onEnd,
    onError,
  });
}
