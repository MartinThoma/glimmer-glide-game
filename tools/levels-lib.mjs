/**
 * Shared helpers for reading the levels/ directory. Used by the build,
 * by tools/check-levels.mjs and by the tests.
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { parseLevel, getGridRows } from '../src/js/core/level.js';
import { solveLevel } from '../src/js/core/solver.js';

export const LEVELS_DIR = path.resolve(import.meta.dirname, '..', 'levels');
export const REQUIRED_LANGUAGES = ['en', 'de', 'id'];
export const MAX_SOLVER_STATES = 400000;

/**
 * Load every pack and level. Returns { packs, problems } where problems is a
 * list of readable error strings (empty when all levels are valid).
 * With `solve: true` every level is solved and gets `par`.
 */
export async function loadLevelPacks({ solve = true, directory = LEVELS_DIR } = {}) {
  const problems = [];
  const packs = [];
  const entries = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const folder of entries) {
    const packDir = path.join(directory, folder);
    const packId = folder.replace(/^\d+-/, '');
    let packMeta;
    try {
      packMeta = JSON.parse(await readFile(path.join(packDir, 'pack.json'), 'utf8'));
    } catch (error) {
      problems.push(`${folder}/pack.json: ${error.message}`);
      continue;
    }
    for (const language of REQUIRED_LANGUAGES) {
      if (!packMeta.title?.[language]) {
        problems.push(`${folder}/pack.json: missing title.${language}`);
      }
    }
    const files = (await readdir(packDir)).filter((name) => name.endsWith('.txt')).sort();
    const levels = [];
    for (const file of files) {
      const levelId = `${packId}/${file.replace(/^\d+-/, '').replace(/\.txt$/, '')}`;
      const source = path.join(folder, file);
      try {
        const text = await readFile(path.join(packDir, file), 'utf8');
        const level = parseLevel(text, levelId);
        const entry = { id: levelId, source, text, level };
        if (solve) {
          const solution = solveLevel(level, { maxStates: MAX_SOLVER_STATES });
          if (!solution.solvable) {
            problems.push(
              `${source}: ${solution.truncated ? 'the solver gave up (level too large or open)' : 'the level cannot be solved'}`,
            );
            continue;
          }
          entry.par = solution.par;
          entry.solution = solution.path;
          entry.explored = solution.explored;
        }
        levels.push(entry);
      } catch (error) {
        problems.push(`${source}: ${error.message}`);
      }
    }
    const ids = new Set();
    for (const { id, source } of levels) {
      if (ids.has(id)) problems.push(`${source}: duplicate level id ${id}`);
      ids.add(id);
    }
    packs.push({ id: packId, folder, meta: packMeta, levels });
  }
  return { packs, problems };
}

/** Bundle format shipped to the browser (dist/levels.json). */
export function createLevelBundle(packs) {
  return {
    packs: packs.map((pack) => ({
      id: pack.id,
      title: pack.meta.title,
      description: pack.meta.description ?? {},
      levels: pack.levels.map(({ id, level, par }) => ({
        id,
        par,
        meta: level.meta,
        grid: getGridRows(level),
      })),
    })),
  };
}
