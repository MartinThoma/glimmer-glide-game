import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseLevel } from '../src/js/core/level.js';
import { applyMove, createInitialState } from '../src/js/core/engine.js';
import { solveLevel } from '../src/js/core/solver.js';
import { generateLevel, generateDailyLevel, getDailyFeatures } from '../src/js/core/generator.js';
import { createRandom } from '../src/js/core/random.js';

function replayPath(level, path) {
  let state = createInitialState(level);
  for (const direction of path) state = applyMove(level, state, direction).state;
  return state;
}

test('The solver finds the minimum number of moves', () => {
  const level = parseLevel(['#######', '#@...*#', '#.....#', '#O....#', '#######'].join('\n'));
  const solution = solveLevel(level);
  assert.equal(solution.solvable, true);
  assert.equal(solution.par, 3);
  assert.equal(replayPath(level, solution.path).status, 'won');
});

test('The solver reports a level without solution as unsolvable', () => {
  const level = parseLevel(['#######', '#@.#*.#', '#..#..#', '#O.#..#', '#######'].join('\n'));
  const solution = solveLevel(level);
  assert.equal(solution.solvable, false);
  assert.equal(solution.truncated, false);
});

test('The solver can continue from a mid-game state for hints', () => {
  const level = parseLevel(['#######', '#@...*#', '#.....#', '#O....#', '#######'].join('\n'));
  const midway = applyMove(level, createInitialState(level), 'right').state;
  const solution = solveLevel(level, { state: midway });
  assert.equal(solution.par, 2);
});

test('The solver stops at the state budget and says so', () => {
  const level = parseLevel(
    ['#########', '#@......#', '#.:.:.:.#', '#.......#', '#.:.:.:.#', '#O.....*#', '#########'].join('\n'),
  );
  const solution = solveLevel(level, { maxStates: 3 });
  assert.equal(solution.truncated, true);
  assert.equal(solution.solvable, false);
});

test('The seeded random generator repeats exactly for the same seed', () => {
  const a = createRandom('seed');
  const b = createRandom('seed');
  const sequenceA = Array.from({ length: 5 }, () => a.getFloat());
  const sequenceB = Array.from({ length: 5 }, () => b.getFloat());
  assert.deepEqual(sequenceA, sequenceB);
  assert.notDeepEqual(sequenceA, Array.from({ length: 5 }, () => createRandom('other').getFloat()));
});

test('The daily puzzle is identical for the same date and solvable at its par', () => {
  const first = generateDailyLevel('2026-11-28');
  const second = generateDailyLevel('2026-11-28');
  assert.deepEqual(first.level.tiles, second.level.tiles);
  assert.equal(first.level.id, 'daily/2026-11-28');
  assert.equal(replayPath(first.level, first.path).status, 'won');
  assert.equal(first.path.length, first.par);
});

test('Daily features rotate with the weekday', () => {
  assert.deepEqual(getDailyFeatures('2026-11-29'), ['snow']); // a Sunday
  assert.ok(getDailyFeatures('2026-12-05').includes('portals')); // a Saturday
});

test('Generated levels respect the requested par range when possible', () => {
  const result = generateLevel('range-check', { minPar: 4, maxPar: 8 });
  assert.ok(result.par >= 4 && result.par <= 8, `par was ${result.par}`);
});
