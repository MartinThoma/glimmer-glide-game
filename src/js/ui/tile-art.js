/**
 * Procedural tile art. Everything is drawn with Canvas 2D paths – no image
 * files – so the art is original, scales to any screen density and can be
 * changed in code. Each draw function paints one tile into the square
 * (x, y, size). `time` is in seconds and drives gentle idle animation.
 */

import { getTile } from '../core/tiles.js';

export const COLORS = Object.freeze({
  ice: ['#cfe9f7', '#c4e3f4', '#d8eefa', '#bfdff2'],
  iceLine: 'rgba(255,255,255,0.55)',
  iceGrid: 'rgba(80,130,180,0.18)',
  rock: '#46557a',
  rockLight: '#6a7aa3',
  rockDark: '#2c3753',
  rim: '#22335f',
  rimSnow: 'rgba(207,233,247,0.16)',
  snow: '#f7fbff',
  snowShade: '#dfeaf6',
  water: '#0f3f63',
  waterLight: '#2a7bb0',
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
export function drawGround(context, symbol, x, y, size, index, time, { edge = false } = {}) {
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
      drawWater(context, x, y, size, index, time);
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

function drawWater(context, x, y, size, index, time) {
  context.fillStyle = COLORS.water;
  context.fillRect(x, y, size + 0.5, size + 0.5);
  context.save();
  context.beginPath();
  context.rect(x, y, size, size);
  context.clip();
  context.strokeStyle = COLORS.waterLight;
  context.lineWidth = Math.max(1, size / 22);
  context.lineCap = 'round';
  for (let i = 0; i < 2; i += 1) {
    const phase = time * 1.4 + getTileVariation(index + i * 3) * 6;
    const py = y + size * (0.32 + i * 0.36) + Math.sin(phase) * size * 0.04;
    context.globalAlpha = 0.5 + 0.3 * Math.sin(phase * 0.7);
    context.beginPath();
    context.moveTo(x + size * 0.18, py);
    context.quadraticCurveTo(x + size * 0.34, py - size * 0.08, x + size * 0.5, py);
    context.quadraticCurveTo(x + size * 0.66, py + size * 0.08, x + size * 0.82, py);
    context.stroke();
  }
  context.restore();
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
  const top = y + size * 0.16;
  const width = size * 0.42;
  const height = size * 0.56;
  if (lit) {
    const flicker = 0.85 + Math.sin(time * 9) * 0.05 + Math.sin(time * 13.7) * 0.04;
    const glow = context.createRadialGradient(cx, top + height * 0.5, 0, cx, top + height * 0.5, size * 0.9);
    glow.addColorStop(0, `rgba(255,195,90,${0.6 * flicker})`);
    glow.addColorStop(1, 'rgba(255,195,90,0)');
    context.fillStyle = glow;
    context.fillRect(x - size * 0.4, y - size * 0.4, size * 1.8, size * 1.8);
  }
  // Base shadow.
  context.fillStyle = 'rgba(20,40,80,0.25)';
  context.beginPath();
  context.ellipse(cx, y + size * 0.82, width * 0.7, size * 0.07, 0, 0, Math.PI * 2);
  context.fill();
  // Roof and handle.
  context.strokeStyle = COLORS.lanternBody;
  context.lineWidth = Math.max(1.5, size / 22);
  context.beginPath();
  context.arc(cx, top, size * 0.08, Math.PI, 0);
  context.stroke();
  context.fillStyle = COLORS.lanternBody;
  context.beginPath();
  context.moveTo(cx - width * 0.62, top + size * 0.1);
  context.lineTo(cx + width * 0.62, top + size * 0.1);
  context.lineTo(cx, top - size * 0.02);
  context.closePath();
  context.fill();
  // Glass.
  context.fillStyle = lit ? COLORS.lanternLit : COLORS.lanternGlass;
  traceRoundRect(context, cx - width / 2, top + size * 0.1, width, height * 0.72, size * 0.06);
  context.fill();
  if (lit) {
    context.fillStyle = '#fff4d6';
    context.beginPath();
    context.ellipse(cx, top + size * 0.1 + height * 0.4, width * 0.14, height * 0.18, 0, 0, Math.PI * 2);
    context.fill();
  }
  context.strokeStyle = COLORS.lanternBody;
  context.stroke();
  // Foot.
  context.fillStyle = COLORS.lanternBody;
  traceRoundRect(context, cx - width * 0.6, top + size * 0.1 + height * 0.72, width * 1.2, size * 0.08, size * 0.03);
  context.fill();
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
 * alpha, scale, time (for blinking), happy (closed smiling eyes).
 */
export function drawGlim(context, cx, cy, size, options = {}) {
  const { dx = 0, dy = 0, squash = 0, alpha = 1, scale = 1, time = 0, happy = false } = options;
  const r = size * 0.32 * scale;
  context.save();
  context.globalAlpha = alpha;
  const halo = context.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2.4);
  halo.addColorStop(0, 'rgba(255,190,90,0.55)');
  halo.addColorStop(1, 'rgba(255,190,90,0)');
  context.fillStyle = halo;
  context.beginPath();
  context.arc(cx, cy, r * 2.4, 0, Math.PI * 2);
  context.fill();

  context.translate(cx, cy);
  const moving = dx !== 0 || dy !== 0;
  if (moving) context.rotate(Math.atan2(dy, dx));
  const stretchX = 1 + squash * 0.28;
  const stretchY = 1 - squash * 0.18;
  context.scale(moving ? stretchX : 1, moving ? stretchY : 1);
  const body = context.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  body.addColorStop(0, COLORS.glimCore);
  body.addColorStop(0.45, '#ffd37a');
  body.addColorStop(1, COLORS.glim);
  context.fillStyle = body;
  context.beginPath();
  context.arc(0, 0, r, 0, Math.PI * 2);
  context.fill();
  // Little flame tuft on top (drawn in unrotated space for readability).
  context.restore();

  context.save();
  context.globalAlpha = alpha;
  context.translate(cx, cy);
  context.fillStyle = '#ffe9b0';
  context.beginPath();
  const flicker = Math.sin(time * 8) * r * 0.06;
  context.moveTo(-r * 0.22, -r * 0.82);
  context.quadraticCurveTo(flicker, -r * 1.55, r * 0.2, -r * 0.84);
  context.closePath();
  context.fill();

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
    }
  }
  // Cheeks.
  context.fillStyle = 'rgba(240,110,70,0.35)';
  for (const side of [-1, 1]) {
    context.beginPath();
    context.arc(side * r * 0.55 + lookX * 0.5, r * 0.25 + lookY * 0.5, r * 0.12, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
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
