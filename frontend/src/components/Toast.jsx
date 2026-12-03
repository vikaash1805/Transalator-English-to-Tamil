import { AlertCircle, CheckCircle2, Info } from "lucide-react";

const STYLES = {
  success:
    "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/90 dark:text-emerald-100",
  error:
    "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/90 dark:text-rose-100",
  info: "border-indigo-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100",
};

export default function Toast({ toast }) {
  if (!toast) return null;
  const Icon =
    toast.type === "success"
      ? CheckCircle2
      : toast.type === "error"
      ? AlertCircle
      : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 safe-bottom"
    >
      <div
        className={`pointer-events-auto flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-xl backdrop-blur-md animate-fade-in-up ${
          STYLES[toast.type] || STYLES.info
        }`}
      >
        <Icon className="h-5 w-5 shrink-0" />
        <span className="flex-1">{toast.message}</span>
      </div>
    </div>
  );
}
