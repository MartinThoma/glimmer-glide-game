/**
 * Tile registry.
 *
 * Every tile a level can contain is described here once, as data. The engine
 * (engine.js), the solver (solver.js), the renderer (ui/renderer.js) and the
 * editor (ui/editor.js) all read their behaviour from these flags, so a new
 * tile usually means: one entry here, one draw function in the renderer,
 * one translated name in src/i18n/*.json and one engine test.
 *
 * Flags
 *   solid          Glim and blocks bump into it and stop in front of it.
 *   stops          Glim (and blocks) stop *on* this tile.
 *   deadly         Glim falls in and the attempt is over (undo still works).
 *   collectible    Picked up when Glim slides over it; turns into `becomes`.
 *   goal           Finishing tile once every spark has been collected.
 *   breaksOnLeave  Turns into water after Glim leaves it.
 *   redirect       Changes Glim's sliding direction to this direction.
 *   portal         Teleports Glim to the other portal with the same symbol.
 *   blockPass      A pushed block can slide over it.
 *   blockSinks     A pushed block sinks here and freezes it into plain ice.
 *   dynamic        The tile can change during play (used by the solver).
 */

export const DIRECTIONS = Object.freeze({
  up: Object.freeze({ dx: 0, dy: -1, index: 0 }),
  right: Object.freeze({ dx: 1, dy: 0, index: 1 }),
  down: Object.freeze({ dx: 0, dy: 1, index: 2 }),
  left: Object.freeze({ dx: -1, dy: 0, index: 3 }),
});

export const DIRECTION_NAMES = Object.freeze(['up', 'right', 'down', 'left']);

const PORTAL_SYMBOLS = '123456789';

const BASE_TILES = {
  ' ': { id: 'void', solid: true },
  '#': { id: 'rock', solid: true },
  '.': { id: 'ice', blockPass: true },
  ':': { id: 'snow', stops: true, blockPass: true },
  '~': { id: 'water', deadly: true, blockSinks: true, dynamic: true },
  '=': { id: 'cracked', breaksOnLeave: true, blockPass: true, dynamic: true },
  '*': { id: 'spark', collectible: true, becomes: '.', dynamic: true },
  O: { id: 'lantern', stops: true, goal: true },
  '^': { id: 'arrow-up', redirect: 'up' },
  '>': { id: 'arrow-right', redirect: 'right' },
  v: { id: 'arrow-down', redirect: 'down' },
  '<': { id: 'arrow-left', redirect: 'left' },
};

for (const symbol of PORTAL_SYMBOLS) {
  BASE_TILES[symbol] = { id: 'portal', portal: true, channel: Number(symbol) };
}

/** Symbol → frozen tile definition. */
export const TILES = Object.freeze(
  Object.fromEntries(
    Object.entries(BASE_TILES).map(([symbol, tile]) => [symbol, Object.freeze({ symbol, ...tile })]),
  ),
);

/**
 * Symbols that only appear in level files and are replaced while parsing:
 * `@` is Glim's start (on ice) and `B` is a pushable block (on ice).
 */
export const PLACEMENT_SYMBOLS = Object.freeze({ start: '@', block: 'B' });

/**
 * Enemies also stand on ice in level files (see core/enemies.js). Lowercase
 * letters patrol left and right, uppercase letters up and down.
 */
export const ENEMY_SYMBOLS = Object.freeze({
  w: Object.freeze({ kind: 'wisp', axis: 'horizontal' }),
  W: Object.freeze({ kind: 'wisp', axis: 'vertical' }),
  m: Object.freeze({ kind: 'moth', axis: 'horizontal' }),
  M: Object.freeze({ kind: 'moth', axis: 'vertical' }),
  s: Object.freeze({ kind: 'shade', axis: 'horizontal' }),
  S: Object.freeze({ kind: 'shade', axis: 'vertical' }),
});

/** Order in which the editor palette offers tiles. */
export const PALETTE = Object.freeze([
  '.', '#', ':', '*', 'O', '@', '=', '~', 'B', '^', '>', 'v', '<', '1', '2', '3', 'w', 'W', 'm', 'M', 's', 'S', ' ',
]);

/**
 * Return the tile definition for a symbol. Unknown symbols are treated as rock
 * so that a broken level can never crash the engine.
 */
export function getTile(symbol) {
  return TILES[symbol] ?? TILES['#'];
}

export function isKnownSymbol(symbol) {
  return symbol in TILES || symbol === PLACEMENT_SYMBOLS.start || symbol === PLACEMENT_SYMBOLS.block || symbol in ENEMY_SYMBOLS;
}
