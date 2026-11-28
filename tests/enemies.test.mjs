import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseLevel, serializeLevel, encodeLevelForUrl, decodeLevelFromUrl } from '../src/js/core/level.js';
import { applyMove, createInitialState } from '../src/js/core/engine.js';
import { solveLevel } from '../src/js/core/solver.js';
import { getPatrolTrack, getShadePosition, isTouchingShade, SHADE_SPEED } from '../src/js/core/enemies.js';

function createLevel(rows) {
  return parseLevel(rows.join('\n'));
}

function getIndex(level, x, y) {
  return y * level.width + x;
}

function playMoves(level, directions) {
  let state = createInitialState(level);
  const steps = [];
  for (const direction of directions) {
    const result = applyMove(level, state, direction);
    state = result.state;
    steps.push(...result.steps);
  }
  return { state, steps };
}

test('A wisp moves one tile for every tile Glim glides', () => {
  // Glim glides 3 tiles down; the wisp in the top row moves 3 tiles right.
  const level = createLevel(['#########', '#@.w....#', '#.......#', '#.......#', '#......O#', '#########']);
  const { state, steps } = playMoves(level, ['down']);
  assert.equal(steps.filter((step) => step.kind === 'tick').length, 3);
  assert.equal(state.enemies[0].pos, getIndex(level, 6, 1));
  assert.equal(state.status, 'playing');
});

test('A wisp turns around at a rock and patrols back', () => {
  const level = createLevel(['#######', '#@.w#.#', '#.....#', '#.....#', '#.....#', '#....O#', '#######']);
  const { state, steps } = playMoves(level, ['down']);
  // Right is blocked by the rock, so the first tick turns it left; four ticks
  // take it to the left wall and back.
  const ticks = steps.filter((step) => step.kind === 'tick').map((step) => step.moves[0].to);
  assert.deepEqual(ticks, [2, 1, 2, 3].map((x) => getIndex(level, x, 1)));
  assert.equal(state.enemies[0].dir, 'right');
});

