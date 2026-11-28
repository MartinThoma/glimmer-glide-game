/**
 * Procedural tile art. Everything is drawn with Canvas 2D paths – no image
 * files – so the art is original, scales to any screen density and can be
 * changed in code. Each draw function paints one tile into the square
 * (x, y, size). `time` is in seconds and drives gentle idle animation.
 */

import { getTile, ENEMY_SYMBOLS } from '../core/tiles.js';

export const COLORS = Object.freeze({
  ice: ['#cfe9f7', '#c4e3f4', '#d8eefa', '#bfdff2'],
  iceLine: 'rgba(255,255,255,0.55)',
  iceGrid: 'rgba(80,130,180,0.18)',
  rock: '#a9a7a2',
  rockLight: '#d3d1cc',
  rockDark: '#76746f',
  rim: '#22335f',
  rimSnow: 'rgba(207,233,247,0.16)',
  snow: '#f7fbff',
  snowShade: '#dfeaf6',
  water: '#3a82b4',
  crack: '#ffffff',
  crackShade: 'rgba(30,70,110,0.55)',
  spark: '#ffd36b',
  sparkCore: '#fff6d8',
  lanternBody: '#3b2a52',
  lanternGlass: '#6a5a86',
  lanternLit: '#ffc35a',
  wind: '#2f8f9d',
  gate: '#b48cff',
  gateCore: '#efe4ff',
  stone: '#8a93a8',
  stoneLight: '#b5bccb',
  stoneDark: '#5d6578',
  glim: '#ffb347',
  glimCore: '#fff1c9',
});

/** Deterministic per-tile variation so the ice does not look tiled. */
export function getTileVariation(index) {
  let hash = (index + 1) * 2654435761;
  hash ^= hash >>> 13;
  return (hash >>> 0) % 997 / 997;
}

/** Draw the ground of a tile (ice, snow, water…) without objects on it. */
export function drawGround(context, symbol, x, y, size, index, time, { edge = false, waterEdges = null } = {}) {
  const tile = getTile(symbol);
  switch (tile.id) {
    case 'void':
      return;
    case 'rock':
      if (edge) {
        drawRim(context, x, y, size, index);
        return;
      }
      drawIce(context, x, y, size, index);
      drawRock(context, x, y, size, index);
      return;
    case 'snow':
      drawSnow(context, x, y, size, index);
      return;
    case 'water':
      drawWater(context, x, y, size, index, time, waterEdges);
      return;
    case 'cracked':
      drawIce(context, x, y, size, index);
      drawCracks(context, x, y, size, index);
      return;
    default:
      drawIce(context, x, y, size, index);
  }
}

/** Draw the object on a tile (spark, lantern, arrow, portal) if any. */
export function drawObject(context, symbol, x, y, size, index, time, { lit = false } = {}) {
  const tile = getTile(symbol);
  if (tile.collectible) drawSpark(context, x, y, size, index, time);
  else if (tile.goal) drawLantern(context, x, y, size, time, lit);
  else if (tile.redirect) drawWind(context, x, y, size, tile.redirect, time);
  else if (tile.portal) drawGate(context, x, y, size, tile.channel, time);
}

/** Full tile (ground + object), used by the editor palette. */
export function drawTileIcon(context, symbol, x, y, size, time = 0) {
  if (symbol === '@') {
    drawIce(context, x, y, size, 3);
    drawGlim(context, x + size / 2, y + size / 2, size, { time });
    return;
  }
  if (symbol === 'B') {
    drawIce(context, x, y, size, 3);
    drawStone(context, x + size / 2, y + size / 2, size);
    return;
  }
  if (symbol in ENEMY_SYMBOLS) {
    const { kind, axis } = ENEMY_SYMBOLS[symbol];
    drawIce(context, x, y, size, 3);
    drawEnemy(context, kind, x + size / 2, y + size * 0.45, size * 0.9, { time, dx: axis === 'horizontal' ? 1 : 0, dy: 0 });
    drawAxisMark(context, x + size * 0.78, y + size * 0.8, size * 0.15, axis);
    return;
  }
  if (symbol === ' ') {
    context.save();
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.setLineDash([size / 8, size / 10]);
    context.lineWidth = Math.max(1, size / 24);
    context.strokeRect(x + size * 0.12, y + size * 0.12, size * 0.76, size * 0.76);
    context.restore();
    return;
  }
  drawGround(context, symbol, x, y, size, 3, time);
  drawObject(context, symbol, x, y, size, 3, time, { lit: true });
}

