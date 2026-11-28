/**
 * Glimmerglide – application entry point: routing between screens and
 * wiring the game view, editor, settings and updater to the DOM.
 * Routes live in the URL hash so the browser back button works everywhere.
 */

import { parseLevel, getLocalizedMeta, decodeLevelFromUrl } from './core/level.js';
import { generateDailyLevel } from './core/generator.js';
import { solveLevel } from './core/solver.js';
import { getStars, formatStars } from './core/scoring.js';
import { BUILD } from './version.js';
import { getAssetUrl, getRepositoryUrl } from './ui/assets.js';
import { loadLanguage, translate, applyTranslations, getLanguage, getLanguageNames, LANGUAGES } from './ui/i18n.js';
import * as storage from './ui/storage.js';
import { unlockAudio, setSoundEnabled, setMusicEnabled, setMusicTheme, setAudioSuspended, playSound } from './ui/audio.js';
import { createGameView } from './ui/game-view.js';
import { createEditor } from './ui/editor.js';
import { createHomeScene } from './ui/home-scene.js';
import {
  initUpdater,
  checkForUpdates,
  onUpdateStatus,
  setReloadGuard,
  applyPendingUpdate,
  takeUpdateNotice,
} from './ui/updater.js';

const getElement = (selector) => document.querySelector(selector);

/** Same condition as the wide home layout in styles.css. */
const HOME_WIDE_QUERY = '(min-width: 900px) and (min-aspect-ratio: 5/4), (orientation: landscape) and (max-height: 560px)';
const HOME_ENTRANCE_MS = 1700;

const app = {
  packs: [],
  levelsById: new Map(),
  screen: null,
  session: null, // { kind: 'campaign' | 'daily' | 'custom', level, par, entry?, date?, encoded? }
  gameView: null,
  editor: null,
  installPrompt: null,
  homeScene: null,
  homeEntered: false,
  cameFromEditor: false,
};

start().catch((error) => {
  console.error(error);
  document.body.append(Object.assign(document.createElement('p'), { className: 'noscript', textContent: translate('error.load') }));
});

async function start() {
  // Start the updater first: if anything below fails (for example a stale CDN
  // copy of index.html that does not match newer scripts), the app can still
  // fetch the next version and repair itself.
  initUpdater();
  const settings = storage.getSettings();
  await loadLanguage(settings.language);
  setSoundEnabled(settings.sound);
  setMusicEnabled(settings.music);
  applyTranslations();

  const response = await fetch(getAssetUrl('levels.json'));
  const bundle = await response.json();
  loadPacks(bundle.packs);

  app.gameView = createGameView({
    canvas: getElement('#board'),
    surface: getElement('#board-wrap'),
    callbacks: {
      handleChange: updateGameHud,
      handleWin: showWin,
      handleLost: (state) => {
        const snuffed = state.status === 'snuffed';
        getElement('#fall-title').textContent = translate(snuffed ? 'game.snuffedTitle' : 'game.fallenTitle');
        getElement('#fall-text').textContent = translate(snuffed ? 'game.snuffedText' : 'game.fallenText');
        getElement('#fall-dialog').showModal();
      },
      handleAction: (name) => {
        if (name === 'back') globalThis.location.hash = getGameBackHref();
        if (name === 'hint') showHint();
      },
      handleHintClear: () => hideHintBubble(),
    },
  });

  bindGlobalEvents();
  bindGameControls();
  bindSettings();
  setUpInstall();
  setUpUpdates();

  globalThis.addEventListener('hashchange', route);
  route();
}

function loadPacks(packs) {
  app.packs = packs.map((pack, packIndex) => ({
    ...pack,
    index: packIndex,
    levels: pack.levels.map((entry, levelIndex) => {
      const level = parseLevel(`---\n${entry.grid.join('\n')}`, entry.id);
      level.meta = entry.meta;
      const full = { ...entry, level, packId: pack.id, packIndex, levelIndex };
      app.levelsById.set(entry.id, full);
      return full;
    }),
  }));
}

// ---------- Routing ----------

