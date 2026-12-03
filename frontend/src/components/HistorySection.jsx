import { useMemo, useState } from "react";
import { Copy, History, Search, Trash2, X } from "lucide-react";

function formatRelativeTime(timestamp) {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export default function HistorySection({
  items,
  onSelect,
  onCopyItem,
  onDeleteItem,
  onClearHistory,
}) {
  const [query, setQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.sourceText.toLowerCase().includes(q) ||
        item.translatedText.toLowerCase().includes(q)
    );
  }, [items, query]);

  const handleConfirmClear = () => {
    onClearHistory();
    setConfirmClear(false);
    setQuery("");
  };

  return (
    <section
      aria-label="Translation history"
      className="rounded-2xl border border-slate-200/80 bg-white/85 p-4 shadow-lg shadow-slate-900/5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-black/30 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-400">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white sm:text-base">
              Translation History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {items.length} {items.length === 1 ? "saved entry" : "saved entries"}
            </p>
          </div>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2">
            {confirmClear ? (
              <div className="flex items-center gap-1.5 rounded-xl bg-rose-50 p-1 dark:bg-rose-950/50">
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="min-h-[36px] rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white transition hover:bg-rose-700 active:scale-95"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200/80 bg-rose-50/70 px-3 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 active:scale-95 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear History</span>
              </button>
            )}
          </div>
        )}
      </div>

      {items.length > 3 && (
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search saved English or Tamil translations..."
            aria-label="Search translation history"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2.5 pl-9 pr-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-800">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            No translations yet
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            Your recent English to Tamil translations will appear here automatically.
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <p className="mt-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
          No matching entries found for &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {filteredItems.map((item) => (
            <li
              key={item.id}
              className="group flex items-stretch justify-between gap-2 rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 transition hover:border-indigo-300 hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-indigo-700/70 dark:hover:bg-slate-800/80"
            >
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="min-w-0 flex-1 text-left focus:outline-none"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-indigo-100/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    {item.sourceLang.toUpperCase()} → {item.targetLang.toUpperCase()}
                  </span>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    {formatRelativeTime(item.timestamp)}
                  </span>
                </div>
                <p
                  lang={item.sourceLang}
                  className={`mt-1.5 line-clamp-2 text-sm text-slate-700 dark:text-slate-200 ${
                    item.sourceLang === "ta" ? "font-tamil" : ""
                  }`}
                >
                  {item.sourceText}
                </p>
                <p
                  lang={item.targetLang}
                  className={`mt-1 line-clamp-2 text-sm font-medium text-indigo-700 dark:text-sky-300 ${
                    item.targetLang === "ta" ? "font-tamil" : ""
                  }`}
                >
                  {item.translatedText}
                </p>
              </button>

              <div className="flex shrink-0 flex-col items-center justify-center gap-1">
                <button
                  type="button"
                  onClick={() => onCopyItem(item.translatedText)}
                  aria-label="Copy saved translation"
                  title="Copy translation"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600 active:scale-95 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-indigo-300"
                >
                  <Copy className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  aria-label="Delete history entry"
                  title="Delete entry"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-95 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
