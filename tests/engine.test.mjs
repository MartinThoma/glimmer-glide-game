import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseLevel } from '../src/js/core/level.js';
import { applyMove, createInitialState } from '../src/js/core/engine.js';

function createLevel(rows) {
  return parseLevel(rows.join('\n'));
}

function playMoves(level, directions) {
  let state = createInitialState(level);
  const allSteps = [];
  for (const direction of directions) {
    const result = applyMove(level, state, direction);
    state = result.state;
    allSteps.push(...result.steps);
  }
  return { state, steps: allSteps };
}

function getIndex(level, x, y) {
  return y * level.width + x;
}

test('Glim slides across ice until a rock stops it', () => {
  const level = createLevel(['#######', '#@...O#', '#.....#', '#######']);
  const { state } = playMoves(level, ['down']);
  assert.equal(state.pos, getIndex(level, 1, 2));
  assert.equal(state.moves, 1);
});

test('A move into an adjacent rock changes nothing and is not counted', () => {
  const level = createLevel(['#####', '#@.O#', '#####']);
  const start = createInitialState(level);
  const result = applyMove(level, start, 'up');
  assert.equal(result.changed, false);
  assert.equal(result.state, start);
  assert.equal(result.steps[0].kind, 'bump');
});

test('Snow stops Glim on the snow tile', () => {
  const level = createLevel(['#######', '#@.:..#', '#....O#', '#######']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(state.pos, getIndex(level, 3, 1));
  assert.ok(steps.some((step) => step.kind === 'stop' && step.tile === 'snow'));
});

test('A spark is collected when Glim slides over it', () => {
  const level = createLevel(['#######', '#@.*..#', '#....O#', '#######']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(state.sparksLeft, 0);
  assert.equal(state.tiles[getIndex(level, 3, 1)], '.');
  assert.deepEqual(
    steps.filter((step) => step.kind === 'collect').map((step) => step.left),
    [0],
  );
});

test('The level is won by stopping on a lantern after collecting every spark', () => {
  const level = createLevel(['######', '#@*.O#', '######']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(state.status, 'won');
  assert.equal(steps.at(-1).kind, 'win');
});

test('A lantern stops Glim but does not win while sparks remain', () => {
  const level = createLevel(['#######', '#@..O.#', '#*....#', '#######']);
  const { state } = playMoves(level, ['right']);
  assert.equal(state.pos, getIndex(level, 4, 1));
  assert.equal(state.status, 'playing');
});

test('Sliding into open water ends the attempt', () => {
  const level = createLevel(['#######', '#@..~O#', '#######']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(state.status, 'fallen');
  assert.equal(steps.at(-1).kind, 'fall');
  const after = applyMove(level, state, 'left');
  assert.equal(after.changed, false);
});

test('Cracked ice turns into water once Glim leaves it', () => {
  const level = createLevel(['#######', '#@=:..#', '#....O#', '#######']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(state.tiles[getIndex(level, 2, 1)], '~');
  assert.ok(steps.some((step) => step.kind === 'break'));
  const back = applyMove(level, state, 'left');
  assert.equal(back.state.status, 'fallen');
});

test('An arrow changes the sliding direction', () => {
  const level = createLevel(['#######', '#@..v.#', '#.....#', '#...O.#', '#######']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(state.pos, getIndex(level, 4, 3));
  assert.ok(steps.some((step) => step.kind === 'turn' && step.dir === 'down'));
});

test('Arrows that form a loop stop Glim instead of spinning forever', () => {
  const level = createLevel(['######', '#@>v.#', '#.^<.#', '#...O#', '######']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(steps.at(-1).kind, 'dizzy');
  assert.equal(state.status, 'playing');
});

test('A portal sends Glim to its partner and keeps the direction', () => {
  const level = createLevel(['########', '#@.1...#', '#......#', '#.1...O#', '########']);
  const { state, steps } = playMoves(level, ['right']);
  assert.ok(steps.some((step) => step.kind === 'teleport'));
  assert.equal(state.pos, getIndex(level, 6, 3));
});

test('A pushed block slides away and Glim stops behind it', () => {
  const level = createLevel(['########', '#@.B...#', '#.....O#', '########']);
  const { state, steps } = playMoves(level, ['right']);
  assert.equal(state.pos, getIndex(level, 2, 1));
  assert.deepEqual(state.blocks, [getIndex(level, 6, 1)]);
  assert.ok(steps.some((step) => step.kind === 'push' && !step.sunk));
});

test('A block pushed into water sinks and freezes the water into ice', () => {
  const level = createLevel(['########', '#@B..~.#', '#.....O#', '########']);
  const { state, steps } = playMoves(level, ['right']);
  const water = getIndex(level, 5, 1);
  assert.equal(state.tiles[water], '.');
  assert.deepEqual(state.blocks, []);
  assert.ok(steps.some((step) => step.kind === 'push' && step.sunk));
});

test('A block against a rock cannot be pushed and the move is not counted', () => {
  const level = createLevel(['######', '#@B###', '#...O#', '######']);
  const result = applyMove(level, createInitialState(level), 'right');
  assert.equal(result.changed, false);
});

test('States that do not change tiles share the tile array', () => {
  const level = createLevel(['#######', '#@....#', '#....O#', '#######']);
  const start = createInitialState(level);
  const { state } = applyMove(level, start, 'right');
  assert.equal(state.tiles, start.tiles);
});

for (const { id, rows, moves, status } of [
  {
    id: 'collect-then-lantern',
    rows: ['#######', '#@.*..#', '#.....#', '#O....#', '#######'],
    moves: ['right', 'down', 'left'],
    status: 'won',
  },
  {
    id: 'win-via-arrow',
    rows: ['#######', '#@.*v.#', '#.....#', '#...O.#', '#######'],
    moves: ['right'],
    status: 'won',
  },
  {
    id: 'win-via-block-bridge',
    rows: ['#######', '#@B~*O#', '#######'],
    moves: ['right', 'right'],
    status: 'won',
  },
  {
    id: 'lantern-before-spark',
    rows: ['#######', '#O..@.#', '#*....#', '#######'],
    moves: ['left'],
    status: 'playing',
  },
]) {
  test(`A scripted sequence ends in the expected status (${id})`, () => {
    const level = createLevel(rows);
    assert.equal(playMoves(level, moves).state.status, status);
  });
}