function route() {
  const hash = decodeURIComponent(globalThis.location.hash.replace(/^#\/?/, ''));
  const [name, ...rest] = hash.split('/');
  switch (name) {
    case '':
      return showScreen('home', renderHome);
    case 'worlds':
      return showScreen('worlds', renderWorlds);
    case 'world':
      return showScreen('levels', () => renderLevels(rest[0]));
    case 'level':
      return startCampaignLevel(rest.join('/'));
    case 'play':
      return startCampaignLevel(findNextLevelId(), { replace: true });
    case 'daily':
      return startDaily();
    case 'custom':
      return startCustom(rest.join('/'));
    case 'editor':
      return showScreen('editor', startEditor);
    case 'settings':
      return showScreen('settings', renderSettings);
    case 'about':
      return showScreen('about', renderAbout);
    default:
      globalThis.location.replace('#/');
      return undefined;
  }
}

function showScreen(name, render) {
  if (app.screen === 'game' && name !== 'game') app.gameView.stop();
  if (app.screen === 'editor' && name !== 'editor') app.editor?.stop();
  if (name !== 'home') app.homeScene?.stop();
  if (name !== 'game') setMusicTheme('default');
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  app.screen = name;
  for (const section of document.querySelectorAll('[data-screen]')) {
    section.hidden = section.dataset.screen !== name;
  }
  render?.();
  if (name !== 'game') applyPendingUpdate();
}

// ---------- Home ----------

function renderHome() {
  const next = findNextLevelId();
  const anyProgress = [...app.levelsById.keys()].some((id) => storage.getLevelProgress(id));
  getElement('#home-play-label').textContent = translate(anyProgress ? 'home.continue' : 'home.play');
  getElement('#home-play-note').textContent = next ? getLevelTitle(app.levelsById.get(next)) : '';
  getElement('#home-play').href = next ? `#/level/${next}` : '#/worlds';
  const today = storage.getTodayText();
  const daily = storage.getDailyRecord().results[today];
  const streak = storage.getCurrentStreak(today);
  getElement('#home-daily-note').textContent = daily
    ? `✓ ${formatStars(daily.stars)}`
    : streak > 0
      ? translate('daily.streak', { count: streak })
      : '';
  const version = getElement('#home-version');
  version.textContent = `${translate('home.about')} · v${BUILD.version}`;
  version.setAttribute('aria-label', translate('home.versionLabel', { version: BUILD.version }));
  playHomeEntrance();
  app.homeScene ??= createHomeScene(getElement('#home-backdrop'), { getLayout: getHomeLayout });
  app.homeScene.start();
}

/** The entrance animation plays once per visit, not on every return to home. */
function playHomeEntrance() {
  if (app.homeEntered) return;
  app.homeEntered = true;
  const screen = getElement('#screen-home');
  screen.classList.add('is-entering');
  // Remove the class afterwards: CSS animations restart whenever a hidden
  // screen is shown again.
  setTimeout(() => screen.classList.remove('is-entering'), HOME_ENTRANCE_MS);
}

function getHomeLayout() {
  return {
    hero: getElement('.home-hero').getBoundingClientRect(),
    menu: getElement('.menu').getBoundingClientRect(),
    wide: matchMedia(HOME_WIDE_QUERY).matches,
  };
}

// ---------- Worlds & levels ----------

function getPackStats(pack) {
  let done = 0;
  let stars = 0;
  for (const entry of pack.levels) {
    const progress = storage.getLevelProgress(entry.id);
    if (progress) {
      done += 1;
      stars += progress.stars;
    }
  }
  return { done, stars, total: pack.levels.length, maxStars: pack.levels.length * 3 };
}

function getRequiredToUnlock(pack) {
  return Math.ceil(pack.levels.length * 0.6);
}

function isPackUnlocked(pack) {
  if (pack.index === 0) return true;
  const previous = app.packs[pack.index - 1];
  return isPackUnlocked(previous) && getPackStats(previous).done >= getRequiredToUnlock(previous);
}

function isLevelUnlocked(entry) {
  const pack = app.packs[entry.packIndex];
  if (!isPackUnlocked(pack)) return false;
  return entry.levelIndex <= getPackStats(pack).done + 2;
}

function getLevelTitle(entry) {
  return getLocalizedMeta(entry.meta, 'title', getLanguage(), translate('levels.level', { number: entry.levelIndex + 1 }));
}

function getPackTitle(pack) {
  return pack.title[getLanguage()] ?? pack.title.en;
}

function renderWorlds() {
  const list = getElement('#pack-list');
  list.replaceChildren();
  for (const pack of app.packs) {
    const stats = getPackStats(pack);
    const unlocked = isPackUnlocked(pack);
    const item = document.createElement('li');
    const card = document.createElement('a');
    card.className = 'pack-card';
    card.href = unlocked ? `#/world/${pack.id}` : '#/worlds';
    if (!unlocked) card.setAttribute('aria-disabled', 'true');
    const title = document.createElement('h3');
    title.textContent = `${unlocked ? '' : '🔒 '}${getPackTitle(pack)}`;
    const description = document.createElement('p');
    if (unlocked) {
      description.textContent = pack.description[getLanguage()] ?? pack.description.en ?? '';
    } else {
      const previous = app.packs[pack.index - 1];
      const missing = getRequiredToUnlock(previous) - getPackStats(previous).done;
      description.textContent = translate('packs.locked', { count: Math.max(1, missing), pack: getPackTitle(previous) });
    }
    const progressText = document.createElement('p');
    progressText.textContent = translate('packs.progress', { done: stats.done, total: stats.total, stars: stats.stars });
    const bar = document.createElement('div');
    bar.className = 'pack-progress';
    const fill = document.createElement('span');
    fill.style.width = `${(stats.stars / stats.maxStars) * 100}%`;
    bar.append(fill);
    card.append(title, description, progressText, bar);
    if (!unlocked) {
      card.addEventListener('click', (event) => {
        event.preventDefault();
        showToast(description.textContent);
      });
    }
    item.append(card);
    list.append(item);
  }
}

function renderLevels(packId) {
  const pack = app.packs.find((candidate) => candidate.id === packId);
  if (!pack || !isPackUnlocked(pack)) {
    globalThis.location.replace('#/worlds');
    return;
  }
  getElement('#levels-title').textContent = getPackTitle(pack);
  getElement('#levels-description').textContent = pack.description[getLanguage()] ?? pack.description.en ?? '';
  const grid = getElement('#level-grid');
  grid.replaceChildren();
  for (const entry of pack.levels) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'level-button';
    const unlocked = isLevelUnlocked(entry);
    button.disabled = !unlocked;
    const progress = storage.getLevelProgress(entry.id);
    const number = document.createElement('span');
    number.className = 'level-number';
    number.textContent = unlocked ? String(entry.levelIndex + 1) : '🔒';
    const name = document.createElement('span');
    name.className = 'level-name';
    name.textContent = getLevelTitle(entry);
    const stars = document.createElement('span');
    stars.className = 'level-stars';
    const earned = progress?.stars ?? 0;
    for (let i = 0; i < 3; i += 1) {
      const star = document.createElement('span');
      star.textContent = '★';
      if (i >= earned) star.className = 'off';
      stars.append(star);
    }
    button.append(number, name, stars);
    button.setAttribute(
      'aria-label',
      `${translate('levels.level', { number: entry.levelIndex + 1 })}: ${getLevelTitle(entry)}${unlocked ? `, ${earned}/3 ★` : `, ${translate('levels.locked')}`}`,
    );
    button.addEventListener('click', () => {
      globalThis.location.hash = `#/level/${entry.id}`;
    });
    item.append(button);
    grid.append(item);
  }
}

function findNextLevelId() {
  const last = storage.getLastLevel();
  if (last && app.levelsById.has(last) && !storage.getLevelProgress(last) && isLevelUnlocked(app.levelsById.get(last))) {
    return last;
  }
  for (const pack of app.packs) {
    if (!isPackUnlocked(pack)) break;
    for (const entry of pack.levels) {
      if (!storage.getLevelProgress(entry.id) && isLevelUnlocked(entry)) return entry.id;
    }
  }
  return app.packs[0]?.levels[0]?.id ?? null;
}

function findLevelAfter(entry) {
  const pack = app.packs[entry.packIndex];
  const next = pack.levels[entry.levelIndex + 1] ?? app.packs[entry.packIndex + 1]?.levels[0];
  return next && isLevelUnlocked(next) ? next : null;
}

// ---------- Game sessions ----------

function startCampaignLevel(levelId, { replace = false } = {}) {
  const entry = app.levelsById.get(levelId);
  if (!entry || !isLevelUnlocked(entry)) {
    globalThis.location.replace('#/worlds');
    return;
  }
  if (replace) {
    globalThis.location.replace(`#/level/${entry.id}`);
    return;
  }
  storage.setLastLevel(entry.id);
  const pack = app.packs[entry.packIndex];
  startSession({
    kind: 'campaign',
    entry,
    level: entry.level,
    par: entry.par,
    title: getLevelTitle(entry),
    subtitle: `${getPackTitle(pack)} · ${entry.levelIndex + 1}/${pack.levels.length}`,
    hint: getLocalizedMeta(entry.meta, 'hint', getLanguage(), ''),
  });
}

function startDaily() {
  const today = storage.getTodayText();
  showScreen('game');
  getElement('#game-title').textContent = translate('daily.title');
  getElement('#game-subtitle').textContent = translate('daily.generating');
  // Generating takes a moment; let the screen paint first.
  setTimeout(() => {
    const result = generateDailyLevel(today);
    if (!result) {
      showToast(translate('error.load'));
      return;
    }
    const streak = storage.getCurrentStreak(today);
    startSession({
      kind: 'daily',
      date: today,
      level: result.level,
      par: result.par,
      title: translate('daily.title'),
      subtitle: streak > 0 ? `${formatDate(today)} · ${translate('daily.streak', { count: streak })}` : formatDate(today),
      hint: storage.getDailyRecord().results[today] ? translate('daily.solved', { moves: storage.getDailyRecord().results[today].best }) : translate('daily.subtitle'),
    });
  }, 30);
}

function startCustom(encoded) {
  let level;
  try {
    level = parseLevel(decodeLevelFromUrl(encoded), 'custom');
  } catch {
    showToast(translate('custom.invalid'));
    globalThis.location.replace('#/');
    return;
  }
  const title = getLocalizedMeta(level.meta, 'title', getLanguage(), translate('custom.title'));
  const author = typeof level.meta.author === 'string' ? level.meta.author : '';
  startSession({
    kind: 'custom',
    encoded,
    level,
    par: null,
    title,
    subtitle: author ? translate('custom.by', { author }) : translate('custom.title'),
    hint: getLocalizedMeta(level.meta, 'hint', getLanguage(), ''),
  });
  // Par is computed in the background so the level appears immediately.
  setTimeout(() => {
    const solution = solveLevel(level, { maxStates: 200000 });
    if (app.session?.level === level) {
      app.session.par = solution.solvable ? solution.par : null;
      getElement('#game-par').textContent = app.session.par ?? '–';
    }
  }, 50);
}

function startSession(session) {
  if (app.screen !== 'game') showScreen('game');
  app.session = session;
  app.cameFromEditor = session.kind === 'custom' && app.cameFromEditor;
  getElement('#game-title').textContent = session.title;
  getElement('#game-subtitle').textContent = session.subtitle;
  getElement('#game-par').textContent = session.par ?? '–';
  getElement('#game-back').href = getGameBackHref();
  app.gameView.load(session.level);
  app.gameView.start();
  // Each world has its own music theme.
  setMusicTheme(session.kind === 'campaign' ? session.entry.packId : 'default');
  updateMusicButton();
  hideHintBubble();
  if (session.hint) showHintBubble(session.hint, 9000);
  applyPendingUpdate();
}

/** Quick music switch in the level, kept in sync with the setting. */
function updateMusicButton() {
  getElement('#game-music').setAttribute('aria-pressed', String(storage.getSettings().music));
}

function getGameBackHref() {
  const session = app.session;
  if (!session) return '#/';
  if (session.kind === 'campaign') return `#/world/${session.entry.packId}`;
  if (session.kind === 'custom' && app.cameFromEditor) return '#/editor';
  return '#/';
}

function updateGameHud({ moves, sparksLeft, status: gameStatus, canUndo }) {
  if (gameStatus === 'won') recordSessionResult(moves);
  else if (app.session) app.session.result = null;
  getElement('#game-moves').textContent = String(moves);
  getElement('#game-undo').disabled = !canUndo;
  const status = sparksLeft === 0
    ? translate('game.statusLit', { moves })
    : translate('game.status', { sparks: sparksLeft, moves });
  getElement('#game-status').textContent = status;
}

function bindGameControls() {
  getElement('#game-undo').addEventListener('click', () => app.gameView.undo());
  getElement('#game-restart').addEventListener('click', () => {
    app.gameView.restart();
    applyPendingUpdate();
  });
  getElement('#game-hint').addEventListener('click', () => showHint());
  getElement('#game-music').addEventListener('click', () => {
    const music = !storage.getSettings().music;
    storage.updateSettings({ music });
    unlockAudio();
    setMusicEnabled(music);
    getElement('#settings-music').checked = music;
    updateMusicButton();
  });
  getElement('#fall-undo').addEventListener('click', () => {
    getElement('#fall-dialog').close();
    app.gameView.undo();
  });
  getElement('#fall-restart').addEventListener('click', () => {
    getElement('#fall-dialog').close();
    app.gameView.restart();
  });
  getElement('#win-replay').addEventListener('click', () => {
    getElement('#win-dialog').close();
    app.session.result = null;
    app.gameView.load(app.session.level);
    app.gameView.start();
    applyPendingUpdate();
  });
  getElement('#win-menu').addEventListener('click', () => {
    getElement('#win-dialog').close();
    globalThis.location.hash = app.session.kind === 'campaign' ? `#/world/${app.session.entry.packId}` : getGameBackHref();
  });
  getElement('#win-next').addEventListener('click', () => {
    getElement('#win-dialog').close();
    const next = app.session.kind === 'campaign' ? findLevelAfter(app.session.entry) : null;
    globalThis.location.hash = next ? `#/level/${next.id}` : '#/worlds';
  });
  getElement('#win-share').addEventListener('click', async () => {
    const text = getElement('#win-share').dataset.text;
    try {
      await navigator.clipboard.writeText(text);
      showToast(translate('win.copied'));
    } catch {
      showToast(text);
    }
  });
}

async function showHint() {
  if (!app.gameView.getState() || app.gameView.getState().status !== 'playing') return;
  showHintBubble(translate('game.hintThinking'));
  const result = await app.gameView.requestHint();
  if (result.kind === 'move') {
    showHintBubble(translate('game.hintMove', { direction: translate(`game.dir.${result.direction}`) }), 4000);
  } else if (result.kind === 'too-hard') {
    showHintBubble(translate('game.hintTooHard'), 4000);
  } else {
    showHintBubble(translate('game.hintNone'), 4000);
  }
}

let hintTimer = 0;
function showHintBubble(text, duration = 0) {
  const bubble = getElement('#hint-bubble');
  bubble.textContent = text;
  bubble.hidden = false;
  clearTimeout(hintTimer);
  if (duration) hintTimer = setTimeout(hideHintBubble, duration);
}

function hideHintBubble() {
  clearTimeout(hintTimer);
  getElement('#hint-bubble').hidden = true;
}

/** Save the result the moment the level is won (before any animation). */
function recordSessionResult(moves) {
  const session = app.session;
  if (!session || session.result) return session?.result;
  const stars = session.par ? getStars(moves, session.par) : 3;
  let improvedBest = false;
  if (session.kind === 'campaign') {
    const previous = storage.getLevelProgress(session.entry.id);
    storage.recordLevelResult(session.entry.id, moves, stars);
    improvedBest = Boolean(previous) && moves < previous.best;
  } else if (session.kind === 'daily') {
    storage.recordDailyResult(session.date, moves, stars);
  }
  session.result = { moves, stars, improvedBest };
  return session.result;
}

function showWin(state) {
  const session = app.session;
  const moves = state.moves;
  const par = session.par;
  const { stars, improvedBest } = recordSessionResult(moves);
  const starBox = getElement('#win-stars');
  starBox.replaceChildren();
  for (let i = 0; i < 3; i += 1) {
    const star = document.createElement('span');
    star.textContent = '★';
    starBox.append(star);
    setTimeout(() => star.classList.toggle('on', i < stars), 180 + i * 220);
  }
  getElement('#win-moves').textContent = par
    ? translate('win.moves', { moves, par })
    : `${moves} ${translate('game.moves')}`;
  let note = '';
  if (par && moves < par) note = translate('win.better');
  else if (par && moves === par) note = translate('win.perfect');
  else if (par) note = translate('win.close', { par });
  if (improvedBest) note = `${translate('win.newBest')} ${note}`;
  getElement('#win-note').textContent = note;
  const next = session.kind === 'campaign' ? findLevelAfter(session.entry) : null;
  getElement('#win-next').hidden = session.kind !== 'campaign';
  getElement('#win-next').textContent = translate(next ? 'win.next' : 'win.menu');
  const share = getElement('#win-share');
  share.hidden = session.kind !== 'daily';
  if (session.kind === 'daily') {
    share.dataset.text = translate('daily.shareText', { date: session.date, stars: formatStars(stars), moves, par });
  }
  getElement('#win-dialog').showModal();
  getElement(session.kind === 'campaign' ? '#win-next' : '#win-replay').focus();
}

function formatDate(dateText) {
  const [year, month, day] = dateText.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat(getLanguage(), { dateStyle: 'medium' }).format(new Date(year, month - 1, day));
  } catch {
    return dateText;
  }
}

