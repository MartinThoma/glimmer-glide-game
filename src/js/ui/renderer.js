/**
 * Draws a level onto a canvas. Knows nothing about rules or input: the game
 * view (game-view.js) and the editor pass it a plain "view" object.
 *
 * view = {
 *   tiles,                         symbols per cell (current display state)
 *   blocks: [{ x, y, sink }],      stone positions in cell units (floats)
 *   glim: { x, y, dx, dy, squash, alpha, scale, happy } | null
 *   lit,                           all sparks collected (lanterns glow)
 *   particles: [{ x, y, size, color, alpha }],
 *   hint: 'up' | 'right' | 'down' | 'left' | null,
 *   cursor: index | -1,            editor highlight
 * }
 */

import { drawGround, drawObject, drawGlim, drawStone } from './tile-art.js';

const MAX_TILE_SIZE = 76;

export function createBoardRenderer(canvas) {
  const context = canvas.getContext('2d');
  let level = null;
  let tileSize = 32;
  let pixelRatio = 1;

  function setLevel(nextLevel) {
    level = nextLevel;
    resize();
  }

  /** Fit the board into the canvas' parent element. */
  function resize() {
    if (!level) return;
    const parent = canvas.parentElement;
    const style = getComputedStyle(parent);
    const availableWidth = parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const availableHeight = parent.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    tileSize = Math.max(
      12,
      Math.floor(Math.min(availableWidth / level.width, availableHeight / level.height, MAX_TILE_SIZE)),
    );
    pixelRatio = Math.min(globalThis.devicePixelRatio || 1, 3);
    const width = tileSize * level.width;
    const height = tileSize * level.height;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
  }

  function render(view, time) {
    if (!level) return;
    const size = tileSize;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, level.width * size, level.height * size);

    // Ground layer first, so glows from objects can overlap neighbours.
    view.tiles.forEach((symbol, index) => {
      const x = (index % level.width) * size;
      const y = Math.floor(index / level.width) * size;
      drawGround(context, symbol, x, y, size, index, time, { edge: isEdge(index) });
    });
    view.tiles.forEach((symbol, index) => {
      const x = (index % level.width) * size;
      const y = Math.floor(index / level.width) * size;
      drawObject(context, symbol, x, y, size, index, time, { lit: view.lit });
    });

    for (const block of view.blocks ?? []) {
      drawStone(context, (block.x + 0.5) * size, (block.y + 0.5) * size, size, { sink: block.sink ?? 0 });
    }

    if (view.hint && view.glim) drawHintArrow(view.glim, view.hint, time);

    if (view.glim) {
      const { x, y, ...options } = view.glim;
      drawGlim(context, (x + 0.5) * size, (y + 0.5) * size, size, { ...options, time });
    }

    for (const particle of view.particles ?? []) {
      context.globalAlpha = Math.max(0, particle.alpha);
      context.fillStyle = particle.color;
      context.beginPath();
      context.arc((particle.x + 0.5) * size, (particle.y + 0.5) * size, particle.size * size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;

    if (view.cursor !== undefined && view.cursor >= 0) {
      const x = (view.cursor % level.width) * size;
      const y = Math.floor(view.cursor / level.width) * size;
      context.strokeStyle = '#ffd36b';
      context.lineWidth = Math.max(2, size / 16);
      context.strokeRect(x + 1.5, y + 1.5, size - 3, size - 3);
    }
  }

  /** True for rock tiles that touch the outside of the board or void. */
  function isEdge(index) {
    const x = index % level.width;
    const y = Math.floor(index / level.width);
    if (x === 0 || y === 0 || x === level.width - 1 || y === level.height - 1) return true;
    return false;
  }

  function drawHintArrow(glim, direction, time) {
    const vector = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }[direction];
    const bounce = 0.55 + Math.sin(time * 6) * 0.1;
    const cx = (glim.x + 0.5 + vector[0] * bounce) * tileSize;
    const cy = (glim.y + 0.5 + vector[1] * bounce) * tileSize;
    context.save();
    context.translate(cx, cy);
    context.rotate(Math.atan2(vector[1], vector[0]));
    context.fillStyle = 'rgba(255, 227, 163, 0.95)';
    context.strokeStyle = 'rgba(58, 36, 16, 0.6)';
    context.lineWidth = Math.max(1, tileSize / 30);
    const s = tileSize * 0.26;
    context.beginPath();
    context.moveTo(s, 0);
    context.lineTo(-s * 0.6, -s * 0.75);
    context.lineTo(-s * 0.6, s * 0.75);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  /** Cell index under a client (viewport) point, or -1. */
  function getCellAt(clientX, clientY) {
    if (!level) return -1;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((clientX - rect.left) / tileSize);
    const y = Math.floor((clientY - rect.top) / tileSize);
    if (x < 0 || y < 0 || x >= level.width || y >= level.height) return -1;
    return y * level.width + x;
  }

  /** Client coordinates of a cell centre. */
  function getCellCenter(index) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + ((index % level.width) + 0.5) * tileSize,
      y: rect.top + (Math.floor(index / level.width) + 0.5) * tileSize,
    };
  }

  return { setLevel, resize, render, getCellAt, getCellCenter, getTileSize: () => tileSize };
}
