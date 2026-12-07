const PREFS_KEY = "en_ta_translator_prefs_v1";
const HISTORY_KEY = "en_ta_translator_history_v1";
const DAILY_USAGE_KEY = "en_ta_translator_daily_usage_v1";
export const MAX_HISTORY_ITEMS = 500;
export const DEFAULT_DAILY_REQUEST_LIMIT = 10000;
export const DEFAULT_DAILY_CHAR_LIMIT = 5000000;

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getInitialTheme() {
  try {
    if (
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      return "dark";
    }
  } catch {
    // ignore
  }
  return "light";
}

export const DEFAULT_PREFS = {
  theme: getInitialTheme(),
  fontSize: "md", // sm | md | lg
  speechRate: 1.0,
  autoCopy: false,
};

export function loadPreferences() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      theme: parsed?.theme === "dark" ? "dark" : "light",
      fontSize: ["sm", "md", "lg"].includes(parsed?.fontSize) ? parsed.fontSize : "md",
      speechRate:
        typeof parsed?.speechRate === "number" &&
        parsed.speechRate >= 0.6 &&
        parsed.speechRate <= 1.5
          ? parsed.speechRate
          : 1.0,
      autoCopy: Boolean(parsed?.autoCopy),
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePreferences(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY_ITEMS) : [];
  } catch {
    return [];
  }
}

export function saveHistory(items) {
  try {
    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function appendHistoryItem(existingItems, newEntry) {
  const normalizedSource = newEntry.sourceText.trim();
  const filtered = existingItems.filter(
    (item) =>
      !(
        item.sourceText.trim() === normalizedSource &&
        item.sourceLang === newEntry.sourceLang &&
        item.targetLang === newEntry.targetLang
      )
  );
  const next = [newEntry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  saveHistory(next);
  return next;
}

export function removeHistoryItem(existingItems, id) {
  const next = existingItems.filter((item) => item.id !== id);
  saveHistory(next);
  return next;
}

export function clearHistoryStorage() {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore
  }
  return [];
}

export function loadDailyUsage() {
  const today = getTodayDateString();
  const empty = { date: today, requests: 0, chars: 0, ttsRequests: 0, ttsChars: 0 };
  try {
    const raw = localStorage.getItem(DAILY_USAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.date !== today) {
      localStorage.setItem(DAILY_USAGE_KEY, JSON.stringify(empty));
      return empty;
    }
    return {
      date: today,
      requests: Number.isFinite(parsed.requests) ? Math.max(0, parsed.requests) : 0,
      chars: Number.isFinite(parsed.chars) ? Math.max(0, parsed.chars) : 0,
      ttsRequests: Number.isFinite(parsed.ttsRequests) ? Math.max(0, parsed.ttsRequests) : 0,
      ttsChars: Number.isFinite(parsed.ttsChars) ? Math.max(0, parsed.ttsChars) : 0,
    };
  } catch {
    return empty;
  }
}

export function recordDailyUsage({ chars = 0, ttsChars = 0 } = {}) {
  const current = loadDailyUsage();
  const next = {
    date: current.date,
    requests: current.requests + (chars > 0 ? 1 : 0),
    chars: current.chars + Math.max(0, chars),
    ttsRequests: current.ttsRequests + (ttsChars > 0 ? 1 : 0),
    ttsChars: current.ttsChars + Math.max(0, ttsChars),
  };
  try {
    localStorage.setItem(DAILY_USAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private browsing errors
  }
  return next;
}
