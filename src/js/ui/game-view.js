/**
 * One playable board: owns the game state, the undo stack, the animation of
 * engine steps, particles and sound. Screens (main.js) wire it to the DOM.
 */

import { applyMove, createInitialState, getPortals, getMovers } from '../core/engine.js';
import { getPatrolTrack, getShadePosition, isTouchingShade } from '../core/enemies.js';
import { solveLevel } from '../core/solver.js';
import { countSparks } from '../core/level.js';
import { getRunDuration, getRunPosition } from '../core/timing.js';
import { createBoardRenderer } from './renderer.js';
import { attachGameInput } from './input.js';
import { playSound } from './audio.js';

const HINT_MAX_STATES = 120000;
const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

/** Seconds during which drift shades cannot touch Glim after undo or restart. */
const SHADE_GRACE = 0.8;

/**
 * callbacks: handleChange({ moves, sparksLeft, status, canUndo }), handleWin(state),
 * handleLost(state) (fell into water or was snuffed), handleAction(name) for
 * keys like back, handleHintClear().
 */
export function createGameView({ canvas, surface, callbacks }) {
  const renderer = createBoardRenderer(canvas);
  let level = null;
  let portals = null;
  let state = null;
  let history = [];
  let display = null;
  let animation = null;
  let pendingDirection = null;
  let particles = [];
  let ripples = [];
  let hintDirection = null;
  let active = false;
  let frame = 0;
  let lastTime = 0;
  let glimLook = { dx: 0, dy: 1 };
  let bumpTime = -1;
  let totalSparks = 0;
  let patrols = [];
  let shadeTracks = [];
  // Real-time clock of the drift shades; runs only while the level is played.
  let shadeTime = 0;
  let graceUntil = 0;

  const detachInput = attachGameInput(surface, {
    isActive: () => active && !document.querySelector('dialog[open]'),
    handleDirection: (direction) => move(direction),
    handleAction: (name) => {
      if (name === 'undo') undo();
      else if (name === 'restart') restart();
      else callbacks.handleAction?.(name);
    },
    getGlimCenter: () => (state ? renderer.getCellCenter(state.pos) : null),
  });

  const resizeObserver = new ResizeObserver(() => renderer.resize());
  resizeObserver.observe(canvas.parentElement);

  function load(nextLevel) {
    level = nextLevel;
    portals = getPortals(level);
    totalSparks = countSparks(level.tiles);
    renderer.setLevel(level);
    history = [];
    const enemies = level.enemies ?? [];
    patrols = enemies.map((enemy) => {
      const { cells } = getPatrolTrack(level, enemy);
      return { kind: enemy.kind, from: getCellPosition(cells[0]), to: getCellPosition(cells[cells.length - 1]) };
    });
    shadeTracks = enemies.filter((enemy) => enemy.kind === 'shade').map((enemy) => getPatrolTrack(level, enemy));
    shadeTime = 0;
    graceUntil = 0;
    setState(createInitialState(level));
    glimLook = { dx: 0, dy: 1 };
    emitChange();
  }

  function start() {
    active = true;
    renderer.resize();
    lastTime = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    active = false;
    cancelAnimationFrame(frame);
    animation = null;
    pendingDirection = null;
  }

  function setState(next) {
    state = next;
    animation = null;
    pendingDirection = null;
    particles = [];
    ripples = [];
    hintDirection = null;
    display = createDisplay(state);
  }

  function createDisplay(source) {
    return {
      tiles: source.tiles.slice(),
      blocks: source.blocks.map((index) => ({ x: index % level.width, y: Math.floor(index / level.width), sink: 0 })),
      glim: {
        x: source.pos % level.width,
        y: Math.floor(source.pos / level.width),
        alpha: source.status === 'fallen' || source.status === 'snuffed' ? 0 : 1,
        scale: 1,
        squash: 0,
        happy: source.status === 'won',
      },
      lit: source.sparksLeft === 0,
      enemies: getMovers(level).map((enemy, index) => ({
        kind: enemy.kind,
        ...getCellPosition(source.enemies[index].pos),
        ...getHeading(source.enemies[index].dir),
      })),
    };
  }

  function getCellPosition(index) {
    return { x: index % level.width, y: Math.floor(index / level.width) };
  }

  function move(direction) {
    if (!state || state.status !== 'playing') return;
    if (animation) {
      pendingDirection = direction;
      return;
    }
    const result = applyMove(level, state, direction, portals);
    hintDirection = null;
    callbacks.handleHintClear?.();
    if (!result.changed) {
      const vector = getVector(direction);
      glimLook = { dx: vector.dx, dy: vector.dy };
      bumpTime = performance.now();
      playSound('bump');
      return;
    }
    history.push(state);
    const previous = state;
    state = result.state;
    animation = createAnimation(previous, result.steps, direction);
    emitChange();
  }

  function undo() {
    if (history.length === 0) return;
    finishAnimationNow();
    setState(history.pop());
    graceUntil = shadeTime + SHADE_GRACE;
    playSound('undo');
    emitChange();
  }

  function restart() {
    if (!level || (state.moves === 0 && state.status === 'playing')) return;
    finishAnimationNow();
    history.push(state);
    setState(createInitialState(level));
    shadeTime = 0;
    graceUntil = SHADE_GRACE;
    playSound('undo');
    emitChange();
  }

  /** Compute the next optimal move. Returns 'thinking' first via callback. */
  function requestHint() {
    if (!state || state.status !== 'playing') return Promise.resolve({ kind: 'none' });
    finishAnimationNow();
    return new Promise((resolve) => {
      // Let the "thinking" message paint before the (blocking) search.
      setTimeout(() => {
        const solution = solveLevel(level, { state, maxStates: HINT_MAX_STATES });
        if (solution.solvable) {
          hintDirection = solution.path[0];
          resolve({ kind: 'move', direction: hintDirection });
        } else {
          resolve({ kind: solution.truncated ? 'too-hard' : 'none' });
        }
      }, 40);
    });
  }

  function finishAnimationNow() {
    if (!animation) return;
    animation = null;
    pendingDirection = null;
    display = createDisplay(state);
  }

  function emitChange() {
    callbacks.handleChange?.({
      moves: state.moves,
      sparksLeft: state.sparksLeft,
      status: state.status,
      canUndo: history.length > 0,
    });
  }

  // ----- Animation -----

  function createAnimation(previous, steps, direction) {
    const phases = [];
    let run = null;
    // Enemy positions (cell indices) as the steps unfold.
    let enemyFrame = (previous.enemies ?? []).map((enemy) => enemy.pos);
    const applyEnemyMoves = (moves) => {
      const next = enemyFrame.slice();
      for (const { index, to } of moves) next[index] = to;
      return next;
    };
    for (const step of steps) {
      if (step.kind === 'move') {
        if (!run) {
          run = { type: 'run', points: [getCellPosition(step.from)], events: [], frames: [enemyFrame] };
          phases.push(run);
        }
        run.points.push(getCellPosition(step.to));
      } else if (step.kind === 'tick' && run) {
        // Wisps move in step with Glim: one frame per tile of the run.
        enemyFrame = applyEnemyMoves(step.moves);
        run.frames.push(enemyFrame);
      } else if (step.kind === 'flutter') {
        run = null;
        const from = enemyFrame;
        enemyFrame = applyEnemyMoves(step.moves);
        phases.push({ type: 'flutter', from, to: enemyFrame });
      } else if (step.kind === 'teleport') {
        run = null;
        phases.push({ type: 'teleport', from: getCellPosition(step.from), to: getCellPosition(step.to) });
      } else if (step.kind === 'push') {
        run = null;
        phases.push({ type: 'push', step, from: getCellPosition(step.from), to: getCellPosition(step.to) });
      } else if (run) {
        run.events.push({ at: run.points.length - 1, step });
      } else {
        phases.push({ type: 'instant', step });
      }
    }
    const speed = reducedMotion?.matches ? 0.45 : 1;
    for (const phase of phases) {
      if (phase.type === 'run') {
        const distance = phase.points.length - 1;
        phase.duration = getRunDuration(distance) * speed;
      } else if (phase.type === 'teleport') {
        phase.duration = 300 * speed;
      } else if (phase.type === 'flutter') {
        phase.duration = 220 * speed;
      } else if (phase.type === 'push') {
        const distance = Math.abs(phase.to.x - phase.from.x) + Math.abs(phase.to.y - phase.from.y);
        phase.duration = (80 + 55 * distance + (phase.step.sunk ? 260 : 0)) * speed;
      } else {
        phase.duration = 0;
      }
    }
    const vector = getVector(direction);
    glimLook = { dx: vector.dx, dy: vector.dy };
    return { phases, index: 0, elapsed: 0, fired: 0, previous, direction, started: false };
  }

  function updateAnimation(dt) {
    if (!animation) return;
    let remaining = dt;
    while (animation && remaining >= 0) {
      const phase = animation.phases[animation.index];
      if (!phase) {
        completeAnimation();
        return;
      }
      if (!animation.started) {
        startPhase(phase);
        animation.started = true;
      }
      const leftInPhase = phase.duration - animation.elapsed;
      if (remaining < leftInPhase) {
        animation.elapsed += remaining;
        updatePhase(phase, animation.elapsed / phase.duration);
        return;
      }
      remaining -= Math.max(0, leftInPhase);
      updatePhase(phase, 1);
      animation.index += 1;
      animation.elapsed = 0;
      animation.fired = 0;
      animation.started = false;
      if (remaining === 0 && animation.phases[animation.index] === undefined) {
        completeAnimation();
        return;
      }
    }
  }

  function startPhase(phase) {
    if (phase.type === 'instant') {
      fireStep(phase.step);
    } else if (phase.type === 'run') {
      playSound('slide', { distance: phase.points.length - 1 });
      const first = phase.points[0];
      const second = phase.points[1];
      glimLook = { dx: Math.sign(second.x - first.x), dy: Math.sign(second.y - first.y) };
    } else if (phase.type === 'teleport') {
      playSound('teleport');
      spawnBurst(phase.from.x, phase.from.y, 10, '#d8c2ff', 0.06);
    } else if (phase.type === 'push') {
      playSound('push');
    }
  }

  function updatePhase(phase, progress) {
    const glim = display.glim;
    if (phase.type === 'run') {
      const distance = phase.points.length - 1;
      const position = getRunPosition(progress, distance);
      const eased = position / distance;
      const lower = Math.min(distance - 1, Math.floor(position));
      const fraction = position - lower;
      const a = phase.points[lower];
      const b = phase.points[lower + 1];
      glim.x = a.x + (b.x - a.x) * fraction;
      glim.y = a.y + (b.y - a.y) * fraction;
      const last = phase.frames.length - 1;
      setEnemyPositions(phase.frames[Math.min(lower, last)], phase.frames[Math.min(lower + 1, last)], fraction);
      glimLook = { dx: Math.sign(b.x - a.x), dy: Math.sign(b.y - a.y) };
      glim.squash = progress < 1 ? 0.55 * (1 - eased) + 0.25 : 0;
      // Fire events for every point reached so far.
      while (animation.fired < phase.events.length && phase.events[animation.fired].at <= position + 1e-6) {
        fireStep(phase.events[animation.fired].step);
        animation.fired += 1;
      }
      if (Math.random() < 0.5 && progress < 1) {
        particles.push({ x: glim.x, y: glim.y + 0.25, vx: -glimLook.dx * 0.4, vy: -glimLook.dy * 0.4, life: 0, max: 380, size: 0.05, color: '#ffffff' });
      }
    } else if (phase.type === 'flutter') {
      setEnemyPositions(phase.from, phase.to, 1 - (1 - progress) ** 2);
    } else if (phase.type === 'teleport') {
      if (progress < 0.5) {
        glim.x = phase.from.x;
        glim.y = phase.from.y;
        glim.scale = 1 - progress * 2;
      } else {
        if (glim.x !== phase.to.x || glim.y !== phase.to.y) spawnBurst(phase.to.x, phase.to.y, 10, '#d8c2ff', 0.06);
        glim.x = phase.to.x;
        glim.y = phase.to.y;
        glim.scale = (progress - 0.5) * 2;
      }
      if (progress >= 1) glim.scale = 1;
    } else if (phase.type === 'push') {
      const block = display.blocks.find((item) => item.x === phase.from.x && item.y === phase.from.y && !item.moving) ?? phase.block;
      if (!block) return;
      phase.block = block;
      block.moving = true;
      const distance = Math.abs(phase.to.x - phase.from.x) + Math.abs(phase.to.y - phase.from.y);
      const travelShare = phase.step.sunk ? (phase.duration - 260 * (reducedMotion?.matches ? 0.45 : 1)) / phase.duration : 1;
      const travel = Math.min(1, progress / travelShare);
      const eased = 1 - (1 - travel) ** 2;
      block.x = phase.from.x + (phase.to.x - phase.from.x) * eased;
      block.y = phase.from.y + (phase.to.y - phase.from.y) * eased;
      if (phase.step.sunk && travel >= 1) {
        if (!phase.splashed) {
          phase.splashed = true;
          playSound('sink');
          spawnBurst(phase.to.x, phase.to.y, 14, '#7fc8ff', 0.07);
          spawnRipple(phase.to.x, phase.to.y);
        }
        block.sink = (progress - travelShare) / (1 - travelShare);
      }
      if (progress >= 1) {
        block.moving = false;
        if (phase.step.sunk) {
          display.blocks = display.blocks.filter((item) => item !== block);
          display.tiles[phase.step.to] = '.';
          spawnBurst(phase.to.x, phase.to.y, 8, '#ffffff', 0.05);
        }
      }
      if (distance === 0) block.moving = false;
    }
  }

  /** Move the displayed wisps and moths between two frames of cell indices. */
  function setEnemyPositions(from, to, fraction) {
    display.enemies.forEach((enemy, index) => {
      const a = getCellPosition(from[index]);
      const b = getCellPosition(to[index]);
      enemy.x = a.x + (b.x - a.x) * fraction;
      enemy.y = a.y + (b.y - a.y) * fraction;
      if (a.x !== b.x || a.y !== b.y) {
        enemy.dx = Math.sign(b.x - a.x);
        enemy.dy = Math.sign(b.y - a.y);
      }
    });
  }

  function fireStep(step) {
    switch (step.kind) {
      case 'collect': {
        display.tiles[step.at] = '.';
        const { x, y } = getCellPosition(step.at);
        spawnBurst(x, y, 14, '#ffd36b', 0.07);
        playSound('collect', { index: totalSparks - step.left - 1 });
        if (step.left === 0) {
          display.lit = true;
          setTimeout(() => playSound('lit'), 140);
        }
        break;
      }
      case 'break': {
        display.tiles[step.at] = '~';
        const { x, y } = getCellPosition(step.at);
        spawnBurst(x, y, 10, '#e8f6ff', 0.05);
        spawnRipple(x, y);
        playSound('crack');
        break;
      }
      case 'turn':
        playSound('turn');
        break;
      case 'stop':
        if (step.tile === 'snow') {
          const { x, y } = getCellPosition(step.at);
          spawnBurst(x, y, 8, '#ffffff', 0.06);
          playSound('snow');
        }
        break;
      case 'bump':
      case 'dizzy':
        bumpTime = performance.now();
        playSound('bump');
        break;
      case 'snuff': {
        const { x, y } = getCellPosition(step.at);
        spawnBurst(x, y, 16, '#5b4d93', 0.07);
        spawnBurst(x, y, 8, '#ffd9a0', 0.04);
        playSound('snuff');
        display.glim.alpha = 0;
        break;
      }
      case 'fall': {
        const { x, y } = getCellPosition(step.at);
        spawnBurst(x, y, 18, '#7fc8ff', 0.07);
        spawnRipple(x, y);
        playSound('splash');
        display.glim.alpha = 0;
        break;
      }
      case 'win': {
        display.glim.happy = true;
        const { x, y } = getCellPosition(state.pos);
        spawnBurst(x, y, 30, '#ffe3a3', 0.08);
        playSound('win');
        break;
      }
      default:
        break;
    }
  }

  function completeAnimation() {
    animation = null;
    display = { ...createDisplay(state), lit: state.sparksLeft === 0 };
    if (state.status === 'won') {
      setTimeout(() => callbacks.handleWin?.(state), reducedMotion?.matches ? 200 : 750);
      return;
    }
    if (state.status === 'fallen' || state.status === 'snuffed') {
      setTimeout(() => callbacks.handleLost?.(state), 450);
      return;
    }
    if (pendingDirection) {
      const direction = pendingDirection;
      pendingDirection = null;
      move(direction);
    }
  }

  function spawnBurst(x, y, count, color, size) {
    const amount = reducedMotion?.matches ? Math.ceil(count / 3) : count;
    for (let i = 0; i < amount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.6 + Math.random() * 1.6;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        max: 450 + Math.random() * 400,
        size: size * (0.5 + Math.random()),
        color,
      });
    }
  }

  function spawnRipple(x, y) {
    // Expanding rings are pure decoration; leave them out for reduced motion.
    if (reducedMotion?.matches) return;
    ripples.push({ x, y, age: 0 });
  }

  function updateParticles(dt) {
    ripples = ripples.filter((ripple) => {
      ripple.age += dt / 900;
      return ripple.age < 1;
    });
    const seconds = dt / 1000;
    particles = particles.filter((particle) => {
      particle.life += dt;
      particle.x += particle.vx * seconds;
      particle.y += particle.vy * seconds;
      particle.vx *= 0.92;
      particle.vy *= 0.92;
      particle.alpha = 1 - particle.life / particle.max;
      return particle.life < particle.max;
    });
  }

  function tick(now) {
    if (!active) return;
    // The frame timestamp can be slightly older than the time start() saw.
    const dt = Math.max(0, Math.min(64, now - lastTime));
    lastTime = now;
    updateAnimation(dt);
    updateParticles(dt);
    const shades = updateShades(dt);
    const sinceBump = now - bumpTime;
    const bumpSquash = sinceBump < 160 ? Math.sin((sinceBump / 160) * Math.PI) * 0.35 : 0;
    renderer.render(
      {
        tiles: display.tiles,
        blocks: display.blocks,
        glim: {
          ...display.glim,
          dx: glimLook.dx,
          dy: glimLook.dy,
          squash: Math.max(display.glim.squash ?? 0, bumpSquash),
        },
        lit: display.lit,
        particles,
        ripples,
        enemies: [...display.enemies, ...shades],
        patrols,
        hint: animation ? null : hintDirection,
      },
      now / 1000,
    );
    frame = requestAnimationFrame(tick);
  }

  /**
   * Drift shades glide on a clock that runs while the level is being played
   * (also during a slide) and no dialog is open. A touch snuffs Glim, even in
   * the middle of a slide.
   */
  function updateShades(dt) {
    if (shadeTracks.length === 0) return [];
    const running = (state.status === 'playing' || animation) && !document.querySelector('dialog[open]');
    if (running) shadeTime += dt / 1000;
    const shades = shadeTracks.map((track) => ({ kind: 'shade', ...getShadePosition(level, track, shadeTime) }));
    if (running && shadeTime >= graceUntil && display.glim.alpha > 0 && isTouchingShade(shades, display.glim)) {
      snuffByShade();
    }
    return shades;
  }

  /**
   * The engine already applied the whole move, including sparks Glim has not
   * reached yet, so the lost state is built from what the player sees.
   */
  function snuffByShade() {
    const at = Math.round(display.glim.y) * level.width + Math.round(display.glim.x);
    // Touched while standing still: keep the living state, so undo puts Glim
    // back on this tile (protected by the grace period). During a slide the
    // state before the move is already on the history.
    if (!animation) history.push(state);
    const tiles = display.tiles.slice();
    state = Object.freeze({
      ...state,
      tiles: Object.freeze(tiles),
      pos: at,
      blocks: Object.freeze(display.blocks.filter((block) => !block.moving || block.sink < 1)
        .map((block) => Math.round(block.y) * level.width + Math.round(block.x))),
      sparksLeft: countSparks(tiles),
      status: 'snuffed',
    });
    animation = null;
    pendingDirection = null;
    display.glim.x = at % level.width;
    display.glim.y = Math.floor(at / level.width);
    fireStep({ kind: 'snuff', at });
    emitChange();
    setTimeout(() => callbacks.handleLost?.(state), 450);
  }

  function destroy() {
    stop();
    detachInput();
    resizeObserver.disconnect();
  }

  return {
    load,
    start,
    stop,
    move,
    undo,
    restart,
    requestHint,
    destroy,
    getState: () => state,
    getLevel: () => level,
    isAnimating: () => Boolean(animation),
  };
}

function getHeading(direction) {
  const vector = getVector(direction);
  return { dx: vector.dx, dy: vector.dy };
}

function getVector(direction) {
  return { up: { dx: 0, dy: -1 }, right: { dx: 1, dy: 0 }, down: { dx: 0, dy: 1 }, left: { dx: -1, dy: 0 } }[direction];
}
