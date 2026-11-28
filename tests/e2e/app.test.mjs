import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { buildSite, startServer, launchBrowser, collectErrors, createTempDir, removeDir } from './helpers.mjs';
import { SOUND_NAMES } from '../../src/js/ui/audio.js';

let directory;
let server;
let browser;

before(async () => {
  directory = await createTempDir();
  buildSite(directory);
  server = await startServer(directory);
  browser = await launchBrowser();
});

after(async () => {
  await browser?.close();
  server?.stop();
  await removeDir(directory);
});

async function openPage(options = {}) {
  const context = await browser.newContext({ locale: 'en-US', ...options });
  const page = await context.newPage();
  const errors = collectErrors(page);
  return { context, page, errors };
}

test('The first level can be solved with the keyboard and shows three stars', async () => {
  const { context, page, errors } = await openPage();
  await page.goto(`${server.url}#/level/frozen-shore/first-glide`);
  await page.waitForSelector('#screen-game:not([hidden])');
  for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(650);
  }
  await page.waitForSelector('#win-dialog[open]', { timeout: 5000 });
  await page.waitForTimeout(900);
  assert.equal(await page.locator('#win-stars .on').count(), 3);
  assert.equal(await page.locator('#win-share').isVisible(), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Progress is remembered and unlocks the next level', async () => {
  const { context, page } = await openPage();
  await page.goto(`${server.url}#/level/frozen-shore/first-glide`);
  await page.waitForSelector('#screen-game:not([hidden])');
  for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(650);
  }
  await page.waitForSelector('#win-dialog[open]');
  await page.click('#win-next');
  await page.waitForFunction(() => location.hash === '#/level/frozen-shore/pebble-stop');
  await page.goto(`${server.url}#/world/frozen-shore`);
  const firstStars = await page.locator('.level-button').first().locator('.level-stars span:not(.off)').count();
  assert.equal(firstStars, 3);
  await context.close();
});

for (const { id, locale, expectedLanguage, playLabel } of [
  { id: 'english-default', locale: 'fr-FR', expectedLanguage: 'en', playLabel: 'Play' },
  { id: 'german', locale: 'de-DE', expectedLanguage: 'de', playLabel: 'Spielen' },
  { id: 'indonesian', locale: 'id-ID', expectedLanguage: 'id', playLabel: 'Main' },
]) {
  test(`The interface language follows the system language (${id})`, async () => {
    const { context, page, errors } = await openPage({ locale });
    await page.goto(server.url);
    await page.waitForSelector('#screen-home:not([hidden])');
    assert.equal(await page.evaluate(() => document.documentElement.lang), expectedLanguage);
    assert.equal((await page.textContent('#home-play-label')).trim(), playLabel);
    assert.deepEqual(errors, []);
    await context.close();
  });
}

test('The start screen scene animates and stops when another screen opens', async () => {
  const { context, page, errors } = await openPage({ viewport: { width: 360, height: 640 }, locale: 'id-ID' });
  await page.goto(server.url);
  await page.waitForSelector('#screen-home:not([hidden])');
  await page.waitForFunction(() => (globalThis.glimmerglide?.getHomeFrameCount() ?? 0) > 10);
  // Indonesian has the longest menu labels; nothing may push the page sideways.
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.click('a[href="#/worlds"]');
  await page.waitForSelector('#screen-worlds:not([hidden])');
  const framesAfterLeaving = await page.evaluate(() => globalThis.glimmerglide.getHomeFrameCount());
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => globalThis.glimmerglide.getHomeFrameCount()), framesAfterLeaving);
  assert.deepEqual(errors, []);
  await context.close();
});

