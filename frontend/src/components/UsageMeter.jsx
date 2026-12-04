import { Activity } from "lucide-react";

function formatPercent(pct) {
  if (!Number.isFinite(pct) || pct <= 0) return "0%";
  if (pct >= 100) return "100%";
  return pct < 10 ? `${pct.toFixed(1)}%` : `${pct.toFixed(1)}%`;
}

function getBarColor(pct) {
  if (pct >= 95) return "bg-rose-500";
  if (pct >= 75) return "bg-amber-500";
  return "bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-500";
}

function MeterCard({ label, detail, pct }) {
  const safePct = Math.min(100, Math.max(0, pct));
  return (
    <div className="rounded-xl border border-slate-200/70 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-slate-800/45">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {label}
        </span>
        <span className="text-xs font-bold tabular-nums text-indigo-600 dark:text-sky-300">
          {formatPercent(safePct)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(safePct)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/80"
      >
        <div
          style={{ width: `${safePct}%` }}
          className={`h-full rounded-full transition-all duration-300 ${getBarColor(
            safePct
          )}`}
        />
      </div>
      <p className="mt-1.5 truncate text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
        {detail}
      </p>
    </div>
  );
}

export default function UsageMeter({
  inputChars,
  maxChars,
  dailyRequests,
  dailyRequestLimit,
  dailyChars,
  dailyCharLimit,
  historyCount,
  maxHistory,
}) {
  const inputPct = maxChars > 0 ? (inputChars / maxChars) * 100 : 0;
  const reqPct = dailyRequestLimit > 0 ? (dailyRequests / dailyRequestLimit) * 100 : 0;
  const charPct = dailyCharLimit > 0 ? (dailyChars / dailyCharLimit) * 100 : 0;
  const dailyPct = Math.min(100, Math.max(reqPct, charPct));
  const historyPct = maxHistory > 0 ? (historyCount / maxHistory) * 100 : 0;

  return (
    <section
      aria-label="Usage progress"
      className="rounded-2xl border border-slate-200/80 bg-white/85 p-4 shadow-lg shadow-slate-900/5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80 dark:shadow-black/30 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-400">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Usage Progress
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live percentage of capacity completed
            </p>
          </div>
        </div>

        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold tabular-nums text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300">
          {formatPercent(dailyPct)} daily usage completed
        </span>
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <MeterCard
          label="Current Input"
          pct={inputPct}
          detail={`${inputChars.toLocaleString()} / ${maxChars.toLocaleString()} chars`}
        />
        <MeterCard
          label="Daily Quota Used"
          pct={dailyPct}
          detail={`${dailyRequests.toLocaleString()} / ${dailyRequestLimit.toLocaleString()} runs · ${dailyChars.toLocaleString()} chars`}
        />
        <MeterCard
          label="Saved History"
          pct={historyPct}
          detail={`${historyCount.toLocaleString()} / ${maxHistory.toLocaleString()} entries`}
        />
      </div>
    </section>
  );
}
