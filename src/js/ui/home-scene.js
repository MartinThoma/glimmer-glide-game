/**
 * The living start screen: a night sky with a slow aurora over a frozen lake,
 * where Glim replays a tiny solved puzzle (see home-demo.js).
 *
 * Cost control, because this runs behind the menu on phones. The scene is a
 * stack of canvases, so the browser composites the layers instead of the
 * script redrawing them every frame:
 * - sky and the shore with the ice patch: drawn once per resize;
 * - aurora and its reflection: drawn at low resolution and scaled up by CSS,
 *   which is cheap and blurs them for free;
 * - a transparent top layer for Glim, sparks, twinkling stars and snow.
 * - Motion uses elapsed time, not frame counts, so 120 Hz screens do not run
 *   faster; the loop stops when the screen is left or the tab is hidden.
 * - With `prefers-reduced-motion` one still frame is drawn instead.
 */

import { createRandom } from '../core/random.js';
import { getTile } from '../core/tiles.js';
import { drawGlim, drawObject, traceRoundRect } from './tile-art.js';
import { createDemoScript } from './home-demo.js';

const MAX_RATIO = 2;
const MAX_DEVICE_PIXELS = 3_000_000;
/** Height of a tile relative to its width: the lake is seen at an angle. */
const TILT = 0.62;
const MAX_TILE = 84;
const MAX_TILE_WIDE = 116;
const MIN_TILE = 26;

const SLIDE_SPEED = 9; // tiles per second
const PAUSE_BETWEEN_MOVES = 0.62;
const INTRO_TIME = 1.3;
const WIN_HOLD = 2.8;
const FADE_TIME = 0.6;
const TRAIL_LIFE = 0.9;

const AURORA_RIBBONS = [
  { rgb: '84,214,196', base: 0.3, amp: 0.07, freq: 1.3, speed: 0.09, depth: 0.42, alpha: 0.5, phase: 0 },
  { rgb: '126,232,196', base: 0.17, amp: 0.05, freq: 2.1, speed: -0.06, depth: 0.32, alpha: 0.34, phase: 2.1 },
  { rgb: '170,140,255', base: 0.1, amp: 0.05, freq: 0.9, speed: 0.05, depth: 0.28, alpha: 0.28, phase: 4.2 },
];

