/**
 * Pure game rules. No DOM, no randomness, no time: the same level, state and
 * move always produce the same result. The UI animates the returned `steps`;
 * the solver explores states with the same function, so the rules exist in
 * exactly one place.
 */

import { getTile } from './tiles.js';
import { getNeighborIndex, createPortalMap, countSparks } from './level.js';

/** Hard cap on tiles travelled in a single move (protects against bugs). */
const MAX_STEPS_PER_MOVE = 4000;

export function createInitialState(level) {
  return Object.freeze({
    tiles: Object.freeze(level.tiles.slice()),
    pos: level.start,
    blocks: Object.freeze(level.blocks.slice()),
    sparksLeft: countSparks(level.tiles),
    status: 'playing',
    moves: 0,
  });
}

/**
 * Apply one move. Returns `{ state, steps, changed }`.
 *
 * `steps` is the chronological list of what happened, for animation and sound:
 *   { kind: 'move', from, to }          Glim slides one tile
 *   { kind: 'break', at }               cracked ice behind Glim breaks
 *   { kind: 'collect', at, left }       a spark is collected
 *   { kind: 'turn', at, dir }           an arrow changes the direction
 *   { kind: 'teleport', from, to }      a portal moves Glim
 *   { kind: 'push', from, to, sunk }    a block slides (and maybe sinks)
 *   { kind: 'stop', at, tile }          Glim stops on snow or a lantern
 *   { kind: 'bump', at, dir }           Glim stops in front of something
 *   { kind: 'dizzy', at }               Glim would loop forever and stops
 *   { kind: 'fall', at }                Glim slid into water
 *   { kind: 'win' }                     every spark collected, on a lantern
 *
 * `changed` is false when the move had no effect (it is then not counted).
 */
export function applyMove(level, state, direction, portals = getPortals(level)) {
  if (state.status !== 'playing') {
    return { state, steps: [], changed: false };
  }

  // Copy-on-write: most moves change no tile, so states can share arrays.
  const board = createBoard(state.tiles);
  const getTiles = board.getTiles;
  const blocks = state.blocks.slice();
  const steps = [];
  const seen = new Set();
  let pos = state.pos;
  let dir = direction;
  let sparksLeft = state.sparksLeft;
  let status = 'playing';
  let changed = false;

  for (let guard = 0; guard < MAX_STEPS_PER_MOVE; guard += 1) {
    const loopKey = `${pos}:${dir}`;
    if (seen.has(loopKey)) {
      steps.push({ kind: 'dizzy', at: pos });
      break;
    }
    seen.add(loopKey);

    const next = getNeighborIndex(level, pos, dir);
    if (next < 0 || getTile(getTiles()[next]).solid) {
      steps.push({ kind: 'bump', at: pos, dir });
      break;
    }

    const blockIndex = blocks.indexOf(next);
    if (blockIndex >= 0) {
      const push = pushBlock(level, board, blocks, blockIndex, dir);
      if (push) {
        steps.push(push);
        changed = true;
      } else {
        steps.push({ kind: 'bump', at: pos, dir });
      }
      break;
    }

    if (getTile(getTiles()[pos]).breaksOnLeave) {
      board.set(pos, '~');
      steps.push({ kind: 'break', at: pos });
    }

    steps.push({ kind: 'move', from: pos, to: next });
    pos = next;
    changed = true;

    const tile = getTile(getTiles()[pos]);
    if (tile.deadly) {
      status = 'fallen';
      steps.push({ kind: 'fall', at: pos });
      break;
    }
    if (tile.collectible) {
      board.set(pos, tile.becomes);
      sparksLeft -= 1;
      steps.push({ kind: 'collect', at: pos, left: sparksLeft });
    }
    if (tile.stops) {
      steps.push({ kind: 'stop', at: pos, tile: tile.id });
      break;
    }
    if (tile.redirect) {
      dir = tile.redirect;
      steps.push({ kind: 'turn', at: pos, dir });
      continue;
    }
    if (tile.portal) {
      const partner = portals.get(pos);
      if (partner !== undefined) {
        steps.push({ kind: 'teleport', from: pos, to: partner });
        pos = partner;
      }
    }
  }

  if (status === 'playing' && sparksLeft === 0 && getTile(getTiles()[pos]).goal) {
    status = 'won';
    steps.push({ kind: 'win' });
  }

  if (!changed) {
    return { state, steps, changed: false };
  }

  return {
    state: Object.freeze({
      tiles: board.copied ? Object.freeze(getTiles()) : state.tiles,
      pos,
      blocks: Object.freeze(blocks),
      sparksLeft,
      status,
      moves: state.moves + 1,
    }),
    steps,
    changed: true,
  };
}

/** Portal partners are cached per level object. */
const portalCache = new WeakMap();

export function getPortals(level) {
  let portals = portalCache.get(level);
  if (!portals) {
    portals = createPortalMap(level.tiles);
    portalCache.set(level, portals);
  }
  return portals;
}

/**
 * Slide the block at `blocks[blockIndex]` in `dir`, mutating `board` and
 * `blocks`. Returns a push step, or null when the block cannot move.
 */
function pushBlock(level, board, blocks, blockIndex, dir) {
  const from = blocks[blockIndex];
  let at = from;
  for (let guard = 0; guard < MAX_STEPS_PER_MOVE; guard += 1) {
    const next = getNeighborIndex(level, at, dir);
    if (next < 0 || blocks.includes(next)) break;
    const tile = getTile(board.getTiles()[next]);
    if (tile.blockSinks) {
      board.set(next, '.');
      blocks.splice(blockIndex, 1);
      return { kind: 'push', from, to: next, sunk: true };
    }
    if (!tile.blockPass) break;
    at = next;
    if (tile.stops) break;
  }
  if (at === from) return null;
  blocks[blockIndex] = at;
  return { kind: 'push', from, to: at, sunk: false };
}

/** A tile array that is copied on the first write. */
function createBoard(source) {
  let current = source;
  const board = {
    copied: false,
    getTiles: () => current,
    set(index, symbol) {
      if (!board.copied) {
        current = current.slice();
        board.copied = true;
      }
      current[index] = symbol;
    },
  };
  return board;
}
