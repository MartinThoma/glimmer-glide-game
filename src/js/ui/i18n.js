/**
 * Translations. Locale files live in src/i18n/<code>.json; English is the
 * reference and the fallback for every missing key. To add a language, add a
 * file and its code to LANGUAGES (see CONTRIBUTING.md).
 */

import { getAssetUrl } from './assets.js';

export const LANGUAGES = Object.freeze(['en', 'de', 'id']);
export const DEFAULT_LANGUAGE = 'en';

/** Legacy or alternative codes browsers may report. */
const ALIASES = Object.freeze({ in: 'id' });

let fallbackStrings = {};
let strings = {};
let currentLanguage = DEFAULT_LANGUAGE;

/** Pick the best supported language from a list like navigator.languages. */
export function detectLanguage(preferred = globalThis.navigator?.languages ?? [globalThis.navigator?.language]) {
  for (const tag of preferred) {
    if (!tag) continue;
    const primary = String(tag).toLowerCase().split(/[-_]/)[0];
    const code = ALIASES[primary] ?? primary;
    if (LANGUAGES.includes(code)) return code;
  }
  return DEFAULT_LANGUAGE;
}

/** Load the language (`'auto'` detects it) and apply it to the document. */
export async function loadLanguage(choice = 'auto') {
  const language = choice === 'auto' || !LANGUAGES.includes(choice) ? detectLanguage() : choice;
  if (Object.keys(fallbackStrings).length === 0) {
    fallbackStrings = await fetchStrings(DEFAULT_LANGUAGE);
  }
  strings = language === DEFAULT_LANGUAGE ? fallbackStrings : await fetchStrings(language).catch(() => ({}));
  currentLanguage = language;
  document.documentElement.lang = language;
  return language;
}

export function getLanguage() {
  return currentLanguage;
}

/** Translate a key, replacing {placeholders} with values from `params`. */
export function translate(key, params = {}) {
  const template = strings[key] ?? fallbackStrings[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
}

/** Translate every [data-i18n] text and [data-i18n-label] aria-label in `root`. */
export function applyTranslations(root = document) {
  for (const element of root.querySelectorAll('[data-i18n]')) {
    element.textContent = translate(element.dataset.i18n);
  }
  for (const element of root.querySelectorAll('[data-i18n-label]')) {
    element.setAttribute('aria-label', translate(element.dataset.i18nLabel));
  }
}

/** Native names for the language picker (read from each locale file). */
export async function getLanguageNames() {
  const entries = await Promise.all(
    LANGUAGES.map(async (code) => {
      const data = code === DEFAULT_LANGUAGE ? fallbackStrings : await fetchStrings(code).catch(() => ({}));
      return [code, data['language.name'] ?? code];
    }),
  );
  return Object.fromEntries(entries);
}

async function fetchStrings(language) {
  const response = await fetch(getAssetUrl(`i18n/${language}.json`));
  if (!response.ok) throw new Error(`Missing locale ${language}`);
  return response.json();
}
