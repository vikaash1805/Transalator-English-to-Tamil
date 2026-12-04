import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, Loader2, Sparkles } from "lucide-react";

import Header from "./components/Header";
import HistorySection from "./components/HistorySection";
import InputPanel from "./components/InputPanel";
import LanguageBar from "./components/LanguageBar";
import OutputPanel from "./components/OutputPanel";
import SettingsModal from "./components/SettingsModal";
import Toast from "./components/Toast";
import {
  findBestVoice,
  getVoicesAsync,
  speakText,
  stopSpeech,
} from "./services/speech";
import {
  appendHistoryItem,
  clearHistoryStorage,
  loadHistory,
  loadPreferences,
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

  const [sourceLang, setSourceLang] = useState("en");
  const [targetLang, setTargetLang] = useState("ta");
  const [sourceText, setSourceText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const [copied, setCopied] = useState(false);
  const [speakingSide, setSpeakingSide] = useState(null); // "input" | "output" | null
  const [loadingSpeechSide, setLoadingSpeechSide] = useState(null); // "input" | "output" | null
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [health, setHealth] = useState(null);
  const [tamilVoiceAvailable, setTamilVoiceAvailable] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [toast, setToast] = useState(null);

  const abortControllerRef = useRef(null);
  const lastTranslatedSourceRef = useRef("");
  const toastTimerRef = useRef(null);

  const maxChars = health?.max_input_chars || DEFAULT_MAX_CHARS;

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
      if (mounted && data) setHealth(data);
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

  const handleTranslate = useCallback(async () => {
    const trimmed = sourceText.trim();
    if (!trimmed) {
      setError("Please enter some text to translate.");
      return;
    }
    if (sourceText.length > maxChars) {
      setError(
        `Input text exceeds the ${maxChars.toLocaleString()} character limit.`
      );
      return;
    }

    stopSpeech();
    setSpeakingSide(null);
    setLoadingSpeechSide(null);
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setError("");
    setCopied(false);

    try {
      const result = await translateText({
        text: sourceText,
        sourceLang,
        targetLang,
        signal: controller.signal,
      });

      setTranslatedText(result.translated_text);
      setMeta({
        provider: result.provider,
        elapsedMs: result.elapsed_ms,
        chunkCount: result.chunk_count,
      });
      lastTranslatedSourceRef.current = sourceText;

      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sourceText,
        translatedText: result.translated_text,
        sourceLang,
        targetLang,
        timestamp: Date.now(),
      };
      setHistory((prev) => appendHistoryItem(prev, entry));

      if (prefs.autoCopy) {
        const ok = await copyTextToClipboard(result.translated_text);
        if (ok) {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
          showToast("Translated and copied to clipboard!", "success");
        }
      }
    } catch (err) {
      if (err?.code === "cancelled") return;
      setError(err?.message || "Unable to complete translation right now.");
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [sourceText, sourceLang, targetLang, maxChars, prefs.autoCopy, showToast]);

  const handleClearAll = () => {
    abortControllerRef.current?.abort();
    stopSpeech();
    setSpeakingSide(null);
    setLoadingSpeechSide(null);
    setIsLoading(false);
    setSourceText("");
    setTranslatedText("");
    setError("");
    setMeta(null);
    setCopied(false);
    lastTranslatedSourceRef.current = "";
  };

  const handleSwapLanguages = () => {
    stopSpeech();
    setSpeakingSide(null);
    setLoadingSpeechSide(null);
    setError("");
    setCopied(false);

    const nextSource = targetLang;
    const nextTarget = sourceLang;
    setSourceLang(nextSource);
    setTargetLang(nextTarget);

    if (translatedText.trim()) {
      const previousSource = sourceText;
      setSourceText(translatedText);
      if (previousSource === lastTranslatedSourceRef.current) {
        setTranslatedText(previousSource);
      } else {
        setTranslatedText("");
        setMeta(null);
      }
    }
  };

  const handlePaste = async () => {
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
      setSourceText(clipText.slice(0, maxChars));
      setError("");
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
        "Clipboard access denied. Long-press inside the input area to paste.",
        "error"
      );
    }
  };

  const handleCopy = async (textToCopy = translatedText) => {
    const ok = await copyTextToClipboard(textToCopy);
    if (ok) {
      if (textToCopy === translatedText) {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
      showToast("Tamil translation copied!", "success");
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

    const text = side === "input" ? sourceText : translatedText;
    const lang = side === "input" ? sourceLang : targetLang;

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

  const handleShare = async () => {
    if (!translatedText.trim()) return;

    if (navigator.share) {
      try {
        await navigator.share({
          title: "English to Tamil Translation",
          text: translatedText,
        });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }

    const ok = await copyTextToClipboard(translatedText);
    if (ok) {
      showToast(
        "Native share is unavailable here — copied translation to clipboard!",
        "info"
      );
    } else {
      showToast("Share is not supported in this browser.", "error");
    }
  };

  const handleSelectHistory = (item) => {
    stopSpeech();
    setSpeakingSide(null);
    setLoadingSpeechSide(null);
    setSourceLang(item.sourceLang);
    setTargetLang(item.targetLang);
    setSourceText(item.sourceText);
    setTranslatedText(item.translatedText);
    lastTranslatedSourceRef.current = item.sourceText;
    setError("");
    setMeta(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteHistoryItem = (id) => {
    setHistory((prev) => removeHistoryItem(prev, id));
  };

  const handleClearHistory = () => {
    setHistory(clearHistoryStorage());
    showToast("Translation history cleared", "info");
  };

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
          sourceLang={sourceLang}
          targetLang={targetLang}
          onSwap={handleSwapLanguages}
          disabled={isLoading}
        />

        {/* Translator Workspace: stacked on mobile, side-by-side on desktop */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
          <InputPanel
            value={sourceText}
            onChange={(val) => {
              setSourceText(val);
              if (error) setError("");
            }}
            onPaste={handlePaste}
            onClearInput={() => {
              stopSpeech();
              if (speakingSide === "input") setSpeakingSide(null);
              if (loadingSpeechSide === "input") setLoadingSpeechSide(null);
              setSourceText("");
              setError("");
            }}
            onSpeak={() => handleSpeak("input")}
            isSpeaking={speakingSide === "input"}
            isSpeechLoading={loadingSpeechSide === "input"}
            sourceLang={sourceLang}
            maxChars={maxChars}
            fontSize={prefs.fontSize}
            onTranslateShortcut={handleTranslate}
            disabled={isLoading}
          />

          {/* Mobile action bar placed naturally between input and output */}
          <div className="flex items-center gap-2.5 lg:hidden">
            <button
              type="button"
              onClick={handleTranslate}
              disabled={isLoading || !sourceText.trim()}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-600 px-5 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:opacity-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Translating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" />
                  <span>Translate</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              disabled={!sourceText && !translatedText && !error && !isLoading}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white/90 px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 active:scale-[0.98] disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Eraser className="h-4 w-4" />
              <span>Clear All</span>
            </button>
          </div>

          <OutputPanel
            translatedText={translatedText}
            targetLang={targetLang}
            isLoading={isLoading}
            error={error}
            onRetry={handleTranslate}
            onCopy={() => handleCopy(translatedText)}
            copied={copied}
            onSpeak={() => handleSpeak("output")}
            isSpeaking={speakingSide === "output"}
            isSpeechLoading={loadingSpeechSide === "output"}
            onShare={handleShare}
            meta={meta}
            fontSize={prefs.fontSize}
          />
        </div>

        {/* Desktop centered action bar */}
        <div className="hidden items-center justify-center gap-3 lg:flex">
          <button
            type="button"
            onClick={handleTranslate}
            disabled={isLoading || !sourceText.trim()}
            className="inline-flex min-h-[50px] min-w-[220px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-600 px-7 text-base font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Translating...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-5 w-5" />
                <span>Translate to {targetLang === "ta" ? "Tamil" : "English"}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            disabled={!sourceText && !translatedText && !error && !isLoading}
            className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/90 px-5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 active:scale-[0.98] disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Eraser className="h-4 w-4" />
            <span>Clear All</span>
          </button>
        </div>

        <HistorySection
          items={history}
          onSelect={handleSelectHistory}
          onCopyItem={handleCopy}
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
        tamilVoiceAvailable={tamilVoiceAvailable}
        canInstall={Boolean(installPromptEvent)}
        onInstallApp={handleInstallApp}
      />

      <Toast toast={toast} />
    </div>
  );
}
