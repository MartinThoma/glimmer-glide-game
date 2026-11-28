/**
 * Input for the game board: keyboard (arrows / WASD), swipes and taps.
 * A swipe fires as soon as the finger has travelled far enough, which feels
 * much snappier than waiting for the finger to lift. A tap moves Glim towards
 * the tapped spot (useful for people who cannot swipe precisely).
 */

const KEY_DIRECTIONS = Object.freeze({
  ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left',
  w: 'up', d: 'right', s: 'down', a: 'left',
  W: 'up', D: 'right', S: 'down', A: 'left',
});

const KEY_ACTIONS = Object.freeze({
  z: 'undo', Z: 'undo', u: 'undo', U: 'undo', Backspace: 'undo',
  r: 'restart', R: 'restart',
  h: 'hint', H: 'hint',
  Escape: 'back',
});

const SWIPE_DISTANCE = 26;
const TAP_DISTANCE = 10;

/**
 * Attach input handlers. `handlers` = { handleDirection(dir), handleAction(name),
 * getGlimCenter() → {x, y} | null, isActive() → boolean }.
 * Returns a function that removes all listeners.
 */
export function attachGameInput(surface, handlers) {
  let pointer = null;

  const handleKeyDown = (event) => {
    if (!handlers.isActive() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, dialog[open]')) return;
    const direction = KEY_DIRECTIONS[event.key];
    if (direction) {
      event.preventDefault();
      handlers.handleDirection(direction);
      return;
    }
    const action = KEY_ACTIONS[event.key];
    if (action) {
      event.preventDefault();
      handlers.handleAction(action);
    }
  };

  const handlePointerDown = (event) => {
    if (!handlers.isActive() || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if (event.target instanceof HTMLElement && event.target.closest('button, a')) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, fired: false };
    surface.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event) => {
    if (!pointer || pointer.id !== event.pointerId || pointer.fired) return;
    const direction = getSwipeDirection(event.clientX - pointer.x, event.clientY - pointer.y, SWIPE_DISTANCE);
    if (direction) {
      pointer.fired = true;
      handlers.handleDirection(direction);
    }
  };

  const handlePointerUp = (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const { x, y, fired } = pointer;
    pointer = null;
    if (fired) return;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (Math.hypot(dx, dy) <= TAP_DISTANCE) {
      const center = handlers.getGlimCenter();
      if (!center) return;
      const direction = getSwipeDirection(event.clientX - center.x, event.clientY - center.y, 8);
      if (direction) handlers.handleDirection(direction);
    } else {
      const direction = getSwipeDirection(dx, dy, TAP_DISTANCE);
      if (direction) handlers.handleDirection(direction);
    }
  };

  const handlePointerCancel = () => {
    pointer = null;
  };

  document.addEventListener('keydown', handleKeyDown);
  surface.addEventListener('pointerdown', handlePointerDown);
  surface.addEventListener('pointermove', handlePointerMove);
  surface.addEventListener('pointerup', handlePointerUp);
  surface.addEventListener('pointercancel', handlePointerCancel);

  return () => {
    document.removeEventListener('keydown', handleKeyDown);
    surface.removeEventListener('pointerdown', handlePointerDown);
    surface.removeEventListener('pointermove', handlePointerMove);
    surface.removeEventListener('pointerup', handlePointerUp);
    surface.removeEventListener('pointercancel', handlePointerCancel);
  };
}

/** Dominant direction of a vector, or null when shorter than `minimum`. */
export function getSwipeDirection(dx, dy, minimum) {
  if (Math.hypot(dx, dy) < minimum) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}
