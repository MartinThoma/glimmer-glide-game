import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

import { loadLevelPacks, REQUIRED_LANGUAGES } from '../tools/levels-lib.mjs';
import { addVersionToUrls } from '../tools/versioning.mjs';
import { getStars, formatStars } from '../src/js/core/scoring.js';
import { detectLanguage, LANGUAGES } from '../src/js/ui/i18n.js';
import { getSwipeDirection } from '../src/js/ui/input.js';
import { getRepositoryUrl } from '../src/js/ui/assets.js';
import { getPreviousDate, getTodayText } from '../src/js/ui/storage.js';

const ROOT = path.resolve(import.meta.dirname, '..');

async function readLocale(code) {
  return JSON.parse(await readFile(path.join(ROOT, 'src', 'i18n', `${code}.json`), 'utf8'));
}

test('Every shipped level is valid, solvable and translated', async () => {
  const { packs, problems } = await loadLevelPacks();
  assert.deepEqual(problems, []);
  assert.ok(packs.length >= 1);
  for (const pack of packs) {
    for (const entry of pack.levels) {
      for (const language of REQUIRED_LANGUAGES) {
        if (entry.level.meta.title) {
          assert.ok(entry.level.meta.title[language], `${entry.source} lacks title.${language}`);
        }
        if (entry.level.meta.hint) {
          assert.ok(entry.level.meta.hint[language], `${entry.source} lacks hint.${language}`);
        }
      }
    }
  }
});

test('Every locale has exactly the keys of the English locale', async () => {
  const english = await readLocale('en');
  const files = (await readdir(path.join(ROOT, 'src', 'i18n'))).filter((name) => name.endsWith('.json'));
  assert.deepEqual(files.map((name) => name.replace('.json', '')).sort(), [...LANGUAGES].sort());
  for (const code of LANGUAGES) {
    const locale = await readLocale(code);
    assert.deepEqual(Object.keys(locale).sort(), Object.keys(english).sort(), `locale ${code} differs`);
  }
});

test('Every translation keeps the placeholders of the English text', async () => {
  const english = await readLocale('en');
  const getPlaceholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const code of LANGUAGES) {
    const locale = await readLocale(code);
    for (const [key, text] of Object.entries(english)) {
      assert.deepEqual(getPlaceholders(locale[key]), getPlaceholders(text), `${code}: ${key}`);
    }
  }
});

for (const { id, preferred, expected } of [
  { id: 'german-region', preferred: ['de-AT', 'en'], expected: 'de' },
  { id: 'indonesian', preferred: ['id-ID'], expected: 'id' },
  { id: 'legacy-indonesian-code', preferred: ['in-ID'], expected: 'id' },
  { id: 'unsupported-falls-back-to-english', preferred: ['fr-FR', 'ja'], expected: 'en' },
  { id: 'second-choice-supported', preferred: ['fr-FR', 'de-DE'], expected: 'de' },
  { id: 'empty-list', preferred: [], expected: 'en' },
]) {
  test(`The system language picks the best supported language (${id})`, () => {
    assert.equal(detectLanguage(preferred), expected);
  });
}

for (const { id, moves, par, stars } of [
  { id: 'at-par', moves: 8, par: 8, stars: 3 },
  { id: 'below-par', moves: 7, par: 8, stars: 3 },
  { id: 'within-two-star-margin', moves: 12, par: 8, stars: 2 },
  { id: 'beyond-margin', moves: 13, par: 8, stars: 1 },
  { id: 'short-level-margin-is-two', moves: 5, par: 3, stars: 2 },
  { id: 'unknown-par', moves: 40, par: null, stars: 3 },
]) {
  test(`Stars reward solutions close to par (${id})`, () => {
    assert.equal(getStars(moves, par), stars);
  });
}

test('Star ratings are formatted as filled and empty stars', () => {
  assert.equal(formatStars(2), '★★☆');
});

for (const { id, file, input, output } of [
  { id: 'js-static-import', file: 'a.js', input: "import { x } from './b.js';", output: "import { x } from './b.js?v=7';" },
  { id: 'js-side-effect-import', file: 'a.js', input: "import './b.js';", output: "import './b.js?v=7';" },
  { id: 'js-dynamic-import', file: 'a.js', input: "await import('../c.js')", output: "await import('../c.js?v=7')" },
  { id: 'html-script-and-style', file: 'index.html', input: '<script src="js/main.js"></script><link href="styles.css">', output: '<script src="js/main.js?v=7"></script><link href="styles.css?v=7">' },
  { id: 'html-hash-link-untouched', file: 'index.html', input: '<a href="#/play">', output: '<a href="#/play">' },
  { id: 'html-external-untouched', file: 'index.html', input: '<a href="https://example.org/x.js">', output: '<a href="https://example.org/x.js">' },
  { id: 'manifest-icon', file: 'manifest.webmanifest', input: '{ "src": "icons/a.png" }', output: '{ "src": "icons/a.png?v=7" }' },
  { id: 'css-url', file: 'styles.css', input: 'a { background: url("img/x.png"); }', output: 'a { background: url("img/x.png?v=7"); }' },
]) {
  test(`The build tags internal URLs with the build id (${id})`, () => {
    assert.equal(addVersionToUrls(input, file, '7'), output);
  });
}

for (const { id, dx, dy, expected } of [
  { id: 'right', dx: 40, dy: 5, expected: 'right' },
  { id: 'up', dx: -3, dy: -50, expected: 'up' },
  { id: 'too-short', dx: 4, dy: 4, expected: null },
]) {
  test(`A swipe is read as its dominant direction (${id})`, () => {
    assert.equal(getSwipeDirection(dx, dy, 10), expected);
  });
}

test('The repository link is derived from a GitHub Pages address', () => {
  assert.equal(
    getRepositoryUrl({ hostname: 'someone.github.io', pathname: '/glimmerglide/' }),
    'https://github.com/someone/glimmerglide',
  );
});

test('Daily streak dates step back across month and year boundaries', () => {
  assert.equal(getPreviousDate('2026-03-01'), '2026-02-28');
  assert.equal(getPreviousDate('2027-01-01'), '2026-12-31');
  assert.equal(getTodayText(new Date(2026, 10, 5)), '2026-11-05');
});
