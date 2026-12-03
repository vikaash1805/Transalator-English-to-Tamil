import { ClipboardPaste, Loader2, Square, Volume2, X } from "lucide-react";

const FONT_SIZE_CLASSES = {
  sm: "text-sm sm:text-base",
  md: "text-base sm:text-lg",
  lg: "text-lg sm:text-xl",
};

export default function InputPanel({
  value,
  onChange,
  onPaste,
  onClearInput,
  onSpeak,
  isSpeaking,
  isSpeechLoading,
  sourceLang,
  maxChars,
  fontSize = "md",
  onTranslateShortcut,
  disabled,
}) {
  const charCount = value.length;
  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0;
  const isNearLimit = charCount >= maxChars * 0.9;
  const isOverLimit = charCount > maxChars;
  const isTamil = sourceLang === "ta";

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      onTranslateShortcut?.();
    }
  };

  return (
    <section
      aria-label="Source text input"
      className="flex flex-col rounded-2xl border border-slate-200/80 bg-white/90 shadow-lg shadow-slate-900/5 backdrop-blur-md transition dark:border-slate-800 dark:bg-slate-900/85 dark:shadow-black/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800/90">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            {isTamil ? "Tamil Input (தமிழ்)" : "English Input"}
          </span>
          <span className="hidden text-[11px] text-slate-400 dark:text-slate-500 xl:inline">
            · Ctrl+Enter to translate
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPaste}
            disabled={disabled}
            title="Paste from clipboard"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 active:scale-95 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ClipboardPaste className="h-4 w-4 text-indigo-500" />
            <span>Paste</span>
          </button>

          <button
            type="button"
            onClick={onSpeak}
            disabled={!value.trim()}
            aria-label={
              isSpeechLoading
                ? "Stop loading audio"
                : isSpeaking
                ? "Stop speaking input"
                : "Listen to input text"
            }
            title={
              isSpeechLoading
                ? "Loading audio..."
                : isSpeaking
                ? "Stop audio"
                : "Listen"
            }
            className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition active:scale-95 disabled:opacity-40 ${
              isSpeaking || isSpeechLoading
                ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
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
                <span className="hidden sm:inline">Listen</span>
              </>
            )}
          </button>

          {value.length > 0 && (
            <button
              type="button"
              onClick={onClearInput}
              aria-label="Clear input text"
              title="Clear input"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 active:scale-95 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="p-4">
        <textarea
          id="source-text-input"
          lang={sourceLang}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={6}
          placeholder={
            isTamil
              ? "மொழிபெயர்க்க வேண்டிய தமிழ் உரையை இங்கே தட்டச்சு செய்யவும் அல்லது ஒட்டவும்..."
              : "Type or paste English sentences or paragraphs here..."
          }
          className={`custom-scrollbar w-full min-h-[168px] sm:min-h-[210px] resize-y bg-transparent leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500 ${
            FONT_SIZE_CLASSES[fontSize] || FONT_SIZE_CLASSES.md
          } ${isTamil ? "font-tamil" : ""}`}
        />
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-xs dark:border-slate-800/90">
        <span className="text-slate-500 dark:text-slate-400">
          {wordCount} {wordCount === 1 ? "word" : "words"}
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
          {charCount.toLocaleString()} / {maxChars.toLocaleString()} chars
        </span>
      </div>
    </section>
  );
}
