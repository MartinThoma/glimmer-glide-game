/**
 * Progress and settings in localStorage. Storage can be missing or throw
 * (private mode, blocked site data), so every access is guarded and the game
 * keeps working in memory.
 */

const STORAGE_KEY = 'glimmerglide.v1';

const DEFAULT_DATA = Object.freeze({
  settings: { language: 'auto', sound: true, music: false },
  progress: {},
  daily: { results: {}, streak: 0, lastSolved: null },
  editor: null,
  lastLevel: null,
});

let data = loadData();

function loadData() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_DATA);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_DATA),
      ...parsed,
      settings: { ...DEFAULT_DATA.settings, ...parsed.settings },
      daily: { ...DEFAULT_DATA.daily, ...parsed.daily },
    };
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

function saveData() {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked: progress lives on for this session only.
  }
}

export function getSettings() {
  return data.settings;
}

export function updateSettings(changes) {
  data.settings = { ...data.settings, ...changes };
  saveData();
  return data.settings;
}

/** { best, stars } for a level id, or null. */
export function getLevelProgress(levelId) {
  return data.progress[levelId] ?? null;
}

/** Record a finished level; returns { isNewBest }. */
export function recordLevelResult(levelId, moves, stars) {
  const previous = data.progress[levelId];
  const isNewBest = !previous || moves < previous.best;
  data.progress[levelId] = {
    best: previous ? Math.min(previous.best, moves) : moves,
    stars: Math.max(previous?.stars ?? 0, stars),
  };
  saveData();
  return { isNewBest };
}

export function getLastLevel() {
  return data.lastLevel;
}

export function setLastLevel(levelId) {
  data.lastLevel = levelId;
  saveData();
}

export function getDailyRecord() {
  return data.daily;
}

/** Record a solved daily puzzle and update the streak of consecutive days. */
export function recordDailyResult(dateText, moves, stars) {
  const daily = data.daily;
  const previous = daily.results[dateText];
  daily.results[dateText] = {
    best: previous ? Math.min(previous.best, moves) : moves,
    stars: Math.max(previous?.stars ?? 0, stars),
  };
  if (daily.lastSolved !== dateText) {
    daily.streak = daily.lastSolved === getPreviousDate(dateText) ? daily.streak + 1 : 1;
    daily.lastSolved = dateText;
  }
  // Keep the record small: only the last 60 days.
  const dates = Object.keys(daily.results).sort();
  for (const old of dates.slice(0, Math.max(0, dates.length - 60))) delete daily.results[old];
  saveData();
}

/** Streak that is still alive today (solved today or yesterday). */
export function getCurrentStreak(todayText) {
  const { lastSolved, streak } = data.daily;
  return lastSolved === todayText || lastSolved === getPreviousDate(todayText) ? streak : 0;
}

export function getEditorDraft() {
  return data.editor;
}

export function setEditorDraft(text) {
  data.editor = text;
  saveData();
}

export function resetProgress() {
  data = { ...structuredClone(DEFAULT_DATA), settings: data.settings };
  saveData();
}

export function getPreviousDate(dateText) {
  const [year, month, day] = dateText.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day - 1));
  return date.toISOString().slice(0, 10);
}

/** Local calendar date as YYYY-MM-DD. */
export function getTodayText(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
