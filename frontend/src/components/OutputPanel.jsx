import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  RefreshCw,
  Share2,
  Square,
  Volume2,
} from "lucide-react";

const FONT_SIZE_CLASSES = {
  sm: "text-sm sm:text-base",
  md: "text-base sm:text-lg",
  lg: "text-lg sm:text-xl",
};

export default function OutputPanel({
  translatedText,
  targetLang,
  isLoading,
  error,
  onRetry,
  onCopy,
  copied,
  onSpeak,
  isSpeaking,
  isSpeechLoading,
  onShare,
  meta,
  fontSize = "md",
}) {
  const isTamil = targetLang === "ta";
  const hasOutput = Boolean(translatedText && translatedText.trim());

  return (
    <section
      aria-label="Translation output"
      aria-live="polite"
      className="flex flex-col rounded-2xl border border-slate-200/80 bg-white/90 shadow-lg shadow-slate-900/5 backdrop-blur-md transition dark:border-slate-800 dark:bg-slate-900/85 dark:shadow-black/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800/90">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            {isTamil ? "Tamil Translation (தமிழ்)" : "English Translation"}
          </span>
          {meta?.elapsedMs && !isLoading && hasOutput && (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              {meta.elapsedMs} ms
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSpeak}
            disabled={!hasOutput || isLoading}
            aria-label={
              isSpeechLoading
                ? "Stop loading speech"
                : isSpeaking
                ? "Stop speaking translation"
                : "Listen to translation"
            }
            title={
              isSpeechLoading
                ? "Loading audio..."
                : isSpeaking
                ? "Stop audio"
                : "Speak"
            }
            className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition active:scale-95 disabled:opacity-40 ${
              isSpeaking || isSpeechLoading
                ? "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {isSpeechLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="hidden sm:inline">Loading</span>
              </>
            ) : isSpeaking ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span className="hidden sm:inline">Stop</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" />
                <span className="hidden sm:inline">Speak</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onCopy}
            disabled={!hasOutput || isLoading}
            aria-label="Copy translation"
            title="Copy translation"
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition active:scale-95 disabled:opacity-40 ${
              copied
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onShare}
            disabled={!hasOutput || isLoading}
            aria-label="Share translation"
            title="Share translation"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 active:scale-95 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Share2 className="h-4 w-4" />
            <span className="hidden sm:inline">Share</span>
          </button>
        </div>
      </div>

      <div className="custom-scrollbar min-h-[200px] sm:min-h-[242px] max-h-[420px] overflow-y-auto p-4">
        {isLoading ? (
          <div className="space-y-3 py-2" role="status" aria-label="Translating">
            <div className="flex items-center gap-2 text-sm font-medium text-indigo-600 dark:text-indigo-400">
              <span className="inline-block h-2.5 w-2.5 animate-ping rounded-full bg-indigo-500" />
              <span>Translating into natural {isTamil ? "Tamil" : "English"}...</span>
            </div>
            <div className="loading-shimmer h-5 w-11/12 animate-shimmer rounded-lg" />
            <div className="loading-shimmer h-5 w-4/5 animate-shimmer rounded-lg" />
            <div className="loading-shimmer h-5 w-3/5 animate-shimmer rounded-lg" />
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/90 p-4 text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="text-sm font-semibold">Translation failed</p>
                <p className="mt-0.5 text-sm opacity-90">{error}</p>
              </div>
            </div>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 active:scale-95"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Try Again</span>
              </button>
            )}
          </div>
        ) : hasOutput ? (
          <div
            id="translated-output-text"
            lang={targetLang}
            className={`whitespace-pre-wrap break-words leading-relaxed text-slate-900 dark:text-slate-100 select-text ${
              FONT_SIZE_CLASSES[fontSize] || FONT_SIZE_CLASSES.md
            } ${isTamil ? "font-tamil" : ""}`}
          >
            {translatedText}
          </div>
        ) : (
          <div className="flex h-full min-h-[168px] flex-col items-center justify-center text-center">
            <p className="text-sm font-medium text-slate-400 dark:text-slate-500">
              {isTamil
                ? "உங்கள் தமிழ் மொழிபெயர்ப்பு இங்கே தோன்றும்"
                : "Your English translation will appear here"}
            </p>
            <p className="mt-1 text-xs text-slate-400/90 dark:text-slate-500/90">
              {isTamil
                ? "Your translated Tamil text will appear here."
                : "Enter Tamil text and tap Translate."}
            </p>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-xs text-slate-500 dark:border-slate-800/90 dark:text-slate-400">
        <span>
          {hasOutput
            ? `${translatedText.length.toLocaleString()} characters`
            : "Ready"}
        </span>
        {meta?.provider && hasOutput && (
          <span className="truncate text-[11px] opacity-80">
            Engine: {meta.provider}
          </span>
        )}
      </div>
    </section>
  );
}
