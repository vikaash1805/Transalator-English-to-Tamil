import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser } from "lucide-react";

import Header from "./components/Header";
import HistorySection from "./components/HistorySection";
import LanguageBar from "./components/LanguageBar";
import SettingsModal from "./components/SettingsModal";
import Toast from "./components/Toast";
import TranslatorBox from "./components/TranslatorBox";
import UsageMeter from "./components/UsageMeter";
import {
  findBestVoice,
  getVoicesAsync,
  speakText,
  stopSpeech,
} from "./services/speech";
import {
  abortListening,
  startListening,
  stopListening,
} from "./services/speechRecognition";
import {
  appendHistoryItem,
  clearHistoryStorage,
  DEFAULT_DAILY_CHAR_LIMIT,
  DEFAULT_DAILY_REQUEST_LIMIT,
  loadDailyUsage,
  loadHistory,
  loadPreferences,
  MAX_HISTORY_ITEMS,
  recordDailyUsage,
  removeHistoryItem,
  savePreferences,
} from "./services/storage";
import { fetchHealthStatus, translateText } from "./services/translatorApi";

const DEFAULT_MAX_CHARS = 50000;

async function copyTextToClipboard(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below handles insecure contexts / older Android webviews
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function App() {
  const [prefs, setPrefs] = useState(() => loadPreferences());
  const [history, setHistory] = useState(() => loadHistory());
  const [dailyUsage, setDailyUsage] = useState(() => loadDailyUsage());
  const [serverUsage, setServerUsage] = useState(null);

  // Symmetric two-box state: left defaults to English, right defaults to Tamil
  const [leftLang, setLeftLang] = useState("en");
  const [rightLang, setRightLang] = useState("ta");
  const [leftText, setLeftText] = useState("");
  const [rightText, setRightText] = useState("");
  const [leftMeta, setLeftMeta] = useState(null);
  const [rightMeta, setRightMeta] = useState(null);
  const [activeInputSide, setActiveInputSide] = useState("left");

  // Translation status tracks which side triggered and which side receives
  const [translatingFrom, setTranslatingFrom] = useState(null); // "left" | "right" | null
  const [errorState, setErrorState] = useState({ side: null, message: "" });

  const [copiedSide, setCopiedSide] = useState(null); // "left" | "right" | null
  const [speakingSide, setSpeakingSide] = useState(null); // "left" | "right" | null
  const [loadingSpeechSide, setLoadingSpeechSide] = useState(null); // "left" | "right" | null
  const [listeningSide, setListeningSide] = useState(null); // "left" | "right" | null

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [health, setHealth] = useState(null);
  const [tamilVoiceAvailable, setTamilVoiceAvailable] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [toast, setToast] = useState(null);

  const abortControllerRef = useRef(null);
  const lastAttemptRef = useRef({ fromSide: "left", textOverride: undefined });
  const toastTimerRef = useRef(null);

  const maxChars = Math.max(DEFAULT_MAX_CHARS, health?.max_input_chars || 0);
  const dailyRequestLimit = Math.max(
    DEFAULT_DAILY_REQUEST_LIMIT,
    serverUsage?.daily_request_limit || health?.usage?.daily_request_limit || 0
  );
  const dailyCharLimit = Math.max(
    DEFAULT_DAILY_CHAR_LIMIT,
    serverUsage?.daily_char_limit || health?.usage?.daily_char_limit || 0
  );
  const effectiveDailyRequests = Math.max(
    dailyUsage.requests,
    serverUsage?.daily_requests || 0
  );
  const effectiveDailyChars = Math.max(
    dailyUsage.chars,
    serverUsage?.daily_chars || 0
  );
  const dailyPercentValue = Math.min(
    100,
    Math.max(
      dailyRequestLimit > 0 ? (effectiveDailyRequests / dailyRequestLimit) * 100 : 0,
      dailyCharLimit > 0 ? (effectiveDailyChars / dailyCharLimit) * 100 : 0
    )
  );
  const usageSummary = {
    dailyRequests: effectiveDailyRequests,
    dailyRequestLimit,
    percentText:
      dailyPercentValue <= 0
        ? "0%"
        : dailyPercentValue >= 100
        ? "100%"
        : dailyPercentValue < 1
        ? `${dailyPercentValue.toFixed(2)}%`
        : `${dailyPercentValue.toFixed(1)}%`,
  };

  const showToast = useCallback((message, type = "info") => {
    setToast({ message, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  // Sync dark/light theme class and mobile status bar theme-color
  useEffect(() => {
    const root = document.documentElement;
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (prefs.theme === "dark") {
      root.classList.add("dark");
      themeColorMeta?.setAttribute("content", "#0f172a");
    } else {
      root.classList.remove("dark");
      themeColorMeta?.setAttribute("content", "#4f46e5");
    }
    savePreferences(prefs);
  }, [prefs]);

  // Check backend health & Tamil speech support on mount
  useEffect(() => {
    let mounted = true;
    fetchHealthStatus().then((data) => {
      if (mounted && data) {
        setHealth(data);
        if (data.usage) setServerUsage(data.usage);
      }
    });

    getVoicesAsync(700).then((voices) => {
      if (mounted) {
        setTamilVoiceAvailable(Boolean(findBestVoice(voices, "ta")));
      }
    });

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPromptEvent(event);
    };
    const handleAppInstalled = () => {
      setInstallPromptEvent(null);
      showToast("App installed on your device!", "success");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      mounted = false;
      stopSpeech();
      abortListening();
      abortControllerRef.current?.abort();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, [showToast]);

  const handleUpdatePrefs = (patch) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  };

  const handleToggleTheme = () => {
    handleUpdatePrefs({ theme: prefs.theme === "dark" ? "light" : "dark" });
  };

  const handleInstallApp = async () => {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    const choice = await installPromptEvent.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") {
      setInstallPromptEvent(null);
    }
  };

  const runTranslation = useCallback(
    async ({ fromSide = "left", textOverride } = {}) => {
      const toSide = fromSide === "left" ? "right" : "left";
      const textToTranslate =
        typeof textOverride === "string"
          ? textOverride
          : fromSide === "left"
          ? leftText
          : rightText;
      const activeSource = fromSide === "left" ? leftLang : rightLang;
      const activeTarget = fromSide === "left" ? rightLang : leftLang;

      const trimmed = textToTranslate.trim();
      if (!trimmed) {
        setErrorState({
          side: toSide,
          message: "Please enter some text to translate.",
        });
        return;
      }
      if (textToTranslate.length > maxChars) {
        setErrorState({
          side: toSide,
          message: `Input text exceeds the ${maxChars.toLocaleString()} character limit.`,
        });
        return;
      }

      lastAttemptRef.current = { fromSide, textOverride };
      stopSpeech();
      setSpeakingSide(null);
      setLoadingSpeechSide(null);
      setActiveInputSide(fromSide);
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setTranslatingFrom(fromSide);
      setErrorState({ side: null, message: "" });
      setCopiedSide(null);

      try {
        const result = await translateText({
          text: textToTranslate,
          sourceLang: activeSource,
          targetLang: activeTarget,
          signal: controller.signal,
        });

        const nextMeta = {
          provider: result.provider,
          elapsedMs: result.elapsed_ms,
          chunkCount: result.chunk_count,
        };

        if (toSide === "right") {
          setRightText(result.translated_text);
          setRightMeta(nextMeta);
          setLeftMeta(null);
        } else {
          setLeftText(result.translated_text);
          setLeftMeta(nextMeta);
          setRightMeta(null);
        }

        if (result.usage) setServerUsage(result.usage);
        setDailyUsage(recordDailyUsage({ chars: textToTranslate.length }));

        const entry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sourceText: textToTranslate,
          translatedText: result.translated_text,
          sourceLang: activeSource,
          targetLang: activeTarget,
          timestamp: Date.now(),
        };
        setHistory((prev) => appendHistoryItem(prev, entry));

        if (prefs.autoCopy) {
          const ok = await copyTextToClipboard(result.translated_text);
          if (ok) {
            setCopiedSide(toSide);
            setTimeout(() => setCopiedSide(null), 1800);
            showToast("Translated and copied to clipboard!", "success");
          }
        }
      } catch (err) {
        if (err?.code === "cancelled") return;
        setErrorState({
          side: toSide,
          message: err?.message || "Unable to complete translation right now.",
        });
      } finally {
        if (abortControllerRef.current === controller) {
          setTranslatingFrom(null);
        }
      }
    },
    [leftText, rightText, leftLang, rightLang, maxChars, prefs.autoCopy, showToast]
  );

  const handleRetryTranslation = useCallback(() => {
    const { fromSide, textOverride } = lastAttemptRef.current;
    runTranslation({ fromSide, textOverride });
  }, [runTranslation]);

  const handleVoiceInput = useCallback(
    (side) => {
      if (listeningSide === side) {
        stopListening();
        return;
      }

      stopSpeech();
      setSpeakingSide(null);
      setLoadingSpeechSide(null);
      setActiveInputSide(side);

      const spokenLang = side === "left" ? leftLang : rightLang;

      startListening({
        lang: spokenLang,
        onStart: () => {
          setListeningSide(side);
          setErrorState({ side: null, message: "" });
          setLeftMeta(null);
          setRightMeta(null);
          if (side === "left") {
            setRightText("");
          } else {
            setLeftText("");
          }
        },
        onInterim: (interimText) => {
          const bounded = interimText.slice(0, maxChars);
          if (side === "left") {
            setLeftText(bounded);
          } else {
            setRightText(bounded);
          }
        },
        onFinal: (finalText) => {
          const bounded = finalText.slice(0, maxChars);
          if (side === "left") {
            setLeftText(bounded);
          } else {
            setRightText(bounded);
          }
          runTranslation({ fromSide: side, textOverride: bounded });
        },
        onEnd: () => {
          setListeningSide(null);
        },
        onError: (msg) => {
          setListeningSide(null);
          showToast(msg, "error");
        },
      });
    },
    [listeningSide, leftLang, rightLang, maxChars, runTranslation, showToast]
  );

  const handleClearBox = (side) => {
    if (listeningSide === side) {
      abortListening();
      setListeningSide(null);
    }
    if (speakingSide === side || loadingSpeechSide === side) {
      stopSpeech();
      setSpeakingSide(null);
      setLoadingSpeechSide(null);
    }
    if (errorState.side === side) {
      setErrorState({ side: null, message: "" });
    }
    if (side === "left") {
      setLeftText("");
      setLeftMeta(null);
    } else {
      setRightText("");
      setRightMeta(null);
    }
  };

  const handleClearAll = () => {
    abortListening();
    setListeningSide(null);
    abortControllerRef.current?.abort();
    stopSpeech();
    setSpeakingSide(null);
    setLoadingSpeechSide(null);
    setTranslatingFrom(null);
    setLeftText("");
    setRightText("");
    setLeftMeta(null);
    setRightMeta(null);
    setErrorState({ side: null, message: "" });
    setCopiedSide(null);
  };

  const handleSwapLanguages = () => {
    abortListening();
    setListeningSide(null);
    stopSpeech();
    setSpeakingSide(null);
    setLoadingSpeechSide(null);
    setErrorState({ side: null, message: "" });
    setCopiedSide(null);

    setLeftLang(rightLang);
    setRightLang(leftLang);
    setLeftText(rightText);
    setRightText(leftText);
    setLeftMeta(rightMeta);
    setRightMeta(leftMeta);
  };

  const handlePaste = async (side) => {
    try {
      if (!navigator.clipboard?.readText) {
        showToast(
          "Clipboard paste permission is unavailable. Long-press inside the box to paste.",
          "info"
        );
        return;
      }
      const clipText = await navigator.clipboard.readText();
      if (!clipText) {
        showToast("Clipboard is empty.", "info");
        return;
      }
      const bounded = clipText.slice(0, maxChars);
      setActiveInputSide(side);
      if (side === "left") {
        setLeftText(bounded);
      } else {
        setRightText(bounded);
      }
      setErrorState({ side: null, message: "" });

      if (clipText.length > maxChars) {
        showToast(
          `Pasted text truncated to ${maxChars.toLocaleString()} characters.`,
          "info"
        );
      } else {
        showToast("Pasted from clipboard", "success");
      }
    } catch {
      showToast(
        "Clipboard access denied. Long-press inside the text area to paste.",
        "error"
      );
    }
  };

  const handleCopy = async (textToCopy, side = null) => {
    const ok = await copyTextToClipboard(textToCopy);
    if (ok) {
      if (side) {
        setCopiedSide(side);
        setTimeout(() => setCopiedSide(null), 1800);
      }
      showToast("Copied to clipboard!", "success");
    } else {
      showToast("Could not copy automatically. Please select and copy text.", "error");
    }
  };

  const handleSpeak = async (side) => {
    if (speakingSide === side || loadingSpeechSide === side) {
      stopSpeech();
      setSpeakingSide(null);
      setLoadingSpeechSide(null);
      return;
    }

    const text = side === "left" ? leftText : rightText;
    const lang = side === "left" ? leftLang : rightLang;

    await speakText({
      text,
      lang,
      rate: prefs.speechRate,
      onLoading: () => {
        setSpeakingSide(null);
        setLoadingSpeechSide(side);
      },
      onStart: () => {
        setLoadingSpeechSide(null);
        setSpeakingSide(side);
        setDailyUsage(recordDailyUsage({ ttsChars: text.length }));
      },
      onEnd: () => {
        setLoadingSpeechSide(null);
        setSpeakingSide(null);
      },
      onError: (msg) => {
        setLoadingSpeechSide(null);
        setSpeakingSide(null);
        showToast(msg, "error");
      },
    });
  };

  const handleShare = async (side) => {
    const textToShare = side === "left" ? leftText : rightText;
    const lang = side === "left" ? leftLang : rightLang;
    if (!textToShare.trim()) return;

    if (navigator.share) {
      try {
        await navigator.share({
          title:
            lang === "ta" ? "Tamil Translation" : "English Translation",
          text: textToShare,
        });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }

    const ok = await copyTextToClipboard(textToShare);
    if (ok) {
      showToast(
        "Native share is unavailable here — copied text to clipboard!",
        "info"
      );
    } else {
      showToast("Share is not supported in this browser.", "error");
    }
  };

  const handleSelectHistory = (item) => {
    abortListening();
    setListeningSide(null);
    stopSpeech();
    setSpeakingSide(null);
    setLoadingSpeechSide(null);
    setLeftLang(item.sourceLang);
    setRightLang(item.targetLang);
    setLeftText(item.sourceText);
    setRightText(item.translatedText);
    setLeftMeta(null);
    setRightMeta(null);
    setErrorState({ side: null, message: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteHistoryItem = (id) => {
    setHistory((prev) => removeHistoryItem(prev, id));
  };

  const handleClearHistory = () => {
    setHistory(clearHistoryStorage());
    showToast("Translation history cleared", "info");
  };

  const isTranslating = translatingFrom !== null;
  const activeInputChars =
    activeInputSide === "right" ? rightText.length : leftText.length;

  return (
    <div className="app-gradient-bg flex min-h-screen flex-col">
      <Header
        theme={prefs.theme}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
        canInstall={Boolean(installPromptEvent)}
        onInstallApp={handleInstallApp}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-8">
        <LanguageBar
          sourceLang={leftLang}
          targetLang={rightLang}
          onSwap={handleSwapLanguages}
          disabled={isTranslating}
        />

        {/* Symmetrical Two-Way Workspace: both boxes support typing, mic, paste, speak, copy, share & translate */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
          <TranslatorBox
            boxId="left-translator-box"
            lang={leftLang}
            targetLang={rightLang}
            value={leftText}
            onFocus={() => setActiveInputSide("left")}
            onChange={(val) => {
              setActiveInputSide("left");
              setLeftText(val);
              setLeftMeta(null);
              if (errorState.side === "left") {
                setErrorState({ side: null, message: "" });
              }
            }}
            onTranslate={() => runTranslation({ fromSide: "left" })}
            isSourceTranslating={translatingFrom === "left"}
            isReceivingTranslation={translatingFrom === "right"}
            error={errorState.side === "left" ? errorState.message : ""}
            onRetry={handleRetryTranslation}
            onDismissError={() => setErrorState({ side: null, message: "" })}
            onMicClick={() => handleVoiceInput("left")}
            isListening={listeningSide === "left"}
            isMicDisabled={listeningSide === "right"}
            onPaste={() => handlePaste("left")}
            onSpeak={() => handleSpeak("left")}
            isSpeaking={speakingSide === "left"}
            isSpeechLoading={loadingSpeechSide === "left"}
            onCopy={() => handleCopy(leftText, "left")}
            copied={copiedSide === "left"}
            onShare={() => handleShare("left")}
            onClear={() => handleClearBox("left")}
            meta={leftMeta}
            maxChars={maxChars}
            fontSize={prefs.fontSize}
            disabled={isTranslating}
          />

          <TranslatorBox
            boxId="right-translator-box"
            lang={rightLang}
            targetLang={leftLang}
            value={rightText}
            onFocus={() => setActiveInputSide("right")}
            onChange={(val) => {
              setActiveInputSide("right");
              setRightText(val);
              setRightMeta(null);
              if (errorState.side === "right") {
                setErrorState({ side: null, message: "" });
              }
            }}
            onTranslate={() => runTranslation({ fromSide: "right" })}
            isSourceTranslating={translatingFrom === "right"}
            isReceivingTranslation={translatingFrom === "left"}
            error={errorState.side === "right" ? errorState.message : ""}
            onRetry={handleRetryTranslation}
            onDismissError={() => setErrorState({ side: null, message: "" })}
            onMicClick={() => handleVoiceInput("right")}
            isListening={listeningSide === "right"}
            isMicDisabled={listeningSide === "left"}
            onPaste={() => handlePaste("right")}
            onSpeak={() => handleSpeak("right")}
            isSpeaking={speakingSide === "right"}
            isSpeechLoading={loadingSpeechSide === "right"}
            onCopy={() => handleCopy(rightText, "right")}
            copied={copiedSide === "right"}
            onShare={() => handleShare("right")}
            onClear={() => handleClearBox("right")}
            meta={rightMeta}
            maxChars={maxChars}
            fontSize={prefs.fontSize}
            disabled={isTranslating}
          />
        </div>

        {/* Shared Clear All button */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleClearAll}
            disabled={
              !leftText &&
              !rightText &&
              !errorState.message &&
              !isTranslating &&
              !listeningSide
            }
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/90 px-6 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 active:scale-[0.98] disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:bg-slate-700 sm:w-auto sm:min-w-[200px]"
          >
            <Eraser className="h-4 w-4" />
            <span>Clear All</span>
          </button>
        </div>

        <UsageMeter
          inputChars={activeInputChars}
          maxChars={maxChars}
          dailyRequests={effectiveDailyRequests}
          dailyRequestLimit={dailyRequestLimit}
          dailyChars={effectiveDailyChars}
          dailyCharLimit={dailyCharLimit}
          historyCount={history.length}
          maxHistory={MAX_HISTORY_ITEMS}
        />

        <HistorySection
          items={history}
          onSelect={handleSelectHistory}
          onCopyItem={(text) => handleCopy(text)}
          onDeleteItem={handleDeleteHistoryItem}
          onClearHistory={handleClearHistory}
        />
      </main>

      <footer className="safe-bottom py-4 text-center text-xs text-slate-500 dark:text-slate-400">
        English to Tamil Translator · Installable PWA for Android &amp; Desktop
      </footer>

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={prefs}
        onUpdatePrefs={handleUpdatePrefs}
        health={health}
        usageSummary={usageSummary}
        tamilVoiceAvailable={tamilVoiceAvailable}
        canInstall={Boolean(installPromptEvent)}
        onInstallApp={handleInstallApp}
      />

      <Toast toast={toast} />
    </div>
  );
}