function drawIce(context, x, y, size, index) {
  const variation = getTileVariation(index);
  context.fillStyle = COLORS.ice[Math.floor(variation * COLORS.ice.length)];
  context.fillRect(x, y, size + 0.5, size + 0.5);
  context.strokeStyle = COLORS.iceGrid;
  context.lineWidth = Math.max(1, size / 48);
  context.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  // A short diagonal glint on some tiles.
  if (variation > 0.55) {
    context.strokeStyle = COLORS.iceLine;
    context.lineWidth = Math.max(1, size / 26);
    context.lineCap = 'round';
    const offset = 0.2 + variation * 0.3;
    context.beginPath();
    context.moveTo(x + size * offset, y + size * (offset + 0.32));
    context.lineTo(x + size * (offset + 0.22), y + size * (offset + 0.1));
    context.stroke();
  }
}

/** Rocks on the outer edge form a calm rim of frozen earth with snow dust. */
function drawRim(context, x, y, size, index) {
  context.fillStyle = COLORS.rim;
  context.fillRect(x, y, size + 0.5, size + 0.5);
  context.fillStyle = COLORS.rimSnow;
  for (let i = 0; i < 3; i += 1) {
    const px = x + size * (0.15 + getTileVariation(index * 3 + i) * 0.7);
    const py = y + size * (0.15 + getTileVariation(index * 13 + i) * 0.7);
    context.beginPath();
    context.arc(px, py, size * (0.04 + getTileVariation(index + i * 7) * 0.05), 0, Math.PI * 2);
    context.fill();
  }
}