test('With reduced motion the start screen shows a still scene', async () => {
  const { context, page, errors } = await openPage({ reducedMotion: 'reduce' });
  await page.goto(server.url);
  await page.waitForSelector('#screen-home:not([hidden])');
  await page.waitForFunction(() => globalThis.glimmerglide !== undefined);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => globalThis.glimmerglide.getHomeFrameCount()), 0);
  // The top layer still shows Glim and the sparks.
  const painted = await page.evaluate(() => {
    const layer = [...document.querySelectorAll('.home-layer')].at(-1);
    const { data } = layer.getContext('2d').getImageData(0, 0, layer.width, layer.height);
    return data.some((value, index) => index % 4 === 3 && value > 0);
  });
  assert.equal(painted, true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('A swipe on a phone-sized screen moves Glim', async () => {
  const { context, page, errors } = await openPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  await page.goto(`${server.url}#/level/frozen-shore/first-glide`);
  await page.waitForSelector('#screen-game:not([hidden])');
  const box = await page.locator('#board-wrap').boundingBox();
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  await page.dispatchEvent('#board-wrap', 'pointerdown', { pointerId: 1, clientX: startX, clientY: startY, pointerType: 'touch', isPrimary: true });
  await page.dispatchEvent('#board-wrap', 'pointermove', { pointerId: 1, clientX: startX + 60, clientY: startY, pointerType: 'touch', isPrimary: true });
  await page.dispatchEvent('#board-wrap', 'pointerup', { pointerId: 1, clientX: startX + 60, clientY: startY, pointerType: 'touch', isPrimary: true });
  await page.waitForTimeout(700);
  assert.equal(await page.textContent('#game-moves'), '1');
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(pageWidth <= 390, `page is ${pageWidth}px wide`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('The daily puzzle, editor, settings and about screens open without errors', async () => {
  const { context, page, errors } = await openPage();
  await page.goto(`${server.url}#/daily`);
  await page.waitForFunction(() => document.querySelector('#game-par').textContent !== '–');
  await page.goto(`${server.url}#/editor`);
  await page.waitForSelector('#palette .palette-tile');
  await page.click('#editor-check');
  await page.waitForFunction(() => document.querySelector('#editor-result').textContent.length > 0);
  await page.goto(`${server.url}#/settings`);
  await page.waitForSelector('#settings-language option', { state: 'attached' });
  await page.goto(`${server.url}#/about`);
  await page.waitForFunction(() => document.querySelector('#about-version').textContent.includes('1.'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('A shared level link opens the level for play', async () => {
  const { context, page, errors } = await openPage();
  const { encodeLevelForUrl } = await import('../../src/js/core/level.js');
  const encoded = encodeLevelForUrl('title.en: Shared Test\nauthor: Tester\n---\n#####\n#@*O#\n#####\n');
  await page.goto(`${server.url}#/custom/${encoded}`);
  await page.waitForSelector('#screen-game:not([hidden])');
  assert.equal(await page.textContent('#game-title'), 'Shared Test');
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('#win-dialog[open]', { timeout: 5000 });
  assert.deepEqual(errors, []);
  await context.close();
});

test('The about link on the start screen opens version, updates and project links apart from the settings', async () => {
  const { context, page, errors } = await openPage({ viewport: { width: 390, height: 844 } });
  await page.goto(server.url);
  await page.waitForSelector('#screen-home:not([hidden])');
  assert.match(await page.getAttribute('#home-version', 'aria-label'), /\d+\.\d+\.\d+/);
  await page.click('#home-version');
  await page.waitForSelector('#screen-about:not([hidden])');
  assert.equal(await page.evaluate(() => location.hash), '#/about');
  // Opening the screen starts an update check right away.
  await page.waitForFunction(() => document.querySelector('#about-update-status').textContent.trim() !== '');
  assert.equal(await page.locator('#screen-about .source-link').isVisible(), true);
  // The settings screen holds only settings.
  assert.equal(await page.locator('#screen-settings #about-check, #screen-settings .source-link').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

const SOUND_CASES = [
  ...SOUND_NAMES.map((name) => ({ id: name, name, repeat: 1 })),
  // Cracks overlap when Glim slides across a row of cracked tiles.
  { id: 'crack-run', name: 'crack', repeat: 5 },
];

for (const { id, name, repeat } of SOUND_CASES) {
  test(`Every sound effect is audible and does not clip (${id})`, async () => {
    const { context, page, errors } = await openPage();
    await page.goto(server.url);
    const peak = await page.evaluate(async ({ soundName, times }) => {
      const main = new URL([...document.scripts].find((script) => script.src.includes('/js/main.js')).src);
      const audio = await import(new URL(`ui/audio.js${main.search}`, main).href);
      const buffer = await audio.renderSound(soundName, { index: 2, distance: 4 }, { repeat: times, spacing: 0.052 });
      return buffer.getChannelData(0).reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
    }, { soundName: name, times: repeat });
    assert.ok(peak > 0.005, `peak ${peak} is too quiet`);
    assert.ok(peak < 0.9, `peak ${peak} is close to clipping`);
    assert.deepEqual(errors, []);
    await context.close();
  });
}

for (const theme of ['default', 'crackling-pond', 'whirlwind-hollow', 'starlight-gates', 'boulder-bay', 'twilight-fen']) {
  test(`The music is audible, quiet and does not clip (${theme})`, async () => {
    const { context, page, errors } = await openPage();
    await page.goto(server.url);
    const peak = await page.evaluate(async (themeName) => {
      const main = new URL([...document.scripts].find((script) => script.src.includes('/js/main.js')).src);
      const audio = await import(new URL(`ui/audio.js${main.search}`, main).href);
      const buffer = await audio.renderMusic(12, themeName);
      return buffer.getChannelData(0).reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
    }, theme);
    assert.ok(peak > 0.005, `peak ${peak} is too quiet`);
    // Background music stays well below the sound effects.
    assert.ok(peak < 0.3, `peak ${peak} is too loud for background music`);
    assert.deepEqual(errors, []);
    await context.close();
  });
}

test('The music button in a level switches the music setting', async () => {
  const { context, page, errors } = await openPage();
  await page.goto(`${server.url}#/level/frozen-shore/first-glide`);
  await page.waitForSelector('#screen-game:not([hidden])');
  assert.equal(await page.getAttribute('#game-music', 'aria-pressed'), 'false');
  await page.click('#game-music');
  assert.equal(await page.getAttribute('#game-music', 'aria-pressed'), 'true');
  await page.goto(`${server.url}#/settings`);
  assert.equal(await page.isChecked('#settings-music'), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('A gloom wisp snuffs Glim and the dialog says so', async () => {
  const { context, page, errors } = await openPage();
  // Glim glides right into a wisp that turns at the wall and comes back.
  const text = ['#######', '#@...w#', '#.....#', '#....O#', '#######'].join('\n');
  const code = Buffer.from(text).toString('base64url');
  await page.goto(`${server.url}#/custom/${code}`);
  await page.waitForSelector('#screen-game:not([hidden])');
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('#fall-dialog[open]', { timeout: 5000 });
  assert.equal(await page.textContent('#fall-title'), 'Brr!');
  await page.click('#fall-undo');
  assert.equal(await page.textContent('#game-moves'), '0');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Undo after a drift shade touched a standing Glim brings Glim back to play', async () => {
  const { context, page, errors } = await openPage();
  // The shade's track runs through Glim's start, so it reaches Glim while
  // Glim stands still.
  const text = ['#######', '#s.@..#', '#.....#', '#....O#', '#######'].join('\n');
  await page.goto(`${server.url}#/custom/${Buffer.from(text).toString('base64url')}`);
  await page.waitForSelector('#screen-game:not([hidden])');
  await page.waitForSelector('#fall-dialog[open]', { timeout: 5000 });
  await page.click('#fall-undo');
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.querySelector('#game-moves').textContent === '1');
  assert.deepEqual(errors, []);
  await context.close();
});
