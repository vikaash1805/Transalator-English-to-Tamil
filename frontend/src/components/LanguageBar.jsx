import { ArrowLeftRight } from "lucide-react";

const LANG_META = {
  en: { label: "English", native: "EN", isTamil: false },
  ta: { label: "Tamil", native: "தமிழ்", isTamil: true },
};

export default function LanguageBar({ sourceLang, targetLang, onSwap, disabled }) {
  const source = LANG_META[sourceLang] || LANG_META.en;
  const target = LANG_META[targetLang] || LANG_META.ta;

  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/85 p-1.5 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80 sm:mx-auto sm:max-w-lg">
      <div className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-100/80 px-3 py-2.5 text-center dark:bg-slate-800/80">
        <span
          className={`text-sm font-semibold text-slate-800 dark:text-slate-100 ${
            source.isTamil ? "font-tamil" : ""
          }`}
        >
          {source.label}
        </span>
        <span className="rounded-md bg-indigo-100 px-1.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300">
          {source.native}
        </span>
      </div>

      <button
        type="button"
        onClick={onSwap}
        disabled={disabled}
        aria-label="Swap source and target languages"
        title="Swap language (English ↔ Tamil)"
        className="group inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition hover:bg-indigo-100 active:scale-95 disabled:opacity-50 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900/80"
      >
        <ArrowLeftRight className="h-5 w-5 transition-transform duration-200 group-hover:rotate-180" />
      </button>

      <div className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-100/80 px-3 py-2.5 text-center dark:bg-slate-800/80">
        <span
          className={`text-sm font-semibold text-slate-800 dark:text-slate-100 ${
            target.isTamil ? "font-tamil" : ""
          }`}
        >
          {target.label}
        </span>
        <span className="rounded-md bg-sky-100 px-1.5 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-sky-950/80 dark:text-sky-300 font-tamil">
          {target.native}
        </span>
      </div>
    </div>
  );
}