// ---------- Editor ----------

function startEditor() {
  if (!app.editor) {
    app.editor = createEditor(
      {
        canvas: getElement('#editor-board'),
        palette: getElement('#palette'),
        tool: getElement('#editor-tool'),
        width: getElement('#editor-width'),
        height: getElement('#editor-height'),
        name: getElement('#editor-name'),
        author: getElement('#editor-author'),
        test: getElement('#editor-test'),
        check: getElement('#editor-check'),
        result: getElement('#editor-result'),
        share: getElement('#editor-share'),
        exportButton: getElement('#editor-export'),
        text: getElement('#editor-text'),
        clear: getElement('#editor-clear'),
      },
      {
        handleTest: (encoded) => {
          app.cameFromEditor = true;
          globalThis.location.hash = `#/custom/${encoded}`;
        },
        confirm: askConfirmation,
        showToast,
      },
    );
  }
  app.cameFromEditor = false;
  app.editor.start();
}

// ---------- Settings ----------

async function renderSettings() {
  const settings = storage.getSettings();
  const select = getElement('#settings-language');
  const names = await getLanguageNames();
  select.replaceChildren();
  const auto = document.createElement('option');
  auto.value = 'auto';
  auto.textContent = translate('settings.languageAuto');
  select.append(auto);
  for (const code of LANGUAGES) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = names[code];
    option.lang = code;
    select.append(option);
  }
  select.value = settings.language;
  getElement('#settings-sound').checked = settings.sound;
  getElement('#settings-music').checked = settings.music;
}

