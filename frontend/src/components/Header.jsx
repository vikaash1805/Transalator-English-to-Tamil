import { Download, Moon, Settings, Sun } from "lucide-react";

export default function Header({
  theme,
  onToggleTheme,
  onOpenSettings,
  canInstall,
  onInstallApp,
}) {
  return (
    <header className="sticky top-0 z-30 safe-top border-b border-slate-200/70 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 text-white shadow-md shadow-indigo-500/25"
          >
            <span className="text-sm font-extrabold tracking-tight">
              A<span className="mx-0.5 opacity-80">→</span>
              <span className="font-tamil">த</span>
            </span>
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white sm:text-lg">
              English to Tamil Translator
            </h1>
            <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
              Natural, accurate Tamil translations for sentences &amp; paragraphs
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {canInstall && (
            <button
              type="button"
              onClick={onInstallApp}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 active:scale-95 sm:text-sm"
            >
              <Download className="h-4 w-4" />
              <span>Install</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            title="Settings"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Settings className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-amber-300 dark:hover:bg-slate-700"
          >
            {theme === "dark" ? (
              <Sun className="h-5 w-5" />
            ) : (
              <Moon className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
