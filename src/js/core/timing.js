/**
 * How long Glim's slides take, shared by the game view (animation) and the
 * tests that check whether levels with real-time drift shades can be timed.
 */

/** Duration of a slide over `distance` tiles in milliseconds (normal speed). */
export function getRunDuration(distance) {
  return Math.min(900, 70 + 52 * distance);
}

/** Tiles travelled after `progress` (0..1) of a slide: quick start, soft end. */
export function getRunPosition(progress, distance) {
  return (1 - (1 - progress) ** 2) * distance;
}