export function createHomeScene(container, { getLayout }) {
  const script = createDemoScript();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const back = createLayer(container, 'home-layer');
  const aurora = createLayer(container, 'home-layer home-aurora');
  const reflection = createLayer(container, 'home-layer home-aurora home-aurora-reflection');
  const front = createLayer(container, 'home-layer');
  const canvas = createLayer(container, 'home-layer');
  const context = canvas.getContext('2d');
  const auroraContext = aurora.getContext('2d');
  const reflectionContext = reflection.getContext('2d');
  const auroraGradients = AURORA_RIBBONS.map((ribbon) => createRibbonGradient(auroraContext, ribbon.rgb));

  let width = 0;
  let height = 0;
  let ratio = 1;
  let horizon = 0;
  let auroraScale = 0.25;
  let moon = null; // { x, y, radius } or null when the title leaves no room
  let board = null; // { x, y, tile } or null when there is no room for the demo
  let stars = [];
  let flakes = [];
  let running = false;
  let frame = 0;
  let lastNow = 0;
  let clock = 0;
  let frames = 0;
  let demo = createDemoState();
  let trail = [];
  let particles = [];

  const observer = new ResizeObserver(() => {
    if (!running) return;
    measure();
    if (!isAnimated()) drawStill();
  });
  observer.observe(container);

  document.addEventListener('visibilitychange', () => {
    if (!running || !isAnimated()) return;
    if (document.visibilityState === 'visible') requestTick();
    else cancelTick();
  });
  reducedMotion.addEventListener('change', () => {
    if (!running) return;
    cancelTick();
    start();
  });

  function isAnimated() {
    return !reducedMotion.matches;
  }

  function start() {
    running = true;
    measure();
    if (!isAnimated()) {
      drawStill();
      return;
    }
    if (document.visibilityState === 'visible') requestTick();
  }

  function stop() {
    running = false;
    cancelTick();
  }

  function requestTick() {
    if (frame) return;
    lastNow = 0;
    frame = requestAnimationFrame(tick);
  }

  function cancelTick() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function tick(now) {
    frame = 0;
    // Clamp the step so a long pause (tab switch, slow frame) does not jump.
    const dt = lastNow ? Math.min((now - lastNow) / 1000, 0.05) : 0;
    lastNow = now;
    clock += dt;
    updateDemo(dt);
    drawFrame(clock, dt);
    frames += 1;
    if (running) frame = requestAnimationFrame(tick);
  }

  function drawStill() {
    if (!width) return;
    demo = createDemoState();
    demo.phase = 'pause';
    demo.glimAlpha = 1;
    demo.sparkAlpha = 1;
    drawFrame(14, 0);
  }

  // ---------- Layout ----------

  function measure() {
    const rect = container.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    width = rect.width;
    height = rect.height;
    ratio = Math.min(globalThis.devicePixelRatio || 1, MAX_RATIO);
    if (width * height * ratio * ratio > MAX_DEVICE_PIXELS) {
      ratio = Math.max(1, Math.sqrt(MAX_DEVICE_PIXELS / (width * height)));
    }
    for (const layer of [canvas, back, front]) {
      layer.width = Math.round(width * ratio);
      layer.height = Math.round(height * ratio);
    }
    placeScene(getLayout());
    // Small screens can afford a sharper aurora; large ones need the savings.
    auroraScale = width < 700 ? 0.5 : 0.34;
    aurora.width = Math.max(1, Math.ceil(width * auroraScale));
    aurora.height = Math.max(1, Math.ceil(horizon * auroraScale));
    reflection.width = aurora.width;
    reflection.height = aurora.height;
    aurora.style.height = `${horizon}px`;
    // The reflection is flipped by CSS and squashed, like the mirrored shore.
    reflection.style.top = `${horizon}px`;
    reflection.style.height = `${horizon * 0.55}px`;
    createStarsAndFlakes();
    drawBackLayer();
    drawFrontLayer();
  }

  function placeScene({ hero, menu, wide }) {
    placeMoon(hero);
    let stage;
    if (wide) {
      horizon = height * 0.5;
      const left = Math.min(width * 0.55, Math.max(menu.right, hero.right) + 48);
      stage = { x: left, y: horizon + 24, width: width - left - 40, height: height - horizon - 64 };
    } else {
      // Portrait: the lake fills the gap between the title and the menu, with
      // the shore close enough to the demo that the lake does not look empty.
      horizon = Math.max(height * 0.2, Math.min(menu.top - 150, Math.max(hero.bottom + 12, menu.top - 320)));
      stage = { x: 16, y: horizon + 20, width: width - 32, height: menu.top - horizon - 36 };
    }
    board = null;
    if (!script) return;
    const columns = script.level.width - 2;
    const rows = script.level.height - 2;
    // Half a tile of headroom: lanterns and the floating Glim reach above the top row.
    const tile = Math.min(stage.width / columns, stage.height / (rows * TILT + 0.5), wide ? MAX_TILE_WIDE : MAX_TILE);
    if (tile < MIN_TILE) return;
    const boardHeight = rows * tile * TILT;
    board = {
      tile,
      x: stage.x + (stage.width - columns * tile) / 2,
      y: stage.y + tile * 0.5 + (stage.height - boardHeight - tile * 0.5) / 2,
    };
  }

  function getCellCenter(column, row) {
    // `column` and `row` count the level's border, which the scene does not draw.
    return {
      x: board.x + (column - 0.5) * board.tile,
      y: board.y + (row - 0.5) * board.tile * TILT,
    };
  }

  function getIndexCenter(index) {
    const { width: levelWidth } = script.level;
    return getCellCenter(index % levelWidth, Math.floor(index / levelWidth));
  }

  function createStarsAndFlakes() {
    const random = createRandom('glimmerglide-sky');
    const twinkleLimit = horizon - getMountainPeak() - 4;
    const count = Math.round(Math.min(220, (width * horizon) / 2600));
    stars = Array.from({ length: count }, () => ({
      x: random.getFloat() * width,
      y: Math.pow(random.getFloat(), 1.4) * horizon * 0.92,
      size: 0.4 + random.getFloat() * 1.1,
      alpha: 0.35 + random.getFloat() * 0.55,
      // Only stars above the mountains twinkle: the top layer is in front of them.
      twinkle: random.roll(0.18),
      phase: random.getFloat() * Math.PI * 2,
      speed: 0.8 + random.getFloat() * 1.6,
    }));
    for (const star of stars) star.twinkle &&= star.y < twinkleLimit;
    flakes = Array.from({ length: Math.round(Math.min(46, width / 18)) }, () => ({
      x: random.getFloat() * width,
      y: random.getFloat() * height,
      size: 0.6 + random.getFloat() * 1.3,
      fall: 9 + random.getFloat() * 14,
      sway: 6 + random.getFloat() * 12,
      phase: random.getFloat() * Math.PI * 2,
    }));
  }

  // ---------- Cached layers ----------

  function drawBackLayer() {
    const layer = back.getContext('2d');
    layer.setTransform(ratio, 0, 0, ratio, 0, 0);
    const sky = layer.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#040916');
    sky.addColorStop(0.55, '#0a1633');
    sky.addColorStop(1, '#1b3366');
    layer.fillStyle = sky;
    layer.fillRect(0, 0, width, height);
    for (const star of stars) {
      layer.globalAlpha = star.alpha;
      layer.fillStyle = '#eef4ff';
      layer.beginPath();
      layer.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      layer.fill();
    }
    layer.globalAlpha = 1;
    drawMoon(layer);
  }

  function placeMoon(hero) {
    const radius = Math.max(9, Math.min(24, Math.min(width, height) * 0.026));
    const x = width * 0.86;
    let y = Math.max(radius * 3, height * 0.08);
    const overlapsTitle = x + radius * 1.5 > hero.left && x - radius * 1.5 < hero.right
      && y + radius * 1.5 > hero.top && y - radius * 1.5 < hero.bottom;
    // Move the moon above the title, or leave it out if there is no room.
    if (overlapsTitle) y = hero.top - radius * 1.6;
    moon = y >= radius * 1.3 ? { x, y, radius } : null;
  }

  function drawMoon(layer) {
    if (!moon) return;
    const { x, y, radius } = moon;
    const halo = layer.createRadialGradient(x, y, radius, x, y, radius * 7);
    halo.addColorStop(0, 'rgba(220,236,255,0.16)');
    halo.addColorStop(1, 'rgba(220,236,255,0)');
    layer.fillStyle = halo;
    layer.fillRect(x - radius * 7, y - radius * 7, radius * 14, radius * 14);
    const disc = layer.createRadialGradient(x - radius * 0.35, y - radius * 0.35, radius * 0.1, x, y, radius);
    disc.addColorStop(0, '#fbfdff');
    disc.addColorStop(1, '#cbdcf2');
    layer.fillStyle = disc;
    layer.beginPath();
    layer.arc(x, y, radius, 0, Math.PI * 2);
    layer.fill();
    layer.fillStyle = 'rgba(120,145,190,0.18)';
    for (const [dx, dy, size] of [[0.3, -0.2, 0.22], [-0.25, 0.3, 0.16], [0.1, 0.45, 0.1]]) {
      layer.beginPath();
      layer.arc(x + dx * radius, y + dy * radius, size * radius, 0, Math.PI * 2);
      layer.fill();
    }
  }

  function drawFrontLayer() {
    const layer = front.getContext('2d');
    layer.setTransform(ratio, 0, 0, ratio, 0, 0);
    layer.clearRect(0, 0, width, height);
    const ranges = createMountainRanges();

    // The lake mirrors the far shore, squashed and dimmed.
    const lake = layer.createLinearGradient(0, horizon, 0, height);
    lake.addColorStop(0, '#1d3769');
    lake.addColorStop(0.3, '#10224a');
    lake.addColorStop(1, '#081331');
    layer.fillStyle = lake;
    layer.fillRect(0, horizon, width, height - horizon);
    layer.save();
    layer.beginPath();
    layer.rect(0, horizon, width, height - horizon);
    layer.clip();
    layer.globalAlpha = 0.32;
    layer.translate(0, horizon);
    layer.scale(1, -0.55);
    layer.translate(0, -horizon);
    drawMountains(layer, ranges);
    layer.restore();

    drawMountains(layer, ranges);
    drawShore(layer);
    drawIceGlints(layer);
    if (board) drawIcePatch(layer);
  }

  function createMountainRanges() {
    const random = createRandom('glimmerglide-shore');
    const scale = getMountainPeak();
    return [
      { color: ['#1a2f5f', '#0f1d42'], points: createRidge(random, scale, 1, 9) },
      { color: ['#0f1e45', '#0a1533'], points: createRidge(random, scale * 0.62, 0.55, 14) },
      { trees: createTrees(random, scale * 0.2) },
    ];
  }

  function getMountainPeak() {
    return Math.min(height * 0.15, 150);
  }

  function createRidge(random, peak, minimum, segments) {
    const points = [];
    for (let i = 0; i <= segments; i += 1) {
      const heightFactor = minimum * 0.35 + random.getFloat() * (1 - minimum * 0.35);
      points.push({ x: (i / segments) * width, y: horizon - peak * heightFactor });
    }
    return points;
  }

  function createTrees(random, maxHeight) {
    const trees = [];
    let x = -10;
    while (x < width + 10) {
      x += 4 + random.getFloat() * 16;
      // Trees grow in clusters with gaps between them.
      if (random.roll(0.25)) x += 30 + random.getFloat() * 60;
      trees.push({ x, size: maxHeight * (0.35 + random.getFloat() * 0.65) });
    }
    return trees;
  }

  function drawMountains(layer, ranges) {
    for (const range of ranges) {
      if (range.trees) {
        layer.fillStyle = '#070e24';
        for (const tree of range.trees) drawPine(layer, tree.x, horizon + 1, tree.size);
        continue;
      }
      const top = Math.min(...range.points.map((point) => point.y));
      const fill = layer.createLinearGradient(0, top, 0, horizon);
      fill.addColorStop(0, range.color[0]);
      fill.addColorStop(1, range.color[1]);
      layer.fillStyle = fill;
      layer.beginPath();
      layer.moveTo(0, horizon + 1);
      layer.lineTo(range.points[0].x, range.points[0].y);
      for (let i = 1; i < range.points.length; i += 1) {
        const previous = range.points[i - 1];
        const point = range.points[i];
        layer.quadraticCurveTo(previous.x + (point.x - previous.x) * 0.5, Math.min(previous.y, point.y) - 6, point.x, point.y);
      }
      layer.lineTo(width, horizon + 1);
      layer.closePath();
      layer.fill();
    }
  }

  function drawPine(layer, x, base, size) {
    const tiers = 3;
    for (let i = 0; i < tiers; i += 1) {
      const tierBase = base - (size * i) / (tiers + 0.6);
      const halfWidth = size * 0.32 * (1 - i * 0.22);
      layer.beginPath();
      layer.moveTo(x - halfWidth, tierBase);
      layer.lineTo(x, tierBase - size * 0.5);
      layer.lineTo(x + halfWidth, tierBase);
      layer.closePath();
      layer.fill();
    }
  }

  function drawShore(layer) {
    const band = layer.createLinearGradient(0, horizon, 0, horizon + 14);
    band.addColorStop(0, 'rgba(207,233,247,0.22)');
    band.addColorStop(1, 'rgba(207,233,247,0)');
    layer.fillStyle = band;
    layer.fillRect(0, horizon, width, 14);
    layer.fillStyle = 'rgba(207,233,247,0.35)';
    layer.fillRect(0, horizon, width, 1);
  }

  function drawIceGlints(layer) {
    const random = createRandom('glimmerglide-ice');
    const depth = height - horizon;
    for (let i = 0; i < 46; i += 1) {
      const t = random.getFloat();
      // Closer to the horizon the glints get shorter and thinner (perspective).
      const y = horizon + 6 + t * t * depth;
      const near = (y - horizon) / depth;
      const length = 14 + near * 160 * random.getFloat();
      layer.fillStyle = `rgba(207,233,247,${0.03 + random.getFloat() * 0.07})`;
      layer.fillRect(random.getFloat() * width - length / 2, y, length, Math.max(0.6, near * 1.6));
    }
  }

  function drawIcePatch(layer) {
    const { level } = script;
    const { tile } = board;
    const columns = level.width - 2;
    const rows = level.height - 2;
    const centerX = board.x + (columns * tile) / 2;
    const centerY = board.y + (rows * tile * TILT) / 2;
    // A moonlit pool of clear ice where the demo plays.
    layer.save();
    layer.translate(centerX, centerY);
    layer.scale(1, TILT);
    const pool = layer.createRadialGradient(0, 0, 0, 0, 0, columns * tile * 0.72);
    pool.addColorStop(0, 'rgba(169,211,238,0.16)');
    pool.addColorStop(1, 'rgba(169,211,238,0)');
    layer.fillStyle = pool;
    layer.beginPath();
    layer.arc(0, 0, columns * tile * 0.72, 0, Math.PI * 2);
    layer.fill();
    layer.restore();

    const gap = Math.max(1.5, tile * 0.05);
    for (let row = 1; row <= rows; row += 1) {
      for (let column = 1; column <= columns; column += 1) {
        const symbol = level.tiles[row * level.width + column];
        const { x, y } = getCellCenter(column, row);
        if (getTile(symbol).solid) continue;
        layer.fillStyle = 'rgba(207,233,247,0.075)';
        layer.strokeStyle = 'rgba(207,233,247,0.13)';
        layer.lineWidth = 1;
        traceRoundRect(layer, x - tile / 2 + gap, y - (tile * TILT) / 2 + gap, tile - gap * 2, tile * TILT - gap * 2, tile * 0.1);
        layer.fill();
        layer.stroke();
      }
    }
    for (let row = 1; row <= rows; row += 1) {
      for (let column = 1; column <= columns; column += 1) {
        const symbol = level.tiles[row * level.width + column];
        if (!getTile(symbol).solid) continue;
        const { x, y } = getCellCenter(column, row);
        drawBoulder(layer, x, y, tile);
      }
    }
  }

  // ---------- Demo ----------

  function createDemoState() {
    return {
      phase: 'intro',
      phaseTime: 0,
      moveIndex: 0,
      progress: 0,
      position: script ? script.level.start : 0,
      collected: new Set(),
      glimAlpha: 0,
      sparkAlpha: 0,
      happy: false,
      look: { dx: 0, dy: 0 },
      bump: 0,
    };
  }

  function updateDemo(dt) {
    if (!script || !board) return;
    demo.phaseTime += dt;
    demo.bump = Math.max(0, demo.bump - dt * 5);
    switch (demo.phase) {
      case 'intro':
        demo.glimAlpha = Math.min(1, demo.phaseTime / FADE_TIME);
        demo.sparkAlpha = Math.min(1, demo.phaseTime / FADE_TIME);
        if (demo.phaseTime >= INTRO_TIME) setPhase('pause');
        break;
      case 'pause': {
        const move = script.moves[demo.moveIndex];
        // Glim glances in the direction of the next slide just before it starts.
        if (demo.phaseTime > PAUSE_BETWEEN_MOVES * 0.45) demo.look = { dx: move.dx, dy: move.dy };
        if (demo.phaseTime >= PAUSE_BETWEEN_MOVES) setPhase('slide');
        break;
      }
      case 'slide':
        updateSlide();
        break;
      case 'won':
        if (demo.phaseTime >= WIN_HOLD) setPhase('fade-out');
        break;
      case 'fade-out':
        demo.glimAlpha = Math.max(0, 1 - demo.phaseTime / FADE_TIME);
        if (demo.phaseTime >= FADE_TIME) {
          const fresh = createDemoState();
          Object.assign(demo, fresh);
        }
        break;
      default:
        break;
    }
  }

  function setPhase(phase) {
    demo.phase = phase;
    demo.phaseTime = 0;
  }

  function updateSlide() {
    const move = script.moves[demo.moveIndex];
    const distance = move.cells.length - 1;
    const duration = Math.max(0.24, distance / SLIDE_SPEED);
    const t = Math.min(1, demo.phaseTime / duration);
    // Quick push, then the ice carries Glim and friction slows the end.
    demo.progress = distance * (1 - (1 - t) * (1 - t));
    demo.look = { dx: move.dx, dy: move.dy };
    const center = getSlidePoint(move, demo.progress);
    trail.push({ x: center.x, y: center.y, time: clock });
    for (const collect of move.collects) {
      if (!demo.collected.has(collect.index) && demo.progress >= collect.distance - 0.35) {
        demo.collected.add(collect.index);
        const at = getIndexCenter(collect.index);
        createBurst(at.x, at.y - board.tile * 0.25, 10, 1);
      }
    }
    if (t < 1) return;
    demo.position = move.cells[distance];
    demo.progress = 0;
    demo.bump = 1;
    demo.moveIndex += 1;
    if (move.won) {
      demo.happy = true;
      demo.look = { dx: 0, dy: 0 };
      const at = getIndexCenter(demo.position);
      createBurst(at.x, at.y - board.tile * 0.4, 22, 1.6);
      setPhase('won');
    } else {
      setPhase('pause');
    }
  }

  function getSlidePoint(move, progress) {
    const step = Math.min(Math.floor(progress), move.cells.length - 2);
    const from = getIndexCenter(move.cells[Math.max(0, step)]);
    const to = getIndexCenter(move.cells[Math.max(0, step) + 1] ?? move.cells[step]);
    const t = progress - step;
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  }

  function createBurst(x, y, count, strength) {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = board.tile * (0.9 + Math.random() * 1.1) * strength;
      particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.7 - board.tile * 0.6, life: 0, maxLife: 0.6 + Math.random() * 0.5 });
    }
  }

  // ---------- Frame ----------

  function drawFrame(time, dt) {
    if (!width) return;
    drawAurora(time);
    reflectionContext.clearRect(0, 0, reflection.width, reflection.height);
    reflectionContext.drawImage(aurora, 0, 0);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawTwinkles(time);
    if (board && script) drawDemo(time, dt);
    drawSnow(time, dt);
  }

  function drawAurora(time) {
    const scale = auroraScale;
    auroraContext.setTransform(1, 0, 0, 1, 0, 0);
    auroraContext.clearRect(0, 0, aurora.width, aurora.height);
    const step = Math.max(3, width / 240);
    const breathing = 0.82 + Math.sin(time * 0.13) * 0.18;
    AURORA_RIBBONS.forEach((ribbon, ribbonIndex) => {
      auroraContext.fillStyle = auroraGradients[ribbonIndex];
      for (let x = -step; x < width + step; x += step) {
        const u = x / width;
        const top = horizon * (ribbon.base
          + ribbon.amp * Math.sin(u * ribbon.freq * Math.PI * 2 + time * ribbon.speed * 6 + ribbon.phase)
          + ribbon.amp * 0.5 * Math.sin(u * ribbon.freq * 5.3 - time * ribbon.speed * 9));
        const depth = horizon * ribbon.depth * (0.55 + 0.45 * Math.sin(u * 7.1 + time * 0.3 + ribbon.phase));
        // Rays: brightness varies along the ribbon and drifts slowly.
        const rays = 0.62 + 0.38 * Math.sin(x * 0.07 + time * 0.7 + ribbon.phase) * Math.sin(x * 0.023 - time * 0.4);
        auroraContext.globalAlpha = Math.max(0, ribbon.alpha * rays * breathing);
        // One gradient in unit space, stretched per column by the transform.
        auroraContext.setTransform(scale, 0, 0, scale * depth, x * scale, top * scale);
        auroraContext.fillRect(0, 0, step + 0.5, 1);
      }
    });
    auroraContext.globalAlpha = 1;
  }

  function drawTwinkles(time) {
    context.fillStyle = '#ffffff';
    for (const star of stars) {
      if (!star.twinkle) continue;
      const glow = Math.max(0, Math.sin(time * star.speed + star.phase));
      if (glow < 0.05) continue;
      context.globalAlpha = glow * 0.7;
      context.beginPath();
      context.arc(star.x, star.y, star.size * (1 + glow), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawDemo(time, dt) {
    const { tile } = board;
    drawTrail();
    const drawables = [];
    const sparksTotal = script.moves.reduce((total, move) => total + move.collects.length, 0);
    const lit = demo.collected.size === sparksTotal && demo.phase !== 'intro';
    script.level.tiles.forEach((symbol, index) => {
      const definition = getTile(symbol);
      if (definition.collectible && !demo.collected.has(index)) {
        const { x, y } = getIndexCenter(index);
        drawables.push({ y, draw: () => drawSpark(x, y, index, time) });
      } else if (definition.goal) {
        const { x, y } = getIndexCenter(index);
        drawables.push({ y, draw: () => drawLantern(x, y, index, time, lit) });
      }
    });
    const glim = getGlimPoint();
    drawables.push({ y: glim.y + 0.01, draw: () => drawDemoGlim(glim.x, glim.y, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const drawable of drawables) drawable.draw();
    drawParticles(dt, tile);
  }

  function getGlimPoint() {
    if (demo.phase === 'slide') return getSlidePoint(script.moves[demo.moveIndex], demo.progress);
    return getIndexCenter(demo.position);
  }

  function drawSpark(x, y, index, time) {
    const size = board.tile * 0.95;
    context.save();
    context.globalAlpha = demo.sparkAlpha;
    drawGroundGlow(x, y, size * 0.5, 'rgba(255,211,107,0.22)');
    // Sparks hover a little above the ice.
    drawObject(context, '*', x - size / 2, y - size * 0.78 + Math.sin(time * 2 + index) * size * 0.04, size, index, time);
    context.restore();
  }

  function drawLantern(x, y, index, time, lit) {
    const size = board.tile * 1.1;
    if (lit) drawGroundGlow(x, y, size * 0.9, 'rgba(255,195,90,0.32)');
    drawObject(context, 'O', x - size / 2, y - size * 0.86, size, index, time, { lit });
  }

  function drawDemoGlim(x, y, time) {
    if (demo.glimAlpha <= 0) return;
    const size = board.tile;
    const sliding = demo.phase === 'slide';
    const float = size * 0.32 + Math.sin(time * 2.2) * size * 0.03;
    context.save();
    context.globalAlpha = demo.glimAlpha;
    drawGroundGlow(x, y, size * 0.62, 'rgba(255,190,90,0.34)');
    context.restore();
    drawGlim(context, x, y - float, size, {
      dx: demo.look.dx,
      dy: demo.look.dy,
      squash: sliding ? 0.7 : demo.bump * 0.5,
      alpha: demo.glimAlpha,
      time,
      happy: demo.happy,
    });
  }

  function drawGroundGlow(x, y, radius, color) {
    context.save();
    context.translate(x, y);
    context.scale(1, TILT * 0.6);
    const glow = context.createRadialGradient(0, 0, 0, 0, 0, radius);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawTrail() {
    trail = trail.filter((point) => clock - point.time < TRAIL_LIFE);
    if (trail.length < 2) return;
    context.save();
    context.globalCompositeOperation = 'lighter';
    context.lineCap = 'round';
    for (let i = 1; i < trail.length; i += 1) {
      const previous = trail[i - 1];
      const point = trail[i];
      const fade = 1 - (clock - point.time) / TRAIL_LIFE;
      // Points from different slides are not connected.
      if (Math.hypot(point.x - previous.x, point.y - previous.y) > board.tile * 1.5) continue;
      context.strokeStyle = `rgba(255,190,90,${0.3 * fade})`;
      context.lineWidth = board.tile * 0.2 * fade;
      context.beginPath();
      context.moveTo(previous.x, previous.y);
      context.lineTo(point.x, point.y);
      context.stroke();
    }
    context.restore();
  }

  function drawParticles(dt, tile) {
    if (particles.length === 0) return;
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (const particle of particles) {
      particle.life += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += tile * 2.2 * dt;
      particle.vx *= 1 - dt * 2.5;
      const fade = 1 - particle.life / particle.maxLife;
      if (fade <= 0) continue;
      context.fillStyle = `rgba(255,220,140,${fade})`;
      context.beginPath();
      context.arc(particle.x, particle.y, Math.max(0.8, tile * 0.05 * fade), 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    particles = particles.filter((particle) => particle.life < particle.maxLife);
  }

  function drawSnow(time, dt) {
    context.fillStyle = 'rgba(238,244,255,0.55)';
    for (const flake of flakes) {
      flake.y += flake.fall * dt;
      if (flake.y > height + 4) {
        flake.y = -4;
      }
      const x = flake.x + Math.sin(time * 0.6 + flake.phase) * flake.sway;
      context.beginPath();
      context.arc(x, flake.y, flake.size, 0, Math.PI * 2);
      context.fill();
    }
  }

  return {
    start,
    stop,
    /** Number of animation frames drawn so far (used by the browser tests). */
    getFrameCount: () => frames,
  };
}

function createLayer(container, className) {
  const layer = document.createElement('canvas');
  layer.className = className;
  container.append(layer);
  return layer;
}

function createRibbonGradient(context, rgb) {
  // Unit-space gradient: each aurora column stretches it to its own height.
  const gradient = context.createLinearGradient(0, 0, 0, 1);
  gradient.addColorStop(0, `rgba(${rgb},0)`);
  gradient.addColorStop(0.12, `rgba(${rgb},1)`);
  gradient.addColorStop(0.45, `rgba(${rgb},0.35)`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  return gradient;
}

function drawBoulder(context, x, y, tile) {
  const width = tile * 0.4;
  const rise = tile * 0.34;
  context.fillStyle = 'rgba(4,10,28,0.45)';
  context.beginPath();
  context.ellipse(x, y + tile * 0.04, width * 1.1, width * 0.32, 0, 0, Math.PI * 2);
  context.fill();
  const body = context.createLinearGradient(x, y - rise, x, y);
  body.addColorStop(0, '#5a6a93');
  body.addColorStop(1, '#27324f');
  context.fillStyle = body;
  context.beginPath();
  context.moveTo(x - width, y);
  context.bezierCurveTo(x - width, y - rise * 0.9, x - width * 0.3, y - rise * 1.15, x + width * 0.1, y - rise);
  context.bezierCurveTo(x + width * 0.7, y - rise * 0.9, x + width, y - rise * 0.5, x + width, y);
  context.closePath();
  context.fill();
  // Snow cap.
  context.fillStyle = 'rgba(232,243,252,0.85)';
  context.beginPath();
  context.moveTo(x - width * 0.62, y - rise * 0.72);
  context.bezierCurveTo(x - width * 0.4, y - rise * 1.08, x + width * 0.25, y - rise * 1.12, x + width * 0.6, y - rise * 0.78);
  context.quadraticCurveTo(x, y - rise * 0.6, x - width * 0.62, y - rise * 0.72);
  context.fill();
}
