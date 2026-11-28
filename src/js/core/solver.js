/**
 * Breadth-first solver. Finds the minimum number of moves ("par") for a level,
 * or proves that no solution exists within the state budget.
 *
 * It is used by the build (every level must be solvable; par is stored in the
 * bundle), by the daily puzzle generator, by the editor and by the in-game hint.
 */

import { applyMove, createInitialState, getPortals } from './engine.js';
import { DIRECTION_NAMES, getTile } from './tiles.js';

export const DEFAULT_MAX_STATES = 250000;

/**
 * Solve from `state` (defaults to the level's start).
 * Returns { solvable, par, path, explored, truncated }.
 *   path       list of directions of one optimal solution
 *   truncated  true when the search stopped at `maxStates` without an answer
 */
export function solveLevel(level, { state = createInitialState(level), maxStates = DEFAULT_MAX_STATES } = {}) {
  const portals = getPortals(level);
  const dynamicIndices = getDynamicIndices(level);
  const startKey = createStateKey(state, dynamicIndices);
  const visited = new Set([startKey]);
  // Parallel arrays keep memory low for large searches.
  const states = [state];
  const parents = [-1];
  const moves = [null];

  for (let head = 0; head < states.length; head += 1) {
    const current = states[head];
    for (const direction of DIRECTION_NAMES) {
      const result = applyMove(level, current, direction, portals);
      if (!result.changed || result.state.status === 'fallen' || result.state.status === 'snuffed') continue;
      const key = createStateKey(result.state, dynamicIndices);
      if (visited.has(key)) continue;
      visited.add(key);
      states.push(result.state);
      parents.push(head);
      moves.push(direction);
      if (result.state.status === 'won') {
        const path = buildPath(parents, moves, states.length - 1);
        return { solvable: true, par: path.length, path, explored: visited.size, truncated: false };
      }
      if (visited.size >= maxStates) {
        return { solvable: false, par: null, path: [], explored: visited.size, truncated: true };
      }
    }
  }
  return { solvable: false, par: null, path: [], explored: visited.size, truncated: false };
}

/** Indices whose tile can change during play (sparks, cracked ice, water). */
export function getDynamicIndices(level) {
  const indices = [];
  level.tiles.forEach((symbol, index) => {
    if (getTile(symbol).dynamic) indices.push(index);
  });
  return indices;
}

function createStateKey(state, dynamicIndices) {
  let key = `${state.pos}|`;
  for (const index of dynamicIndices) key += state.tiles[index];
  if (state.blocks.length > 0) {
    key += `|${state.blocks.slice().sort((a, b) => a - b).join(',')}`;
  }
  // Position and heading: a patrol passes each tile twice, once each way.
  for (const enemy of state.enemies ?? []) key += `|${enemy.pos}${enemy.dir[0]}`;
  return key;
}

function buildPath(parents, moves, index) {
  const path = [];
  for (let at = index; parents[at] !== -1; at = parents[at]) path.push(moves[at]);
  return path.reverse();
}
