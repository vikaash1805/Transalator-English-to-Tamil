import { useEffect } from "react";
import { CheckCircle2, Download, Moon, Server, Sun, Volume2, X } from "lucide-react";

const FONT_OPTIONS = [
  { id: "sm", label: "Compact" },
  { id: "md", label: "Standard" },
  { id: "lg", label: "Large" },
];

const SPEECH_RATES = [
  { value: 0.75, label: "0.75x" },
  { value: 1.0, label: "1.0x" },
  { value: 1.25, label: "1.25x" },
];

export default function SettingsModal({
  isOpen,
  onClose,
  prefs,
  onUpdatePrefs,
  health,
  usageSummary,
  tamilVoiceAvailable,
  canInstall,
  onInstallApp,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl sm:p-6 animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5 dark:border-slate-800">
          <h2
            id="settings-modal-title"
            className="text-base font-bold text-slate-900 dark:text-white"
          >
            App Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-5">
          {/* Theme */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Appearance
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdatePrefs({ theme: "light" })}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition ${
                  prefs.theme === "light"
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <Sun className="h-4 w-4" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ theme: "dark" })}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition ${
                  prefs.theme === "dark"
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <Moon className="h-4 w-4" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          {/* Font Size */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Text &amp; Tamil Script Size
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {FONT_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onUpdatePrefs({ fontSize: option.id })}
                  className={`min-h-[42px] rounded-xl border text-xs font-semibold transition sm:text-sm ${
                    prefs.fontSize === option.id
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* Speech Speed */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Speech Playback Speed
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {SPEECH_RATES.map((rate) => (
                <button
                  key={rate.value}
                  type="button"
                  onClick={() => onUpdatePrefs({ speechRate: rate.value })}
                  className={`min-h-[42px] rounded-xl border text-xs font-semibold transition sm:text-sm ${
                    prefs.speechRate === rate.value
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {rate.label}
                </button>
              ))}
            </div>
          </div>

          {/* Auto Copy Toggle */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Auto-copy translation
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Automatically copy Tamil output after translating
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.autoCopy}
              onClick={() => onUpdatePrefs({ autoCopy: !prefs.autoCopy })}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                prefs.autoCopy
                  ? "bg-indigo-600"
                  : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
                  prefs.autoCopy ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* System Diagnostics */}
          <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                <Server className="h-3.5 w-3.5 text-indigo-500" />
                Translation Backend
              </span>
              {health ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Online ({health.provider})
                </span>
              ) : (
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  Connecting / Offline
                </span>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                <Volume2 className="h-3.5 w-3.5 text-sky-500" />
                Tamil Speech
              </span>
              <span
                className={`font-semibold ${
                  tamilVoiceAvailable || health
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {tamilVoiceAvailable
                  ? "Device Voice Ready"
                  : health
                  ? "Cloud Audio Ready"
                  : "Requires Connection"}
              </span>
            </div>

            {usageSummary && (
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Daily Usage Completed
                </span>
                <span className="font-semibold tabular-nums text-indigo-600 dark:text-sky-300">
                  {usageSummary.percentText} ({usageSummary.dailyRequests.toLocaleString()} /{" "}
                  {usageSummary.dailyRequestLimit.toLocaleString()})
                </span>
              </div>
            )}
          </div>

          {canInstall && (
            <button
              type="button"
              onClick={onInstallApp}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 text-sm font-semibold text-white shadow-md transition hover:opacity-95 active:scale-[0.98]"
            >
              <Download className="h-4 w-4" />
              <span>Install App to Home Screen</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