function drawRock(context, x, y, size, index) {
  const variation = getTileVariation(index + 17);
  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size * 0.47;
  context.save();
  context.beginPath();
  // Irregular rounded boulder: 7 points with deterministic jitter.
  const points = 7;
  for (let i = 0; i <= points; i += 1) {
    const angle = (i / points) * Math.PI * 2 + variation;
    const jitter = 0.86 + getTileVariation(index * 7 + i) * 0.14;
    const px = cx + Math.cos(angle) * r * jitter;
    const py = cy + Math.sin(angle) * r * jitter;
    if (i === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.closePath();
  const gradient = context.createLinearGradient(x, y, x + size, y + size);
  gradient.addColorStop(0, COLORS.rockLight);
  gradient.addColorStop(0.55, COLORS.rock);
  gradient.addColorStop(1, COLORS.rockDark);
  context.fillStyle = gradient;
  context.lineJoin = 'round';
  context.lineWidth = size * 0.08;
  context.strokeStyle = COLORS.rock;
  context.stroke();
  context.fill();
  // Snow cap.
  context.clip();
  context.fillStyle = 'rgba(247,251,255,0.85)';
  context.beginPath();
  context.ellipse(cx - size * 0.05, y + size * 0.12, size * 0.38, size * 0.18, -0.15, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawSnow(context, x, y, size, index) {
  context.fillStyle = COLORS.snow;
  context.fillRect(x, y, size + 0.5, size + 0.5);
  context.fillStyle = COLORS.snowShade;
  for (let i = 0; i < 4; i += 1) {
    const px = x + size * (0.15 + getTileVariation(index * 5 + i) * 0.7);
    const py = y + size * (0.15 + getTileVariation(index * 11 + i) * 0.7);
    context.beginPath();
    context.arc(px, py, size * (0.06 + getTileVariation(index + i) * 0.06), 0, Math.PI * 2);
    context.fill();
  }
}

/**
 * Open water with rain falling on it: drops land at random-looking places and
 * send out fading rings. Each tile has a few "drop slots" whose positions
 * change every cycle, derived from the tile index, so the pattern never looks
 * like a repeating loop and costs nothing to store.
 * `edges` ({ up, right, down, left }) marks sides that border ice or rock;
 * those get an ice ledge with a soft shadow. Without it no ledges are drawn.
 */
function drawWater(context, x, y, size, index, time, edges) {
  const column = Math.round(x / size);
  const row = Math.round(y / size);
  context.fillStyle = COLORS.water;
  context.fillRect(x, y, size + 0.5, size + 0.5);
  context.save();
  context.beginPath();
  context.rect(x, y, size, size);
  context.clip();
  drawRainRings(context, x, y, size, index, time);
  if (edges) drawWaterLedges(context, x, y, size, column, row, time, edges);
  context.restore();
}

const RAIN_SLOTS = 4;
const RING_LIFE = 1.1; // seconds

function drawRainRings(context, x, y, size, index, time) {
  context.lineWidth = Math.max(1, size / 40);
  for (let slot = 0; slot < RAIN_SLOTS; slot += 1) {
    const seed = getTileVariation(index * 13 + slot * 7);
    const period = 1.5 + seed * 1.6;
    const shifted = time + seed * 9.7;
    const cycle = Math.floor(shifted / period);
    const age = (shifted - cycle * period) / RING_LIFE;
    if (age >= 1) continue;
    const dropX = x + size * (0.2 + getTileVariation(index * 31 + slot * 17 + cycle * 3) * 0.6);
    const dropY = y + size * (0.2 + getTileVariation(index * 47 + slot * 5 + cycle * 11) * 0.6);
    const fade = 1 - age;
    if (age < 0.12) {
      // The drop itself, a tiny bright dot.
      context.fillStyle = `rgba(240,250,255,${0.8 * (1 - age / 0.12)})`;
      context.beginPath();
      context.arc(dropX, dropY, Math.max(0.8, size * 0.025), 0, Math.PI * 2);
      context.fill();
    }
    for (const [lag, strength] of [[0, 0.6], [0.3, 0.35]]) {
      const t = age - lag;
      if (t <= 0) continue;
      context.strokeStyle = `rgba(232,246,255,${strength * fade})`;
      context.beginPath();
      context.arc(dropX, dropY, size * (0.03 + t * 0.24), 0, Math.PI * 2);
      context.stroke();
    }
  }
}

function drawWaterLedges(context, x, y, size, column, row, time, edges) {
  const shadowDepth = size * 0.22;
  const sides = [
    ['up', x, y, x, y + shadowDepth, [x, y, size, shadowDepth]],
    ['down', x, y + size, x, y + size - shadowDepth, [x, y + size - shadowDepth, size, shadowDepth]],
    ['left', x, y, x + shadowDepth, y, [x, y, shadowDepth, size]],
    ['right', x + size, y, x + size - shadowDepth, y, [x + size - shadowDepth, y, shadowDepth, size]],
  ];
  for (const [side, x0, y0, x1, y1, rect] of sides) {
    if (!edges[side]) continue;
    const shadow = context.createLinearGradient(x0, y0, x1, y1);
    shadow.addColorStop(0, 'rgba(10,40,70,0.35)');
    shadow.addColorStop(1, 'rgba(10,40,70,0)');
    context.fillStyle = shadow;
    context.fillRect(...rect);
  }
  // The ice lip catches light; it brightens as small waves lap against it.
  const lip = Math.max(1, size * 0.05);
  const lap = 0.45 + 0.25 * Math.sin(time * 1.8 + column * 1.3 + row * 0.7);
  context.fillStyle = `rgba(214,238,252,${lap})`;
  if (edges.up) context.fillRect(x, y, size, lip);
  if (edges.down) context.fillRect(x, y + size - lip, size, lip);
  if (edges.left) context.fillRect(x, y, lip, size);
  if (edges.right) context.fillRect(x + size - lip, y, lip, size);
}

function drawCracks(context, x, y, size, index) {
  const v = getTileVariation(index + 5);
  const cx = x + size * (0.42 + v * 0.16);
  const cy = y + size * (0.42 + getTileVariation(index + 9) * 0.16);
  const rays = [
    [0.05, 0.1], [0.95, 0.2], [0.85, 0.95], [0.1, 0.8], [0.5, 0.02],
  ];
  context.lineCap = 'round';
  for (const [color, width] of [[COLORS.crackShade, size / 14], [COLORS.crack, size / 28]]) {
    context.strokeStyle = color;
    context.lineWidth = Math.max(1, width);
    context.beginPath();
    for (const [rx, ry] of rays) {
      const mx = (cx + x + size * rx) / 2 + (v - 0.5) * size * 0.1;
      const my = (cy + y + size * ry) / 2;
      context.moveTo(cx, cy);
      context.lineTo(mx, my);
      context.lineTo(x + size * rx, y + size * ry);
    }
    context.stroke();
  }
}

function drawSpark(context, x, y, size, index, time) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  const pulse = 1 + Math.sin(time * 3 + index) * 0.08;
  const glow = context.createRadialGradient(cx, cy, 0, cx, cy, size * 0.5);
  glow.addColorStop(0, 'rgba(255,211,107,0.65)');
  glow.addColorStop(1, 'rgba(255,211,107,0)');
  context.fillStyle = glow;
  context.fillRect(x, y, size, size);
  drawStar(context, cx, cy, size * 0.26 * pulse, size * 0.11 * pulse, time * 0.6 + index, COLORS.spark);
  drawStar(context, cx, cy, size * 0.12 * pulse, size * 0.05 * pulse, time * 0.6 + index, COLORS.sparkCore);
}

function drawStar(context, cx, cy, outer, inner, rotation, color) {
  context.fillStyle = color;
  context.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = rotation + (i / 8) * Math.PI * 2;
    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;
    if (i === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.closePath();
  context.fill();
}

function drawLantern(context, x, y, size, time, lit) {
  const cx = x + size / 2;
  const detailed = size >= 28;
  const glassTop = y + size * 0.33;
  const glassBottom = y + size * 0.75;
  const glassWidth = size * 0.36;
  const glassHeight = glassBottom - glassTop;
  const line = Math.max(1, size / 26);
  const flicker = 0.85 + Math.sin(time * 9) * 0.05 + Math.sin(time * 13.7) * 0.04;
  if (lit) {
    const glow = context.createRadialGradient(cx, glassTop + glassHeight * 0.55, 0, cx, glassTop + glassHeight * 0.55, size * 0.95);
    glow.addColorStop(0, `rgba(255,195,90,${0.62 * flicker})`);
    glow.addColorStop(1, 'rgba(255,195,90,0)');
    context.fillStyle = glow;
    context.fillRect(x - size * 0.45, y - size * 0.45, size * 1.9, size * 1.9);
  }
  // Base shadow.
  context.fillStyle = 'rgba(20,40,80,0.25)';
  context.beginPath();
  context.ellipse(cx, y + size * 0.84, size * 0.3, size * 0.07, 0, 0, Math.PI * 2);
  context.fill();

  // Glass with the flame (or a cold wick) inside.
  const glass = context.createLinearGradient(0, glassTop, 0, glassBottom);
  if (lit) {
    glass.addColorStop(0, '#ffe7a6');
    glass.addColorStop(1, COLORS.lanternLit);
  } else {
    glass.addColorStop(0, '#76679a');
    glass.addColorStop(1, '#4b3d6b');
  }
  context.fillStyle = glass;
  traceRoundRect(context, cx - glassWidth / 2, glassTop, glassWidth, glassHeight, size * 0.05);
  context.fill();
  const candleTop = glassBottom - glassHeight * 0.3;
  context.fillStyle = lit ? '#fff4dc' : '#d9d0ea';
  context.fillRect(cx - size * 0.045, candleTop, size * 0.09, glassBottom - candleTop);
  if (lit) {
    const flameHeight = glassHeight * 0.42 * (0.92 + (flicker - 0.85) * 1.4);
    const sway = Math.sin(time * 6.3) * size * 0.012;
    for (const [width, color, part] of [[0.065, '#f5932f', 1], [0.034, '#fffbea', 0.6]]) {
      const w = size * width;
      const top = candleTop - flameHeight * part;
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(cx - w, candleTop - size * 0.01);
      context.quadraticCurveTo(cx - w * 1.15, top + (candleTop - top) * 0.4, cx + sway, top);
      context.quadraticCurveTo(cx + w * 1.15, top + (candleTop - top) * 0.4, cx + w, candleTop - size * 0.01);
      context.closePath();
      context.fill();
    }
  } else {
    context.strokeStyle = '#2a1f3d';
    context.lineWidth = Math.max(1, size / 40);
    context.beginPath();
    context.moveTo(cx, candleTop);
    context.lineTo(cx + size * 0.01, candleTop - size * 0.05);
    context.stroke();
  }
  if (detailed) {
    // A glint on the glass.
    context.strokeStyle = lit ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.3)';
    context.lineWidth = Math.max(1, size / 36);
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(cx - glassWidth * 0.36, glassTop + glassHeight * 0.18);
    context.lineTo(cx - glassWidth * 0.36, glassTop + glassHeight * 0.5);
    context.stroke();
  }
  context.strokeStyle = COLORS.lanternBody;
  context.lineWidth = line;
  traceRoundRect(context, cx - glassWidth / 2, glassTop, glassWidth, glassHeight, size * 0.05);
  context.stroke();

  // Roof with a lip and a finial, then the ring handle.
  context.fillStyle = COLORS.lanternBody;
  context.beginPath();
  context.moveTo(cx - size * 0.27, glassTop + size * 0.01);
  context.lineTo(cx + size * 0.27, glassTop + size * 0.01);
  context.lineTo(cx + size * 0.12, y + size * 0.22);
  context.lineTo(cx - size * 0.12, y + size * 0.22);
  context.closePath();
  context.fill();
  if (detailed) {
    context.fillStyle = 'rgba(255,255,255,0.18)';
    context.fillRect(cx - size * 0.25, glassTop - size * 0.02, size * 0.5, size * 0.02);
    context.fillStyle = COLORS.lanternBody;
    context.beginPath();
    context.arc(cx, y + size * 0.2, size * 0.035, 0, Math.PI * 2);
    context.fill();
  }
  context.strokeStyle = COLORS.lanternBody;
  context.lineWidth = line;
  context.beginPath();
  context.arc(cx, y + size * 0.13, size * 0.065, Math.PI * 0.85, Math.PI * 2.15);
  context.stroke();

  // Base plate with small feet.
  context.fillStyle = COLORS.lanternBody;
  traceRoundRect(context, cx - size * 0.24, glassBottom - size * 0.005, size * 0.48, size * 0.07, size * 0.025);
  context.fill();
  if (detailed) {
    for (const side of [-1, 1]) {
      context.fillRect(cx + side * size * 0.17 - size * 0.03, glassBottom + size * 0.06, size * 0.06, size * 0.03);
    }
  }
}

function drawWind(context, x, y, size, direction, time) {
  const angle = { up: -Math.PI / 2, right: 0, down: Math.PI / 2, left: Math.PI }[direction];
  context.save();
  context.translate(x + size / 2, y + size / 2);
  context.rotate(angle);
  context.fillStyle = 'rgba(47,143,157,0.12)';
  context.fillRect(-size / 2, -size / 2, size, size);
  context.strokeStyle = COLORS.wind;
  context.lineWidth = Math.max(1.5, size / 12);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  const shift = ((time * 0.9) % 1) * size * 0.25;
  for (let i = 0; i < 2; i += 1) {
    const offset = -size * 0.2 + i * size * 0.25 + shift;
    context.globalAlpha = Math.max(0.15, 1 - Math.abs(offset) / (size * 0.4));
    context.beginPath();
    context.moveTo(offset - size * 0.14, -size * 0.2);
    context.lineTo(offset + size * 0.06, 0);
    context.lineTo(offset - size * 0.14, size * 0.2);
    context.stroke();
  }
  context.restore();
}

function drawGate(context, x, y, size, channel, time) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  const hue = (channel - 1) * 47;
  const glow = context.createRadialGradient(cx, cy, size * 0.05, cx, cy, size * 0.5);
  glow.addColorStop(0, `hsla(${265 + hue}, 100%, 85%, 0.9)`);
  glow.addColorStop(0.6, `hsla(${265 + hue}, 90%, 70%, 0.35)`);
  glow.addColorStop(1, `hsla(${265 + hue}, 90%, 70%, 0)`);
  context.fillStyle = glow;
  context.fillRect(x, y, size, size);
  context.save();
  context.translate(cx, cy);
  context.rotate(time * 1.2);
  context.strokeStyle = `hsl(${265 + hue}, 90%, 72%)`;
  context.lineWidth = Math.max(1.5, size / 14);
  context.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    context.beginPath();
    context.arc(0, 0, size * 0.3, (i / 3) * Math.PI * 2, (i / 3) * Math.PI * 2 + 1.3);
    context.stroke();
  }
  context.restore();
  context.fillStyle = COLORS.gateCore;
  context.font = `700 ${Math.round(size * 0.26)}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(String(channel), cx, cy + size * 0.01);
}

/** Pushable stone (block). (cx, cy) is the centre. */
export function drawStone(context, cx, cy, size, { sink = 0 } = {}) {
  const r = size * 0.4 * (1 - sink * 0.4);
  context.save();
  context.globalAlpha = 1 - sink * 0.7;
  context.fillStyle = 'rgba(20,40,80,0.28)';
  context.beginPath();
  context.ellipse(cx, cy + r * 0.75, r * 0.95, r * 0.3, 0, 0, Math.PI * 2);
  context.fill();
  const gradient = context.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  gradient.addColorStop(0, COLORS.stoneLight);
  gradient.addColorStop(0.5, COLORS.stone);
  gradient.addColorStop(1, COLORS.stoneDark);
  context.fillStyle = gradient;
  traceRoundRect(context, cx - r, cy - r, r * 2, r * 2, r * 0.45);
  context.fill();
  context.strokeStyle = 'rgba(255,255,255,0.35)';
  context.lineWidth = Math.max(1, size / 30);
  context.beginPath();
  context.moveTo(cx - r * 0.5, cy - r * 0.55);
  context.lineTo(cx + r * 0.1, cy - r * 0.55);
  context.stroke();
  context.restore();
}

/**
 * Glim, the lantern spirit. (cx, cy) is the centre.
 * Options: dx/dy look direction, squash (0..1 stretch along motion),
 * alpha, scale, time (for blinking and the flame), happy (closed smiling eyes).
 * Small details (catchlights, mouth, highlight) are left out below ~28 px,
 * where they would only add noise.
 */
export function drawGlim(context, cx, cy, size, options = {}) {
  const { dx = 0, dy = 0, squash = 0, alpha = 1, scale = 1, time = 0, happy = false } = options;
  const r = size * 0.32 * scale;
  if (r <= 0) return;
  const detailed = r >= 9;
  context.save();
  context.globalAlpha = alpha;
  const halo = context.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2.4);
  halo.addColorStop(0, 'rgba(255,190,90,0.55)');
  halo.addColorStop(1, 'rgba(255,190,90,0)');
  context.fillStyle = halo;
  context.beginPath();
  context.arc(cx, cy, r * 2.4, 0, Math.PI * 2);
  context.fill();

  // Flame behind the body, so the body overlaps its base.
  drawGlimFlame(context, cx, cy, r, dx, dy, time);

  context.translate(cx, cy);
  const moving = dx !== 0 || dy !== 0;
  if (moving) context.rotate(Math.atan2(dy, dx));
  const stretchX = 1 + squash * 0.28;
  const stretchY = 1 - squash * 0.18;
  context.scale(moving ? stretchX : 1, moving ? stretchY : 1);
  if (moving) context.rotate(-Math.atan2(dy, dx));
  const body = context.createRadialGradient(-r * 0.32, -r * 0.38, r * 0.08, 0, 0, r);
  body.addColorStop(0, COLORS.glimCore);
  body.addColorStop(0.4, '#ffd88a');
  body.addColorStop(0.82, COLORS.glim);
  body.addColorStop(1, '#f39436');
  context.fillStyle = body;
  context.beginPath();
  context.arc(0, 0, r, 0, Math.PI * 2);
  context.fill();
  // Warm shade on the lower half gives the orb volume.
  context.save();
  context.clip();
  const shade = context.createLinearGradient(0, -r * 0.2, 0, r);
  shade.addColorStop(0, 'rgba(214,96,28,0)');
  shade.addColorStop(1, 'rgba(214,96,28,0.32)');
  context.fillStyle = shade;
  context.fillRect(-r, -r, r * 2, r * 2);
  if (detailed) {
    context.fillStyle = 'rgba(255,255,255,0.75)';
    context.beginPath();
    context.ellipse(-r * 0.4, -r * 0.46, r * 0.2, r * 0.11, -0.6, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
  context.restore();

  // The face does not stretch with the body, so it stays readable.
  context.save();
  context.globalAlpha = alpha;
  context.translate(cx, cy);
  drawGlimFace(context, r, dx, dy, squash, time, happy, detailed);
  context.restore();
}

function drawGlimFlame(context, cx, cy, r, dx, dy, time) {
  // The flame flickers and trails behind Glim's direction of travel.
  const flicker = 1 + Math.sin(time * 11) * 0.07 + Math.sin(time * 17.3) * 0.05;
  const lean = Math.sin(time * 5.1) * r * 0.06 - dx * r * 0.32;
  const height = r * (0.86 + (dy > 0 ? 0.12 : 0) - (dy < 0 ? 0.12 : 0)) * flicker;
  const baseY = cy - r * 0.72;
  const tipX = cx + lean;
  for (const [width, color, shrink] of [[0.3, '#ffc65c', 1], [0.17, '#fff6dc', 0.64]]) {
    const w = r * width;
    const top = baseY - height * shrink;
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(cx - w, baseY + r * 0.06);
    context.quadraticCurveTo(cx - w * 1.1, top + (baseY - top) * 0.45, tipX - (tipX - cx) * (1 - shrink), top);
    context.quadraticCurveTo(cx + w * 1.1, top + (baseY - top) * 0.45, cx + w, baseY + r * 0.06);
    context.closePath();
    context.fill();
  }
}

function drawGlimFace(context, r, dx, dy, squash, time, happy, detailed) {
  // Eyes look in the direction of travel.
  const lookX = Math.sign(dx) * r * 0.16;
  const lookY = Math.sign(dy) * r * 0.14;
  const blink = !happy && (time % 4.2) > 4.05;
  context.fillStyle = '#3a2410';
  context.strokeStyle = '#3a2410';
  context.lineWidth = Math.max(1.2, r * 0.13);
  context.lineCap = 'round';
  for (const side of [-1, 1]) {
    const ex = side * r * 0.32 + lookX;
    const ey = -r * 0.05 + lookY;
    if (happy) {
      context.beginPath();
      context.arc(ex, ey + r * 0.05, r * 0.12, Math.PI * 1.1, Math.PI * 1.9);
      context.stroke();
    } else if (blink) {
      context.beginPath();
      context.moveTo(ex - r * 0.1, ey);
      context.lineTo(ex + r * 0.1, ey);
      context.stroke();
    } else {
      context.beginPath();
      context.ellipse(ex, ey, r * 0.1, r * 0.14, 0, 0, Math.PI * 2);
      context.fill();
      if (detailed) {
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.arc(ex - r * 0.035, ey - r * 0.055, r * 0.04, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#3a2410';
      }
    }
  }
  if (detailed) {
    const mouthX = lookX * 0.6;
    const mouthY = r * 0.3 + lookY * 0.5;
    if (happy) {
      context.lineWidth = Math.max(1, r * 0.09);
      context.beginPath();
      context.arc(mouthX, mouthY - r * 0.06, r * 0.13, Math.PI * 0.18, Math.PI * 0.82);
      context.stroke();
    } else if (squash > 0.3) {
      // A small "oh" while whooshing across the ice.
      context.beginPath();
      context.ellipse(mouthX, mouthY, r * 0.06, r * 0.08, 0, 0, Math.PI * 2);
      context.fill();
    }
  }
  // Cheeks.
  context.fillStyle = 'rgba(240,110,70,0.35)';
  for (const side of [-1, 1]) {
    context.beginPath();
    context.arc(side * r * 0.55 + lookX * 0.5, r * 0.25 + lookY * 0.5, r * 0.12, 0, Math.PI * 2);
    context.fill();
  }
}

export function traceRoundRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

/**
 * Enemies (see core/enemies.js). (cx, cy) is the centre of the tile; `dx`/`dy`
 * is the heading, which the eyes follow. Each kind has its own silhouette and
 * colour so that the three sorts of timing are easy to tell apart.
 */
export function drawEnemy(context, kind, cx, cy, size, { time = 0, dx = 0, dy = 0, alpha = 1 } = {}) {
  context.save();
  context.globalAlpha = alpha;
  if (kind === 'wisp') drawWisp(context, cx, cy, size, time, dx, dy);
  else if (kind === 'moth') drawMoth(context, cx, cy, size, time, dx, dy);
  else drawShade(context, cx, cy, size, time, dx, dy);
  context.restore();
}

/** Gloom wisp: a small indigo ghost with a rippling hem and pale eyes. */
function drawWisp(context, cx, cy, size, time, dx, dy) {
  const r = size * 0.26;
  const bob = Math.sin(time * 3.1) * size * 0.025;
  const top = cy - size * 0.06 + bob;
  const aura = context.createRadialGradient(cx, top, r * 0.4, cx, top, r * 2.1);
  aura.addColorStop(0, 'rgba(80,60,160,0.45)');
  aura.addColorStop(1, 'rgba(80,60,160,0)');
  context.fillStyle = aura;
  context.beginPath();
  context.arc(cx, top, r * 2.1, 0, Math.PI * 2);
  context.fill();
  const body = context.createLinearGradient(0, top - r, 0, top + r * 1.4);
  body.addColorStop(0, '#5a4aa6');
  body.addColorStop(1, 'rgba(32,24,74,0.92)');
  context.fillStyle = body;
  context.beginPath();
  context.arc(cx, top, r, Math.PI, 0);
  const hem = top + r * 1.25;
  context.lineTo(cx + r, hem);
  for (let i = 0; i < 3; i += 1) {
    const wave = Math.sin(time * 6 + i * 2) * r * 0.12;
    const x1 = cx + r - ((i + 0.5) / 3) * r * 2;
    const x2 = cx + r - ((i + 1) / 3) * r * 2;
    context.quadraticCurveTo(x1, hem - r * 0.38 + wave, x2, hem);
  }
  context.closePath();
  context.fill();
  drawEnemyEyes(context, cx, top, r, dx, dy, '#c8f6ff', 'rgba(150,230,255,0.6)');
}

/** Frost moth: pale icy wings that flap, a slim body and feelers. */
function drawMoth(context, cx, cy, size, time, dx, dy) {
  const bob = Math.sin(time * 4.2) * size * 0.03;
  const y = cy + bob;
  const flap = 0.45 + 0.55 * Math.abs(Math.sin(time * 11));
  for (const side of [-1, 1]) {
    for (const [wx, wy, rx, ry, tilt] of [[0.17, -0.07, 0.19, 0.13, -0.5], [0.13, 0.1, 0.12, 0.09, 0.45]]) {
      context.save();
      context.translate(cx + side * size * wx * flap, y + size * wy);
      context.scale(flap * side, 1);
      context.rotate(tilt);
      context.fillStyle = 'rgba(228,242,255,0.95)';
      context.strokeStyle = 'rgba(120,160,205,0.9)';
      context.lineWidth = Math.max(1, size / 40);
      context.beginPath();
      context.ellipse(0, 0, size * rx, size * ry, 0, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.fillStyle = 'rgba(130,170,220,0.7)';
      context.beginPath();
      context.arc(size * rx * 0.3, 0, size * ry * 0.35, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  }
  context.fillStyle = '#566480';
  context.beginPath();
  context.ellipse(cx, y, size * 0.05, size * 0.15, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#566480';
  context.lineWidth = Math.max(1, size / 50);
  for (const side of [-1, 1]) {
    context.beginPath();
    context.moveTo(cx + side * size * 0.02, y - size * 0.13);
    context.quadraticCurveTo(cx + side * size * 0.06, y - size * 0.25, cx + side * size * 0.13, y - size * 0.26);
    context.stroke();
  }
  // Tiny dark eyes on the head, glancing the way it flies.
  context.fillStyle = '#1e2540';
  for (const side of [-1, 1]) {
    context.beginPath();
    context.arc(cx + side * size * 0.028 + dx * size * 0.015, y - size * 0.1 + dy * size * 0.012, Math.max(0.8, size * 0.017), 0, Math.PI * 2);
    context.fill();
  }
}

/** Drift shade: a dark violet puff of smoke with a trail and glowing eyes. */
function drawShade(context, cx, cy, size, time, dx, dy) {
  const r = size * 0.3;
  for (let i = 4; i >= 1; i -= 1) {
    const wobble = Math.sin(time * 5 + i) * size * 0.03;
    context.fillStyle = `rgba(40,28,80,${0.42 - i * 0.08})`;
    context.beginPath();
    context.arc(cx - dx * r * 0.55 * i + (dy ? wobble : 0), cy - dy * r * 0.55 * i + (dx ? wobble : 0), r * (1 - i * 0.16), 0, Math.PI * 2);
    context.fill();
  }
  const rim = context.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 1.6);
  rim.addColorStop(0, 'rgba(150,110,255,0.35)');
  rim.addColorStop(1, 'rgba(150,110,255,0)');
  context.fillStyle = rim;
  context.beginPath();
  context.arc(cx, cy, r * 1.6, 0, Math.PI * 2);
  context.fill();
  const body = context.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  body.addColorStop(0, '#4a3685');
  body.addColorStop(1, '#170f33');
  context.fillStyle = body;
  context.beginPath();
  for (let i = 0; i <= 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2;
    const bump = 1 + Math.sin(angle * 5 + time * 4) * 0.06;
    const px = cx + Math.cos(angle) * r * bump;
    const py = cy + Math.sin(angle) * r * bump;
    if (i === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.closePath();
  context.fill();
  drawEnemyEyes(context, cx, cy - r * 0.08, r, dx, dy, '#efe4ff', 'rgba(190,150,255,0.7)');
}

function drawEnemyEyes(context, cx, cy, r, dx, dy, color, glow) {
  const lookX = Math.sign(dx) * r * 0.2;
  const lookY = Math.sign(dy) * r * 0.15;
  for (const side of [-1, 1]) {
    const ex = cx + side * r * 0.36 + lookX;
    const ey = cy + lookY;
    const halo = context.createRadialGradient(ex, ey, 0, ex, ey, r * 0.3);
    halo.addColorStop(0, glow);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = halo;
    context.beginPath();
    context.arc(ex, ey, r * 0.3, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(ex, ey, r * 0.11, r * 0.15, side * 0.25, 0, Math.PI * 2);
    context.fill();
  }
}

/** Small double arrow showing a patrol's axis (editor palette). */
function drawAxisMark(context, cx, cy, half, axis) {
  context.save();
  context.translate(cx, cy);
  if (axis === 'vertical') context.rotate(Math.PI / 2);
  context.strokeStyle = 'rgba(20,30,60,0.85)';
  context.lineWidth = Math.max(2, half * 0.55);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  const head = half * 0.5;
  const tracePath = () => {
    context.beginPath();
    context.moveTo(-half, 0);
    context.lineTo(half, 0);
    context.moveTo(-half + head, -head);
    context.lineTo(-half, 0);
    context.lineTo(-half + head, head);
    context.moveTo(half - head, -head);
    context.lineTo(half, 0);
    context.lineTo(half - head, head);
  };
  tracePath();
  context.stroke();
  context.strokeStyle = '#ffffff';
  context.lineWidth = Math.max(1, half * 0.25);
  tracePath();
  context.stroke();
  context.restore();
}
