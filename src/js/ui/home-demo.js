/**
 * The little puzzle that plays itself on the start screen. Pure logic, no DOM:
 * the solver finds the route and the engine reports every tile Glim crosses,
 * so the demo can never show a move the real rules would not allow.
 */

import { parseLevel } from '../core/level.js';
import { solveLevel } from '../core/solver.js';
import { applyMove, createInitialState, getPortals } from '../core/engine.js';
import { DIRECTIONS } from '../core/tiles.js';

// Chosen because its six-move solution turns in every direction, uses the
// lantern as a stop on the way and collects a spark on most slides.
export const DEMO_LEVEL_TEXT = [
  '#########',
  '#.*..#.@#',
  '#.......#',
  '#*.#..#.#',
  '#...O..*#',
  '#########',
].join('\n');

/**
 * Solve the demo level and turn the solution into slides for the animation.
 * Each move lists the tiles Glim passes (`cells`, starting tile first) and the
 * sparks it collects with the position in `cells` where that happens.
 * Returns null if the level cannot be parsed or solved, so a broken edit only hides the
 * demo instead of breaking the start screen.
 */
export function createDemoScript(text = DEMO_LEVEL_TEXT) {
  let level;
  try {
    level = parseLevel(text, 'home-demo');
  } catch {
    return null;
  }
  const { solvable, path } = solveLevel(level, { maxStates: 20000 });
  if (!solvable) return null;
  const portals = getPortals(level);
  let state = createInitialState(level);
  const moves = [];
  for (const direction of path) {
    const { state: next, steps } = applyMove(level, state, direction, portals);
    const cells = [state.pos];
    const collects = [];
    for (const step of steps) {
      if (step.kind === 'move') cells.push(step.to);
      else if (step.kind === 'collect') collects.push({ index: step.at, distance: cells.length - 1 });
    }
    const { dx, dy } = DIRECTIONS[direction];
    moves.push({ direction, dx, dy, cells, collects, won: next.status === 'won' });
    state = next;
  }
  return { level, moves };
}
