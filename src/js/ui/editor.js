/**
 * In-game level editor. Levels are edited as rows of tile symbols (the same
 * format as the files in levels/), checked with the solver and shared as a
 * link (#/custom/<base64url>) or copied as text for a pull request.
 */

import { parseLevel, encodeLevelForUrl, getGridRows, MAX_SIZE, MIN_SIZE } from '../core/level.js';
import { solveLevel } from '../core/solver.js';
import { getTile, PALETTE, ENEMY_SYMBOLS } from '../core/tiles.js';
import { createBoardRenderer } from './renderer.js';
import { drawTileIcon } from './tile-art.js';
import { translate } from './i18n.js';
import { getEditorDraft, setEditorDraft } from './storage.js';
import { playSound } from './audio.js';

const DEFAULT_ROWS = [
  '########',
  '#@.....#',
  '#......#',
  '#..#...#',
  '#....*.#',
  '#......#',
  '#.*....#',
  '#...#..#',
  '#.....O#',
  '########',
];

/**
 * elements: { canvas, palette, tool, width, height, name, author, test,
 * check, result, share, exportButton, text, clear }
 * callbacks: { handleTest(encoded), confirm(message) → Promise<boolean>, showToast(message) }
 */
export function createEditor(elements, callbacks) {
  const renderer = createBoardRenderer(elements.canvas);
  let rows = [];
  let tool = '#';
  let painting = null;
  let active = false;
  let frame = 0;
  let saveTimer = 0;
  let cursor = -1;

  loadDraft();
  buildPalette();
  bindEvents();

  const resizeObserver = new ResizeObserver(() => renderer.resize());
  resizeObserver.observe(elements.canvas.parentElement);

  function loadDraft() {
    const draft = getEditorDraft();
    rows = DEFAULT_ROWS.slice();
    if (draft) {
      try {
        const level = parseLevel(draft.text ?? '', 'draft');
        rows = getGridRows(level).map((row) => row.padEnd(level.width, ' '));
        elements.name.value = level.meta.title?.en ?? '';
        elements.author.value = level.meta.author ?? '';
      } catch {
        rows = (draft.rows ?? DEFAULT_ROWS).slice();
      }
    }
    syncSizeInputs();
  }

  function getWidth() {
    return Math.max(...rows.map((row) => row.length));
  }

  function syncSizeInputs() {
    elements.width.value = getWidth();
    elements.height.value = rows.length;
    renderer.setLevel({ width: getWidth(), height: rows.length });
  }

  function buildPalette() {
    elements.palette.replaceChildren();
    for (const symbol of PALETTE) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'palette-tile';
      button.setAttribute('role', 'radio');
      button.dataset.symbol = symbol;
      const canvas = document.createElement('canvas');
      const ratio = Math.min(globalThis.devicePixelRatio || 1, 3);
      canvas.width = 38 * ratio;
      canvas.height = 38 * ratio;
      canvas.setAttribute('aria-hidden', 'true');
      const context = canvas.getContext('2d');
      context.scale(ratio, ratio);
      drawTileIcon(context, symbol, 0, 0, 38, 0.4);
      button.append(canvas);
      button.addEventListener('click', () => selectTool(symbol));
      elements.palette.append(button);
    }
    updatePaletteLabels();
    selectTool(tool);
  }

  function getToolName(symbol) {
    if (symbol === '@') return translate('tiles.start');
    if (symbol === 'B') return translate('tiles.block');
    if (symbol in ENEMY_SYMBOLS) {
      const { kind, axis } = ENEMY_SYMBOLS[symbol];
      return translate(`tiles.${kind}-${axis}`);
    }
    const tile = getTile(symbol);
    if (tile.portal) return translate('tiles.portal', { number: tile.channel });
    return translate(`tiles.${tile.id}`);
  }

  function updatePaletteLabels() {
    for (const button of elements.palette.children) {
      const name = getToolName(button.dataset.symbol);
      button.setAttribute('aria-label', name);
      button.title = name;
    }
    elements.tool.textContent = translate('editor.tool', { tile: getToolName(tool) });
  }

  function selectTool(symbol) {
    tool = symbol;
    for (const button of elements.palette.children) {
      button.setAttribute('aria-checked', String(button.dataset.symbol === symbol));
    }
    elements.tool.textContent = translate('editor.tool', { tile: getToolName(symbol) });
  }

  function setCell(index, symbol) {
    const width = getWidth();
    const x = index % width;
    const y = Math.floor(index / width);
    if (symbol === '@') {
      rows = rows.map((row) => row.replaceAll('@', '.'));
    }
    const row = rows[y].padEnd(width, ' ');
    if (row[x] === symbol) return false;
    rows[y] = row.slice(0, x) + symbol + row.slice(x + 1);
    return true;
  }

  function getCell(index) {
    const width = getWidth();
    return (rows[Math.floor(index / width)] ?? '').padEnd(width, ' ')[index % width];
  }

  function bindEvents() {
    const surface = elements.canvas;
    surface.addEventListener('pointerdown', (event) => {
      const index = renderer.getCellAt(event.clientX, event.clientY);
      if (index < 0) return;
      surface.setPointerCapture?.(event.pointerId);
      // Tapping a tile with the same tool erases it back to ice.
      const symbol = getCell(index) === tool && tool !== '.' ? '.' : tool;
      painting = { symbol, last: index };
      if (setCell(index, symbol)) {
        playSound('tap');
        handleEdit();
      }
    });
    surface.addEventListener('pointermove', (event) => {
      const index = renderer.getCellAt(event.clientX, event.clientY);
      cursor = event.pointerType === 'mouse' ? index : -1;
      if (!painting || index < 0 || index === painting.last) return;
      painting.last = index;
      if (painting.symbol !== '@' && setCell(index, painting.symbol)) handleEdit();
    });
    const endPainting = () => {
      painting = null;
    };
    surface.addEventListener('pointerup', endPainting);
    surface.addEventListener('pointercancel', endPainting);
    surface.addEventListener('pointerleave', () => {
      cursor = -1;
    });

    const handleSizeChange = () => {
      const width = clampSize(elements.width.value);
      const height = clampSize(elements.height.value);
      resizeGrid(width, height);
    };
    elements.width.addEventListener('change', handleSizeChange);
    elements.height.addEventListener('change', handleSizeChange);
    elements.name.addEventListener('input', scheduleSave);
    elements.author.addEventListener('input', scheduleSave);

    elements.test.addEventListener('click', () => {
      const level = getValidLevel();
      if (level) callbacks.handleTest(encodeLevelForUrl(createText()));
    });
    elements.check.addEventListener('click', () => {
      const level = getValidLevel();
      if (!level) return;
      const solution = solveLevel(level, { maxStates: 300000 });
      if (solution.solvable) {
        // Drift shades move in real time; the solver cannot judge their timing.
        const shades = level.enemies.some((enemy) => enemy.kind === 'shade');
        const message = translate('editor.solvable', { par: solution.par });
        showResult(shades ? `${message} ${translate('editor.shadeTiming')}` : message, true);
      }
      else showResult(translate(solution.truncated ? 'editor.truncated' : 'editor.unsolvable'), false);
    });
    elements.share.addEventListener('click', () => shareLink());
    elements.exportButton.addEventListener('click', () => exportText());
    elements.clear.addEventListener('click', async () => {
      if (!(await callbacks.confirm(translate('editor.clearConfirm')))) return;
      const width = getWidth();
      const height = rows.length;
      rows = Array.from({ length: height }, (_, y) =>
        Array.from({ length: width }, (_, x) => (x === 0 || y === 0 || x === width - 1 || y === height - 1 ? '#' : '.')).join(''),
      );
      handleEdit();
    });
  }

  function clampSize(value) {
    return Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(Number(value) || MIN_SIZE)));
  }

  function resizeGrid(width, height) {
    const next = [];
    for (let y = 0; y < height; y += 1) {
      const row = (rows[y] ?? '').padEnd(width, '.').slice(0, width);
      next.push(row);
    }
    rows = next;
    syncSizeInputs();
    handleEdit();
  }

  function handleEdit() {
    showResult('', true);
    elements.text.hidden = true;
    scheduleSave();
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => setEditorDraft({ text: createText(), rows }), 300);
  }

  function createText() {
    const lines = [];
    const name = elements.name.value.trim();
    const author = elements.author.value.trim();
    if (name) lines.push(`title.en: ${name}`);
    if (author) lines.push(`author: ${author}`);
    const grid = rows.map((row) => row.replace(/\s+$/, '')).join('\n');
    return lines.length > 0 ? `${lines.join('\n')}\n---\n${grid}\n` : `${grid}\n`;
  }

  function getValidLevel() {
    try {
      return parseLevel(createText(), 'custom');
    } catch (error) {
      showResult(translate('editor.invalid', { errors: error.message }), false);
      return null;
    }
  }

  function showResult(message, good) {
    elements.result.textContent = message;
    elements.result.classList.toggle('is-good', Boolean(message) && good);
    elements.result.classList.toggle('is-bad', Boolean(message) && !good);
  }

  async function shareLink() {
    if (!getValidLevel()) return;
    const url = new URL(globalThis.location.href);
    url.hash = `#/custom/${encodeLevelForUrl(createText())}`;
    const link = url.toString();
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: elements.name.value.trim() || 'Glimmerglide', url: link });
        return;
      } catch {
        // Cancelled or not allowed: fall back to copying.
      }
    }
    await copyText(link, translate('editor.linkCopied'));
  }

  async function exportText() {
    await copyText(createText(), translate('editor.textCopied'));
  }

  async function copyText(text, successMessage) {
    elements.text.value = text;
    try {
      await navigator.clipboard.writeText(text);
      callbacks.showToast(successMessage);
    } catch {
      elements.text.hidden = false;
      elements.text.select();
      showResult(translate('editor.copyFailed'), false);
    }
  }

  function tick(now) {
    if (!active) return;
    const width = getWidth();
    const symbols = rows.map((row) => row.padEnd(width, ' ')).join('').split('');
    const blocks = [];
    const enemies = [];
    let glim = null;
    const tiles = symbols.map((symbol, index) => {
      if (symbol in ENEMY_SYMBOLS) {
        const { kind, axis } = ENEMY_SYMBOLS[symbol];
        enemies.push({ kind, x: index % width, y: Math.floor(index / width), dx: axis === 'horizontal' ? 1 : 0, dy: axis === 'vertical' ? 1 : 0 });
        return '.';
      }
      if (symbol === '@') {
        glim = { x: index % width, y: Math.floor(index / width), dx: 0, dy: 1 };
        return '.';
      }
      if (symbol === 'B') {
        blocks.push({ x: index % width, y: Math.floor(index / width) });
        return '.';
      }
      return symbol;
    });
    renderer.render({ tiles, blocks, glim, enemies, lit: true, particles: [], cursor }, now / 1000);
    frame = requestAnimationFrame(tick);
  }

  return {
    start() {
      active = true;
      updatePaletteLabels();
      syncSizeInputs();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tick);
    },
    stop() {
      active = false;
      cancelAnimationFrame(frame);
    },
    /** Load level text (e.g. "edit this shared level"). */
    loadText(text) {
      const level = parseLevel(text, 'draft');
      rows = getGridRows(level).map((row) => row.padEnd(level.width, ' '));
      elements.name.value = level.meta.title?.en ?? '';
      elements.author.value = level.meta.author ?? '';
      syncSizeInputs();
      handleEdit();
    },
    refreshLabels: updatePaletteLabels,
  };
}
