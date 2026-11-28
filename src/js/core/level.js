/**
 * Level text format
 *
 *   title.en: Slippery Start        ← optional header lines (key: value)
 *   title.de: Rutschiger Start
 *   hint.en: Glim slides until something stops it.
 *   author: Your Name
 *   ---                             ← separator (required when there is a header)
 *   #######
 *   #@..*O#                         ← the grid, one character per tile
 *   #######
 *
 * See DESIGN.md for the tile legend. Rows may differ in length; short rows are
 * padded with void (' ').
 */

import { TILES, PLACEMENT_SYMBOLS, ENEMY_SYMBOLS, getTile, isKnownSymbol, DIRECTIONS } from './tiles.js';

export const MAX_SIZE = 20;
export const MIN_SIZE = 3;

const HEADER_SEPARATOR = '---';

/**
 * Parse level text into a level object.
 * Throws an Error with a readable message when the text is not a valid level.
 */
export function parseLevel(text, id = 'custom') {
  const normalized = String(text).replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const separatorIndex = lines.findIndex((line) => line.trim() === HEADER_SEPARATOR);
  const headerLines = separatorIndex >= 0 ? lines.slice(0, separatorIndex) : [];
  const gridLines = separatorIndex >= 0 ? lines.slice(separatorIndex + 1) : lines;

  const meta = parseHeader(headerLines);
  const rows = trimEmptyEdgeLines(gridLines).map((line) => line.replace(/\s+$/, ''));
  if (rows.length === 0) {
    throw new Error('The level has no grid.');
  }

  const width = Math.max(...rows.map((row) => row.length));
  const height = rows.length;
  const tiles = [];
  const blocks = [];
  const enemies = [];
  let start = -1;
  let startCount = 0;

  rows.forEach((row, y) => {
    for (let x = 0; x < width; x += 1) {
      const symbol = row[x] ?? ' ';
      const index = y * width + x;
      if (!isKnownSymbol(symbol)) {
        throw new Error(`Unknown tile "${symbol}" at row ${y + 1}, column ${x + 1}.`);
      }
      if (symbol === PLACEMENT_SYMBOLS.start) {
        start = index;
        startCount += 1;
        tiles.push('.');
      } else if (symbol === PLACEMENT_SYMBOLS.block) {
        blocks.push(index);
        tiles.push('.');
      } else if (symbol in ENEMY_SYMBOLS) {
        enemies.push(Object.freeze({ symbol, ...ENEMY_SYMBOLS[symbol], start: index }));
        tiles.push('.');
      } else {
        tiles.push(symbol);
      }
    }
  });

  const level = { id, width, height, tiles, start, blocks, enemies: Object.freeze(enemies), meta };
  const errors = validateLevel(level, { startCount });
  if (errors.length > 0) {
    throw new Error(errors.join(' '));
  }
  return level;
}

/**
 * Return a list of human-readable problems with a level (empty when valid).
 * `startCount` lets the parser report duplicated start tiles.
 */
export function validateLevel(level, { startCount = level.start >= 0 ? 1 : 0 } = {}) {
  const errors = [];
  const { width, height, tiles } = level;
  if (width < MIN_SIZE || height < MIN_SIZE) {
    errors.push(`The level must be at least ${MIN_SIZE}×${MIN_SIZE} tiles.`);
  }
  if (width > MAX_SIZE || height > MAX_SIZE) {
    errors.push(`The level must be at most ${MAX_SIZE}×${MAX_SIZE} tiles.`);
  }
  if (startCount === 0) {
    errors.push('The level needs a start tile (@).');
  } else if (startCount > 1) {
    errors.push('The level must have exactly one start tile (@).');
  }
  if (!tiles.some((symbol) => getTile(symbol).goal)) {
    errors.push('The level needs at least one lantern (O).');
  }
  const portalCounts = new Map();
  for (const symbol of tiles) {
    const tile = getTile(symbol);
    if (tile.portal) {
      portalCounts.set(symbol, (portalCounts.get(symbol) ?? 0) + 1);
    }
  }
  for (const [symbol, count] of portalCounts) {
    if (count !== 2) {
      errors.push(`Portal ${symbol} must appear exactly twice (found ${count}).`);
    }
  }
  return errors;
}

