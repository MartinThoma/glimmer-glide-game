#!/usr/bin/env node
/**
 * Validate and solve every level, then print a table with par values.
 *
 *   node tools/check-levels.mjs            # all levels
 *   node tools/check-levels.mjs --solution # also print one optimal solution
 *
 * Exits with status 1 when any level is invalid or unsolvable.
 */

import { loadLevelPacks } from './levels-lib.mjs';

const showSolution = process.argv.includes('--solution');
const { packs, problems } = await loadLevelPacks();

const ARROWS = { up: '↑', right: '→', down: '↓', left: '←' };

for (const pack of packs) {
  console.log(`\n${pack.folder}  (${pack.meta.title.en})`);
  for (const entry of pack.levels) {
    const size = `${entry.level.width}×${entry.level.height}`;
    const solution = showSolution ? `  ${entry.solution.map((d) => ARROWS[d]).join('')}` : '';
    console.log(
      `  ${entry.source.padEnd(44)} ${size.padStart(6)}  par ${String(entry.par).padStart(2)}  states ${String(entry.explored).padStart(7)}${solution}`,
    );
  }
}

if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  ✖ ${problem}`);
  process.exit(1);
}
const total = packs.reduce((sum, pack) => sum + pack.levels.length, 0);
console.log(`\n✔ ${total} levels in ${packs.length} packs are valid and solvable.`);
