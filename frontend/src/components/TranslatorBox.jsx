import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Copy,
  Loader2,
  Mic,
  RefreshCw,
  Share2,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";

const FONT_SIZE_CLASSES = {
  sm: "text-sm sm:text-base",
  md: "text-base sm:text-lg",
  lg: "text-lg sm:text-xl",
};

export default function TranslatorBox({
  boxId,
  lang,
  targetLang,
  value,
  onChange,
  onFocus,
  onTranslate,
  isSourceTranslating,
  isReceivingTranslation,
  error,
  onRetry,
  onDismissError,
  onMicClick,
  isListening,
  isMicDisabled,
  onPaste,
  onSpeak,
  isSpeaking,
  isSpeechLoading,
  onCopy,
  copied,
  onShare,
  onClear,
  meta,
  maxChars,
  fontSize = "md",
  disabled,
}) {
  const isTamil = lang === "ta";
  const isTargetTamil = targetLang === "ta";
  const hasText = Boolean(value && value.trim());
  const charCount = value.length;
  const wordCount = hasText ? value.trim().split(/\s+/).length : 0;

  const usageRatio = maxChars > 0 ? (charCount / maxChars) * 100 : 0;
  const clampedPct = Math.min(100, usageRatio);
  const formattedPct =
    charCount === 0
      ? "0%"
      : usageRatio >= 100
      ? `${usageRatio.toFixed(0)}%`
      : usageRatio < 1
      ? `${usageRatio.toFixed(2)}%`
      : `${usageRatio.toFixed(1)}%`;
  const isNearLimit = charCount >= maxChars * 0.9;
  const isOverLimit = charCount > maxChars;

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      if (hasText && !disabled && !isListening) {
        onTranslate?.();
      }
    }
  };

  return (
    <section
      aria-label={isTamil ? "Tamil box" : "English box"}
      className="flex flex-col rounded-2xl border border-slate-200/80 bg-white/90 shadow-lg shadow-slate-900/5 backdrop-blur-md transition dark:border-slate-800 dark:bg-slate-900/85 dark:shadow-black/30"
    >
      {/* Card Header & Symmetrical Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800/90 sm:px-4">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`text-xs font-bold uppercase tracking-wider ${
              isTamil
                ? "text-sky-600 dark:text-sky-400"
                : "text-indigo-600 dark:text-indigo-400"
            }`}
          >
            {isTamil ? "Tamil (தமிழ்)" : "English"}
          </span>
          {meta?.elapsedMs && !isReceivingTranslation && hasText && !isListening && (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              {meta.elapsedMs} ms
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {/* Mic */}
          <button
            type="button"
            onClick={onMicClick}
            disabled={disabled || isMicDisabled}
            aria-label={
              isListening
                ? `Stop ${isTamil ? "Tamil" : "English"} voice input`
                : `Speak ${isTamil ? "Tamil" : "English"}`
            }
            title={
              isListening
                ? "Stop mic & translate"
                : isTamil
                ? "Speak Tamil (auto-translates to English)"
                : "Speak English (auto-translates to Tamil)"
            }
            className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold transition active:scale-95 disabled:opacity-40 ${
              isListening
                ? "bg-rose-100 text-rose-700 animate-pulse dark:bg-rose-950/70 dark:text-rose-300"
                : isTamil
                ? "text-slate-600 hover:bg-sky-50 hover:text-sky-700 dark:text-slate-300 dark:hover:bg-sky-950/60 dark:hover:text-sky-300"
                : "text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
            }`}
          >
            {isListening ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Mic
                  className={`h-4 w-4 ${
                    isTamil
                      ? "text-sky-500 dark:text-sky-400"
                      : "text-indigo-500 dark:text-indigo-400"
                  }`}
                />
                <span className="hidden xl:inline">Mic</span>
              </>
            )}
          </button>

          {/* Paste */}
          <button
            type="button"
            onClick={onPaste}
            disabled={disabled || isListening}
            aria-label={`Paste into ${isTamil ? "Tamil" : "English"} box`}
            title="Paste"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 active:scale-95 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ClipboardPaste className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            <span className="hidden xl:inline">Paste</span>
          </button>

          {/* Speak / TTS */}
          <button
            type="button"
            onClick={onSpeak}
            disabled={!hasText || isReceivingTranslation || isListening}
            aria-label={
              isSpeechLoading
                ? "Stop loading speech"
                : isSpeaking
                ? `Stop speaking ${isTamil ? "Tamil" : "English"}`
                : `Listen in ${isTamil ? "Tamil" : "English"}`
            }
            title={
              isSpeechLoading
                ? "Loading audio..."
                : isSpeaking
                ? "Stop audio"
                : "Speak"
            }
            className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold transition active:scale-95 disabled:opacity-40 ${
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
                <span>Stop</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" />
                <span className="hidden xl:inline">Speak</span>
              </>
            )}
          </button>

          {/* Copy */}
          <button
            type="button"
            onClick={onCopy}
            disabled={!hasText || isReceivingTranslation || isListening}
            aria-label={`Copy ${isTamil ? "Tamil" : "English"} text`}
            title="Copy"
            className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold transition active:scale-95 disabled:opacity-40 ${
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
                <span className="hidden xl:inline">Copy</span>
              </>
            )}
          </button>

          {/* Share */}
          <button
            type="button"
            onClick={onShare}
            disabled={!hasText || isReceivingTranslation || isListening}
            aria-label={`Share ${isTamil ? "Tamil" : "English"} text`}
            title="Share"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 active:scale-95 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Share2 className="h-4 w-4" />
            <span className="hidden xl:inline">Share</span>
          </button>

          {/* Clear this box */}
          {value.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              aria-label={`Clear ${isTamil ? "Tamil" : "English"} box`}
              title="Clear"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 active:scale-95 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Live Voice Recording Indicator */}
      {isListening && (
        <div
          role="status"
          className="flex items-center gap-2 border-b border-rose-100 bg-rose-50/80 px-4 py-2 text-xs font-medium text-rose-700 dark:border-rose-950/70 dark:bg-rose-950/35 dark:text-rose-300"
        >
          <span className="inline-block h-2 w-2 animate-ping rounded-full bg-rose-500" />
          <span>
            {isTamil
              ? "தமிழில் பேசுங்கள் — முடிந்ததும் தானாக ஆங்கிலத்தில் மொழிபெயர்க்கப்படும்..."
              : "Listening in English — will auto-translate to Tamil when you finish..."}
          </span>
        </div>
      )}

      {/* Editable Body / Loading Shimmer / Error Alert */}
      <div className="flex-1 p-4">
        {isReceivingTranslation ? (
          <div
            className="min-h-[168px] sm:min-h-[205px] space-y-3 py-2"
            role="status"
            aria-label="Translating"
          >
            <div className="flex items-center gap-2 text-sm font-medium text-indigo-600 dark:text-indigo-400">
              <span className="inline-block h-2.5 w-2.5 animate-ping rounded-full bg-indigo-500" />
              <span>
                Translating into natural {isTamil ? "Tamil" : "English"}...
              </span>
            </div>
            <div className="loading-shimmer h-5 w-11/12 animate-shimmer rounded-lg" />
            <div className="loading-shimmer h-5 w-4/5 animate-shimmer rounded-lg" />
            <div className="loading-shimmer h-5 w-3/5 animate-shimmer rounded-lg" />
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex min-h-[168px] sm:min-h-[205px] flex-col justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/90 p-4 text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="text-sm font-semibold">Translation failed</p>
                <p className="mt-0.5 text-sm opacity-90">{error}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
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
              {onDismissError && (
                <button
                  type="button"
                  onClick={onDismissError}
                  className="inline-flex min-h-[38px] items-center rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-900/50"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        ) : (
          <textarea
            id={boxId}
            lang={lang}
            value={value}
            onFocus={onFocus}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={6}
            placeholder={
              isTamil
                ? "தமிழில் தட்டச்சு செய்யவும், ஒட்டவும் அல்லது Mic அழுத்திப் பேசவும்..."
                : "Type, paste, or tap Mic to speak English sentences or paragraphs..."
            }
            className={`custom-scrollbar w-full min-h-[168px] sm:min-h-[205px] resize-y bg-transparent leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500 ${
              FONT_SIZE_CLASSES[fontSize] || FONT_SIZE_CLASSES.md
            } ${isTamil ? "font-tamil" : ""}`}
          />
        )}
      </div>

      {/* Footer: Word & Character Usage % + Per-Box Translate Button */}
      <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-800/90 space-y-2.5">
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              {wordCount} {wordCount === 1 ? "word" : "words"}
              {meta?.provider && hasText && !isListening
                ? ` · ${meta.provider}`
                : ""}
            </span>
            <span
              className={`font-medium tabular-nums ${
                isOverLimit
                  ? "text-rose-600 dark:text-rose-400 font-semibold"
                  : isNearLimit
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {charCount.toLocaleString()} / {maxChars.toLocaleString()} chars (
              {formattedPct} used)
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`${isTamil ? "Tamil" : "English"} character usage percentage`}
            aria-valuenow={Math.round(clampedPct)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
          >
            <div
              style={{ width: `${clampedPct}%` }}
              className={`h-full rounded-full transition-all duration-300 ${
                isOverLimit
                  ? "bg-rose-500"
                  : isNearLimit
                  ? "bg-amber-500"
                  : "bg-gradient-to-r from-indigo-500 to-sky-500"
              }`}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onTranslate}
          disabled={disabled || isListening || !hasText}
          className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white shadow-md transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${
            isTargetTamil
              ? "bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-600 shadow-indigo-600/20"
              : "bg-gradient-to-r from-sky-600 via-indigo-600 to-violet-600 shadow-sky-600/20"
          }`}
        >
          {isSourceTranslating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Translating...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>
                {isTargetTamil ? "Translate to Tamil" : "Translate to English"}
              </span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
