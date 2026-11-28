import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadLevelPacks } from '../tools/levels-lib.mjs';
import { applyMove, createInitialState } from '../src/js/core/engine.js';
import { getPatrolTrack, getShadePosition, isTouchingShade } from '../src/js/core/enemies.js';
import { getRunDuration, getRunPosition } from '../src/js/core/timing.js';

const TIME_STEP = 0.01; // seconds
const MAX_WAIT = 30; // seconds a player may wait at one spot

/**
 * The solver ignores drift shades (they move in real time), so a level could
 * be solvable on paper but impossible to time. This replays the par route at
 * the game's slide speed: before each move Glim waits on the spot until the
 * slide is safe, and must not be touched while waiting.
 */
function findTimedRoute(level, path) {
  const tracks = level.enemies.filter((enemy) => enemy.kind === 'shade').map((enemy) => getPatrolTrack(level, enemy));
  const getShades = (time) => tracks.map((track) => getShadePosition(level, track, time));
  const toPoint = (index) => ({ x: index % level.width, y: Math.floor(index / level.width) });
  let state = createInitialState(level);
  let time = 0;
  const waits = [];
  for (const direction of path) {
    const { state: next, steps } = applyMove(level, state, direction);
    assert.ok(!steps.some((step) => step.kind === 'teleport' || step.kind === 'push'), 'shade levels use plain slides only');
    const points = [toPoint(state.pos), ...steps.filter((step) => step.kind === 'move').map((step) => toPoint(step.to))];
    const distance = points.length - 1;
    const duration = getRunDuration(distance) / 1000;
    const isSlideSafe = (start) => {
      for (let t = 0; t <= duration; t += TIME_STEP) {
        const position = getRunPosition(t / duration, distance);
        const lower = Math.min(distance - 1, Math.floor(position));
        const fraction = position - lower;
        const glim = {
          x: points[lower].x + (points[lower + 1].x - points[lower].x) * fraction,
          y: points[lower].y + (points[lower + 1].y - points[lower].y) * fraction,
        };
        if (isTouchingShade(getShades(start + t), glim)) return false;
      }
      return true;
    };
    let wait = 0;
    while (!isSlideSafe(time + wait)) {
      wait += TIME_STEP;
      if (wait > MAX_WAIT || isTouchingShade(getShades(time + wait), points[0])) return null;
    }
    waits.push(Number(wait.toFixed(2)));
    time += wait + duration;
    state = next;
  }
  return state.status === 'won' ? waits : null;
}

const { packs } = await loadLevelPacks();
const shadeLevels = packs.flatMap((pack) => pack.levels).filter(({ level }) => level.enemies.some((enemy) => enemy.kind === 'shade'));

test('There are shipped levels with drift shades to check', () => {
  assert.ok(shadeLevels.length > 0);
});

for (const { id, level, solution } of shadeLevels) {
  test(`A level with drift shades can be timed along its par route (${id})`, () => {
    const waits = findTimedRoute(level, solution);
    assert.ok(waits, 'no safe timing found');
  });
}