test('A wisp snuffs Glim when they end a step on the same tile', () => {
  // The wisp is against the right wall, so it turns and comes towards Glim:
  // after two steps both are on (3,1).
  const level = createLevel(['#######', '#@...w#', '#.....#', '#....O#', '#######']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(state.status, 'snuffed');
  assert.equal(steps.find((step) => step.kind === 'snuff').at, getIndex(level, 3, 1));
});

test('A wisp snuffs Glim when they swap tiles', () => {
  // Glim at x=1 moves right while the wisp at x=2 is boxed against the rock
  // and turns left: they swap tiles.
  const level = createLevel(['######', '#@w#.#', '#....#', '#...O#', '######']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(state.status, 'snuffed');
  assert.equal(steps.find((step) => step.kind === 'snuff').enemy, 0);
});

test('Glim may glide onto the tile a wisp has just left', () => {
  // The wisp moves away from Glim at the same speed; Glim stops on snow.
  const level = createLevel(['#########', '#@w:....#', '#.......#', '#......O#', '#########']);
  const result = applyMove(level, createInitialState(level), 'right');
  assert.equal(result.state.status, 'playing');
});

test('A moth flutters one tile after each move, however long the slide', () => {
  const level = createLevel(['#########', '#@......#', '#.......#', '#.m.....#', '#......O#', '#########']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(steps.filter((step) => step.kind === 'flutter').length, 1);
  assert.equal(state.enemies[0].pos, getIndex(level, 3, 3));
});

test('A moth snuffs Glim when Glim slides onto it', () => {
  const level = createLevel(['#######', '#@.m.#', '#....O#', '#######'].map((row) => row.padEnd(6, '#')));
  const { state } = playMoves(level, ['right']);
  assert.equal(state.status, 'snuffed');
});

test('A moth snuffs Glim when it flutters onto Glim', () => {
  // Glim stops in front of the rock at (3,2); the moth above patrols
  // vertically, starts moving down and lands on Glim.
  const level = createLevel(['######', '#..M.#', '#@..##', '#...O#', '######']);
  const { state } = playMoves(level, ['right']);
  assert.equal(state.pos, getIndex(level, 3, 2));
  assert.equal(state.status, 'snuffed');
});

test('A winning move ends the level before moths move', () => {
  const level = createLevel(['######', '#@..O#', '#..M.#', '######']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(state.status, 'won');
  assert.ok(!steps.some((step) => step.kind === 'flutter'));
});

test('Pushing a stone moves moths but not wisps', () => {
  const level = createLevel(['#########', '#@B.....#', '#.......#', '#w.....m#', '#......O#', '#########']);
  const { state, steps } = playMoves(level, ['right']);
  assert.ok(steps.some((step) => step.kind === 'push'));
  assert.ok(!steps.some((step) => step.kind === 'tick'));
  assert.ok(steps.some((step) => step.kind === 'flutter'));
  assert.equal(state.enemies[0].pos, getIndex(level, 1, 3));
});

test('A pushed stone stops in front of an enemy', () => {
  const level = createLevel(['########', '#@B..W.#', '#......#', '#.....O#', '########']);
  const { state } = playMoves(level, ['right']);
  assert.deepEqual(state.blocks, [getIndex(level, 4, 1)]);
});

test('Enemies float over water and snow', () => {
  const level = createLevel(['#######', '#@....#', '#.....#', '#w~:..#', '#....O#', '#######']);
  const { state } = playMoves(level, ['down']);
  // Three ticks: the wisp crosses water and snow without stopping.
  assert.equal(state.enemies[0].pos, getIndex(level, 4, 3));
});

test('The solver finds a solution that avoids the enemies', () => {
  const level = createLevel(['#######', '#@...#', '#.w...#', '#....O#', '#######'].map((row) => row.padEnd(7, '#')));
  const result = solveLevel(level);
  assert.equal(result.solvable, true);
  let state = createInitialState(level);
  for (const direction of result.path) state = applyMove(level, state, direction).state;
  assert.equal(state.status, 'won');
});

test('Enemy letters survive saving a level and sharing it as a link', () => {
  const text = ['#######', '#@w.m.#', '#W...M#', '#s...S#', '#....O#', '#######'].join('\n');
  const level = parseLevel(text);
  assert.equal(level.enemies.length, 6);
  const again = parseLevel(decodeLevelFromUrl(encodeLevelForUrl(serializeLevel(level))));
  assert.deepEqual(again.enemies, level.enemies);
});

test('A drift shade glides along its track and back in real time', () => {
  const level = createLevel(['#######', '#s...#', '#@...O#', '#######'].map((row) => row.padEnd(7, '#')));
  const track = getPatrolTrack(level, level.enemies[0]);
  assert.equal(track.cells.length, 4);
  // Three tiles to the end, three tiles back.
  const atEnd = getShadePosition(level, track, 3 / SHADE_SPEED);
  assert.deepEqual([atEnd.x, atEnd.y], [4, 1]);
  const halfwayBack = getShadePosition(level, track, 4.5 / SHADE_SPEED);
  assert.deepEqual([halfwayBack.x, halfwayBack.dx], [2.5, -1]);
  const back = getShadePosition(level, track, 6 / SHADE_SPEED);
  assert.deepEqual([back.x, back.y, back.dx], [1, 1, 1]);
});

test('A drift shade has a position at any clock value, also a negative one', () => {
  const level = createLevel(['#######', '#s...##', '#@...O#', '#######']);
  const track = getPatrolTrack(level, level.enemies[0]);
  const position = getShadePosition(level, track, -0.01);
  assert.ok(Number.isFinite(position.x) && Number.isFinite(position.y));
});

for (const { id, glim, touching } of [
  { id: 'same-tile', glim: { x: 2, y: 1 }, touching: true },
  { id: 'half-a-tile-away', glim: { x: 2.5, y: 1 }, touching: true },
  { id: 'neighbouring-tile', glim: { x: 3, y: 1 }, touching: false },
]) {
  test(`A drift shade touches Glim only when they are close (${id})`, () => {
    assert.equal(isTouchingShade([{ x: 2, y: 1 }], glim), touching);
  });
}
