const PREFS_KEY = "en_ta_translator_prefs_v1";
const HISTORY_KEY = "en_ta_translator_history_v1";
const MAX_HISTORY_ITEMS = 500;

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
