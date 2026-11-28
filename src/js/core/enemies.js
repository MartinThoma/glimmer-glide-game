/**
 * Enemies: small cold creatures that snuff Glim's light on contact. Pure
 * logic (no DOM, no clock): the engine moves the turn-based kinds, and the
 * game view feeds a clock to the real-time kind.
 *
 * Every kind patrols in a straight line and turns around when it cannot go
 * on. Each kind has its own sense of time:
 *   wisp   moves one tile for every tile Glim glides (engine, solver).
 *   moth   flutters one tile after each of Glim's moves (engine, solver).
 *   shade  glides on its own in real time (game view only; the solver
 *          ignores it, so its levels must be checked for timing separately).
 */

import { getTile, ENEMY_SYMBOLS } from './tiles.js';
import { getNeighborIndex as getNeighbor } from './level.js';

/** Tiles per second a drift shade glides. */
export const SHADE_SPEED = 1.5;
/** Distance in tiles at which a shade touches Glim. */
export const SHADE_REACH = 0.62;

const OPPOSITE = Object.freeze({ up: 'down', down: 'up', left: 'right', right: 'left' });

export function getEnemyInfo(symbol) {
  return ENEMY_SYMBOLS[symbol] ?? null;
}

export function isTurnBased(enemy) {
  return enemy.kind === 'wisp' || enemy.kind === 'moth';
}

/** First direction of a patrol: right for horizontal, down for vertical. */
export function getInitialDirection(enemy) {
  return enemy.axis === 'horizontal' ? 'right' : 'down';
}

function canEnemyEnter(level, tiles, blocks, index) {
  return index >= 0 && !getTile(tiles[index]).solid && !blocks.includes(index);
}

/**
 * One patrol step: go on in `dir`, or turn around when the way is blocked by
 * a solid tile, a stone or the edge. Enemies float, so water, snow, arrows
 * and gates do not stop them. Returns { pos, dir } (unchanged if boxed in).
 */
export function getEnemyStep(level, tiles, blocks, pos, dir) {
  for (const candidate of [dir, OPPOSITE[dir]]) {
    const next = getNeighbor(level, pos, candidate);
    if (canEnemyEnter(level, tiles, blocks, next)) return { pos: next, dir: candidate };
  }
  return { pos, dir };
}

/**
 * The cells a patrol can cover on the level's fixed tiles, in order along its
 * axis (left to right or top to bottom), and where the enemy starts in it.
 */
export function getPatrolTrack(level, enemy) {
  const [back, forward] = enemy.axis === 'horizontal' ? ['left', 'right'] : ['up', 'down'];
  let first = enemy.start;
  for (;;) {
    const next = getNeighbor(level, first, back);
    if (next < 0 || getTile(level.tiles[next]).solid) break;
    first = next;
  }
  const cells = [first];
  for (;;) {
    const next = getNeighbor(level, cells[cells.length - 1], forward);
    if (next < 0 || getTile(level.tiles[next]).solid) break;
    cells.push(next);
  }
  return { cells, startOffset: cells.indexOf(enemy.start), axis: enemy.axis };
}

/**
 * Position of a drift shade after `time` seconds, in cell coordinates
 * (x, y as floats) plus its heading (dx, dy). It glides to the end of its
 * track and back, starting towards the right or downwards.
 */
export function getShadePosition(level, track, time) {
  const length = track.cells.length - 1;
  const toPoint = (offset) => {
    const lower = Math.min(length, Math.floor(offset));
    const upper = Math.min(length, lower + 1);
    const fraction = offset - lower;
    const a = track.cells[lower];
    const b = track.cells[upper];
    return {
      x: (a % level.width) + ((b % level.width) - (a % level.width)) * fraction,
      y: Math.floor(a / level.width) + (Math.floor(b / level.width) - Math.floor(a / level.width)) * fraction,
    };
  };
  if (length === 0) return { ...toPoint(0), dx: 0, dy: 0 };
  const period = length * 2;
  // Positive modulo, so any time value (even a negative one) gives a position.
  const travelled = (((track.startOffset + time * SHADE_SPEED) % period) + period) % period;
  const forward = travelled <= length;
  const offset = forward ? travelled : period - travelled;
  const sign = forward ? 1 : -1;
  return {
    ...toPoint(offset),
    dx: track.axis === 'horizontal' ? sign : 0,
    dy: track.axis === 'vertical' ? sign : 0,
  };
}

/** True when any shade position is within reach of Glim's position. */
export function isTouchingShade(shades, glim) {
  return shades.some((shade) => Math.hypot(shade.x - glim.x, shade.y - glim.y) < SHADE_REACH);
}
