/**
 * Procedural puzzle generator used for the daily puzzle and by
 * tools/generate-levels.mjs to propose level ideas to authors.
 *
 * It builds random boards from a seed, solves them, and keeps the board whose
 * optimal solution is the longest within the requested range. Everything is
 * deterministic for a given seed.
 */

import { createRandom } from './random.js';
import { solveLevel } from './solver.js';
import { validateLevel } from './level.js';

/** Feature sets the daily puzzle rotates through (index = day of week). */
export const DAILY_FEATURES = Object.freeze([
  ['snow'], // Sunday
  ['snow'],
  ['snow', 'cracked'],
  ['snow', 'arrows'],
  ['snow', 'blocks', 'water'],
  ['snow', 'cracked', 'arrows'],
  ['snow', 'portals', 'blocks', 'water'],
]);

/**
 * Generate a level from a seed.
 * Options: width, height, features (list), sparks [min,max], minPar, maxPar,
 * attempts, maxStates.
 */
export function generateLevel(seed, options = {}) {
  const {
    width = 8,
    height = 10,
    features = ['snow'],
    sparks = [2, 4],
    minPar = 6,
    maxPar = 14,
    attempts = 60,
    maxStates = 20000,
  } = options;
  const random = createRandom(String(seed));
  let best = null;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const level = createRandomBoard(random, { width, height, features, sparks });
    if (validateLevel(level).length > 0) continue;
    const solution = solveLevel(level, { maxStates });
    if (!solution.solvable) continue;
    const score = scoreSolution(solution, minPar, maxPar);
    if (!best || score > best.score) {
      best = { level, solution, score };
    }
    if (solution.par >= maxPar - 1 && solution.par <= maxPar) break;
  }
  if (!best) return null;
  return { level: best.level, par: best.solution.par, path: best.solution.path };
}

/** Feature list for a date (YYYY-MM-DD), rotating through the week. */
export function getDailyFeatures(dateText) {
  const [year, month, day] = dateText.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return DAILY_FEATURES[weekday];
}

/** Generate the daily puzzle for a local date string (YYYY-MM-DD). */
export function generateDailyLevel(dateText) {
  const result = generateLevel(`glimmerglide-daily-${dateText}`, {
    features: getDailyFeatures(dateText),
    width: 8,
    height: 10,
  });
  if (result) {
    result.level.id = `daily/${dateText}`;
    result.level.meta = { author: 'Glimmerglide generator' };
  }
  return result;
}

function scoreSolution(solution, minPar, maxPar) {
  const { par } = solution;
  if (par < minPar) return par - 100;
  if (par > maxPar) return maxPar - (par - maxPar) * 2;
  return par;
}

function createRandomBoard(random, { width, height, features, sparks }) {
  const tiles = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const border = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      tiles.push(border ? '#' : '.');
    }
  }
  const interior = [];
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) interior.push(y * width + x);
  }
  const free = new Set(interior);
  const takeFree = () => {
    const list = [...free];
    if (list.length === 0) return -1;
    const index = random.pick(list);
    free.delete(index);
    return index;
  };
  const place = (symbol, count) => {
    for (let i = 0; i < count; i += 1) {
      const index = takeFree();
      if (index >= 0) tiles[index] = symbol;
    }
  };

  const rockCount = Math.round(interior.length * (0.1 + random.getFloat() * 0.1));
  place('#', rockCount);
  if (features.includes('snow')) place(':', random.getInt(0, 3));
  if (features.includes('cracked')) place('=', random.getInt(2, 5));
  if (features.includes('water')) place('~', random.getInt(1, 3));
  if (features.includes('arrows')) {
    for (let i = random.getInt(1, 3); i > 0; i -= 1) place(random.pick(['^', '>', 'v', '<']), 1);
  }
  if (features.includes('portals')) place('1', 2);

  const blocks = [];
  if (features.includes('blocks')) {
    for (let i = random.getInt(1, 2); i > 0; i -= 1) {
      const index = takeFree();
      if (index >= 0) blocks.push(index);
    }
  }
  place('O', 1);
  place('*', random.getInt(sparks[0], sparks[1]));
  const start = takeFree();

  return { id: 'generated', width, height, tiles, start, blocks, meta: {} };
}

const FEATURE_SYMBOLS = Object.freeze({
  cracked: ['='],
  water: ['~'],
  arrows: ['^', '>', 'v', '<'],
  portals: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
});

/**
 * True when every requested feature (except snow) matters for `result`:
 * replacing its tiles with plain ice (or removing the blocks) must make the
 * level unsolvable or change its par.
 */
export function checkFeaturesMatter({ level, par }, featureNames, maxStates = 60000) {
  for (const name of featureNames) {
    if (name === 'blocks') {
      if (level.blocks.length === 0) return false;
      if (checkSolvesWithPar({ ...level, blocks: [] }, par, maxStates)) return false;
      continue;
    }
    const symbols = FEATURE_SYMBOLS[name];
    if (!symbols) continue;
    if (!level.tiles.some((symbol) => symbols.includes(symbol))) return false;
    const tiles = level.tiles.map((symbol) => (symbols.includes(symbol) ? '.' : symbol));
    if (checkSolvesWithPar({ ...level, tiles }, par, maxStates)) return false;
  }
  return true;
}

function checkSolvesWithPar(level, par, maxStates) {
  const solution = solveLevel(level, { maxStates });
  return solution.solvable && solution.par === par;
}