/** Version, updates, install and the about text: a screen of its own. */
function renderAbout() {
  getElement('#about-version').textContent = translate('settings.version', { version: BUILD.version });
  getElement('#about-build').textContent = translate('settings.build', {
    commit: BUILD.commit,
    date: BUILD.builtAt ? new Date(BUILD.builtAt).toLocaleString(getLanguage()) : '–',
  });
  updateInstallUi();
  // Opening this screen is asking "is there anything new?", so check right away.
  checkForUpdates();
}

function bindSettings() {
  getElement('#settings-language').addEventListener('change', async (event) => {
    storage.updateSettings({ language: event.target.value });
    await loadLanguage(event.target.value);
    applyTranslations();
    app.editor?.refreshLabels();
    renderSettings();
  });
  getElement('#settings-sound').addEventListener('change', (event) => {
    storage.updateSettings({ sound: event.target.checked });
    setSoundEnabled(event.target.checked);
    unlockAudio();
    playSound('tap');
  });
  getElement('#settings-music').addEventListener('change', (event) => {
    storage.updateSettings({ music: event.target.checked });
    unlockAudio();
    setMusicEnabled(event.target.checked);
  });
  getElement('#settings-reset').addEventListener('click', async () => {
    if (await askConfirmation(translate('settings.resetConfirm'))) {
      storage.resetProgress();
      showToast(translate('settings.resetDone'));
    }
  });
  const repository = getRepositoryUrl();
  for (const link of document.querySelectorAll('.source-link')) link.href = repository;
  // Commit history rather than this build's commit: local builds use ids
  // like "dev" that do not exist on GitHub.
  getElement('#about-check').addEventListener('click', () => checkForUpdates());
  const changes = getElement('#about-changes');
  changes.hidden = repository === 'https://github.com/';
  changes.href = `${repository}/commits/main`;
}