/** Turn a level object back into level text (header + grid). */
export function serializeLevel(level) {
  const header = serializeHeader(level.meta ?? {});
  const grid = getGridRows(level).join('\n');
  return header ? `${header}\n${HEADER_SEPARATOR}\n${grid}\n` : `${grid}\n`;
}

/** Return the grid rows of a level including `@`, `B` and enemy placements. */
export function getGridRows(level) {
  const symbols = level.tiles.slice();
  if (level.start >= 0) symbols[level.start] = PLACEMENT_SYMBOLS.start;
  for (const block of level.blocks) symbols[block] = PLACEMENT_SYMBOLS.block;
  for (const enemy of level.enemies ?? []) symbols[enemy.start] = enemy.symbol;
  const rows = [];
  for (let y = 0; y < level.height; y += 1) {
    rows.push(symbols.slice(y * level.width, (y + 1) * level.width).join('').replace(/\s+$/, ''));
  }
  return rows;
}

/** Index of the neighbouring tile in a direction, or -1 when outside the grid. */
export function getNeighborIndex(level, index, directionName) {
  const direction = DIRECTIONS[directionName];
  const x = (index % level.width) + direction.dx;
  const y = Math.floor(index / level.width) + direction.dy;
  if (x < 0 || y < 0 || x >= level.width || y >= level.height) return -1;
  return y * level.width + x;
}

/** Map of portal index → partner portal index. */
export function createPortalMap(tiles) {
  const byChannel = new Map();
  tiles.forEach((symbol, index) => {
    const tile = getTile(symbol);
    if (tile.portal) {
      const list = byChannel.get(symbol) ?? [];
      list.push(index);
      byChannel.set(symbol, list);
    }
  });
  const partners = new Map();
  for (const [a, b] of byChannel.values()) {
    if (b !== undefined) {
      partners.set(a, b);
      partners.set(b, a);
    }
  }
  return partners;
}

export function countSparks(tiles) {
  return tiles.filter((symbol) => getTile(symbol).collectible).length;
}

/** Pick the title for a language, falling back to English and then to `fallback`. */
export function getLocalizedMeta(meta, key, language, fallback = '') {
  const values = meta?.[key];
  if (!values || typeof values !== 'object') return fallback;
  return values[language] ?? values.en ?? fallback;
}

/** Encode level text for use in a share URL (base64url, UTF-8 safe). */
export function encodeLevelForUrl(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Decode level text from a share URL fragment. Throws on malformed input. */
export function decodeLevelFromUrl(encoded) {
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function parseHeader(lines) {
  const meta = {};
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//')) continue;
    const colon = line.indexOf(':');
    if (colon < 0) {
      throw new Error(`Header line "${line}" must look like "key: value".`);
    }
    const key = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    const dot = key.indexOf('.');
    if (dot >= 0) {
      const group = key.slice(0, dot);
      const language = key.slice(dot + 1);
      meta[group] = { ...(meta[group] ?? {}), [language]: value };
    } else {
      meta[key] = value;
    }
  }
  return meta;
}

function serializeHeader(meta) {
  const lines = [];
  for (const [key, value] of Object.entries(meta)) {
    if (value && typeof value === 'object') {
      for (const [language, text] of Object.entries(value)) {
        lines.push(`${key}.${language}: ${text}`);
      }
    } else if (value !== undefined && value !== '') {
      lines.push(`${key}: ${value}`);
    }
  }
  return lines.join('\n');
}

function trimEmptyEdgeLines(lines) {
  let first = 0;
  let last = lines.length - 1;
  while (first <= last && lines[first].trim() === '') first += 1;
  while (last >= first && lines[last].trim() === '') last -= 1;
  return lines.slice(first, last + 1);
}

export { TILES };
