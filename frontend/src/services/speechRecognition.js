let activeRecognition = null;
let activeSessionId = 0;

export function getSpeechRecognitionConstructor() {
  if (typeof globalThis === "undefined") return null;
  return (
    globalThis.SpeechRecognition ||
    globalThis.webkitSpeechRecognition ||
    null
  );
}

export function isSpeechRecognitionSupported() {
  return Boolean(getSpeechRecognitionConstructor());
}

export function resolveRecognitionLocale(lang) {
  if (lang === "ta") return "ta-IN";
  const browserLang =
    typeof navigator !== "undefined" ? navigator.language || "" : "";
  if (browserLang.toLowerCase().startsWith("en-")) {
    return browserLang;
  }
  return "en-US";
}

export function mapSpeechRecognitionError(code) {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission denied. Please allow mic access in your browser settings.";
    case "no-speech":
      return "No speech was detected. Please speak clearly and try again.";
    case "audio-capture":
      return "No microphone was found on this device.";
    case "network":
      return "Voice input requires an active internet connection.";
    case "language-not-supported":
      return "Speech recognition for this language is not supported on your browser.";
    default:
      return "Could not capture voice input. Please try again.";
  }
}

export function stopListening() {
  if (activeRecognition) {
    try {
      activeRecognition.stop();
    } catch {
      // Ignore stop errors if already ended
    }
  }
}

export function abortListening() {
  activeSessionId += 1;
  if (activeRecognition) {
    const instance = activeRecognition;
    activeRecognition = null;
    try {
      instance.abort();
    } catch {
      // Ignore abort errors
    }
  }
}

export function startListening({
  lang = "en",
  onStart,
  onInterim,
  onFinal,
  onEnd,
  onError,
}) {
  const RecognitionCtor = getSpeechRecognitionConstructor();
  if (!RecognitionCtor) {
    onError?.(
      "Voice input is not supported in this browser. Please use Google Chrome or Microsoft Edge."
    );
    return { ok: false, reason: "unsupported" };
  }

  abortListening();
  const sessionId = activeSessionId;

  const recognition = new RecognitionCtor();
  recognition.lang = resolveRecognitionLocale(lang);
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  activeRecognition = recognition;

  let finalTranscript = "";
  let latestTranscript = "";
  let hadError = false;
  let finalized = false;

  const finish = () => {
    if (finalized) return;
    finalized = true;
    if (activeRecognition === recognition) {
      activeRecognition = null;
    }
    onEnd?.();
  };

  recognition.onstart = () => {
    if (sessionId !== activeSessionId) return;
    onStart?.();
  };

  recognition.onresult = (event) => {
    if (sessionId !== activeSessionId) return;
    let finalParts = "";
    let interimParts = "";

    const results = event?.results || [];
    for (let i = 0; i < results.length; i += 1) {
      const result = results[i];
      const text = result?.[0]?.transcript || "";
      if (result?.isFinal) {
        finalParts += text;
      } else {
        interimParts += text;
      }
    }

    finalTranscript = finalParts.trim();
    latestTranscript = `${finalParts}${interimParts}`.trim();
    if (latestTranscript) {
      onInterim?.(latestTranscript);
    }
  };

  recognition.onerror = (event) => {
    if (sessionId !== activeSessionId) return;
    if (event?.error === "aborted") {
      finish();
      return;
    }
    hadError = true;
    onError?.(mapSpeechRecognitionError(event?.error));
    finish();
  };

  recognition.onend = () => {
    if (sessionId !== activeSessionId) {
      finish();
      return;
    }
    const spoken = (finalTranscript || latestTranscript).trim();
    if (!hadError && spoken) {
      onFinal?.(spoken);
    }
    finish();
  };

  try {
    recognition.start();
    return { ok: true, locale: recognition.lang };
  } catch {
    if (activeRecognition === recognition) {
      activeRecognition = null;
    }
    onError?.("Unable to start microphone. Please try again.");
    return { ok: false, reason: "start_failed" };
  }
}