function setUpInstall() {
  globalThis.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    app.installPrompt = event;
    updateInstallUi();
  });
  globalThis.addEventListener('appinstalled', () => {
    app.installPrompt = null;
    updateInstallUi();
  });
  getElement('#about-install').addEventListener('click', async () => {
    if (!app.installPrompt) return;
    app.installPrompt.prompt();
    await app.installPrompt.userChoice.catch(() => null);
    app.installPrompt = null;
    updateInstallUi();
  });
}

function updateInstallUi() {
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const button = getElement('#about-install');
  const note = getElement('#about-install-note');
  button.hidden = installed || !app.installPrompt;
  const isIosSafari = 'standalone' in navigator && !installed;
  note.hidden = !installed && !isIosSafari;
  note.textContent = installed ? translate('settings.installed') : translate('settings.installIos');
}

// ---------- Updates ----------

function setUpUpdates() {
  setReloadGuard(() => {
    if (app.screen !== 'game') return true;
    if (getElement('#win-dialog').open) return false;
    const state = app.gameView.getState();
    // A win is shown with a short delay; never reload before the dialog.
    return !state || state.moves === 0 || state.status === 'fallen' || state.status === 'snuffed';
  });
  let toastShown = false;
  onUpdateStatus(({ state, remote }) => {
    const label = getElement('#about-update-status');
    const messages = {
      checking: translate('settings.updateChecking'),
      latest: translate('settings.updateLatest'),
      offline: translate('settings.updateOffline'),
      unsupported: translate('settings.updateUnsupported'),
      installing: translate('settings.updateInstalling', { version: remote?.version ?? '' }),
      ready: translate('update.ready'),
    };
    label.textContent = messages[state] ?? '';
    if (state === 'ready' && !toastShown) {
      toastShown = true;
      showToast(translate('update.ready'), { action: translate('update.restart'), handleAction: () => globalThis.location.reload(), duration: 0 });
    }
  });
  const updatedTo = takeUpdateNotice();
  if (updatedTo) showToast(translate('update.done', { version: updatedTo }));
  // Test hook for the end-to-end update test; harmless in production.
  globalThis.glimmerglide = { build: BUILD, checkForUpdates, getHomeFrameCount: () => app.homeScene?.getFrameCount() ?? 0 };
}

// ---------- Global ----------

function bindGlobalEvents() {
  const unlock = () => unlockAudio();
  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => setAudioSuspended(document.visibilityState !== 'visible'));
  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('.button, .icon-button, .level-button, .pack-card')) {
      playSound('tap');
    }
  });
}

function showToast(message, { action, handleAction, duration = 3500 } = {}) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = message;
  toast.append(text);
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button button-primary';
    button.textContent = action;
    button.addEventListener('click', () => {
      toast.remove();
      handleAction?.();
    });
    toast.append(button);
  }
  getElement('#toasts').append(toast);
  if (duration) setTimeout(() => toast.remove(), duration);
}

function askConfirmation(message) {
  const dialog = getElement('#confirm-dialog');
  getElement('#confirm-text').textContent = message;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
  });
}
