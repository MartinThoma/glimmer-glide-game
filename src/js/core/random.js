/**
 * Small deterministic pseudo-random number generator, so that the daily
 * puzzle is the same for every player on every device.
 */

/** Hash a string to a 32-bit unsigned integer (FNV-1a). */
export function hashString(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Create a generator with `getFloat()` (0 ≤ x < 1), `getInt(min, max)`, `pick(list)` and `roll(p)`. */
export function createRandom(seed) {
  let state = (typeof seed === 'string' ? hashString(seed) : seed >>> 0) || 0x9e3779b9;
  const getFloat = () => {
    // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    getFloat,
    getInt: (min, max) => min + Math.floor(getFloat() * (max - min + 1)),
    pick: (list) => list[Math.floor(getFloat() * list.length)],
    roll: (probability) => getFloat() < probability,
  };
}
