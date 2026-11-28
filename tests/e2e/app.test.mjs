import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { buildSite, startServer, launchBrowser, collectErrors, createTempDir, removeDir } from './helpers.mjs';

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
    assert.equal((await page.textContent('#home-play')).trim(), playLabel);
    assert.deepEqual(errors, []);
    await context.close();
  });
}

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

test('The daily puzzle, editor and settings screens open without errors', async () => {
  const { context, page, errors } = await openPage();
  await page.goto(`${server.url}#/daily`);
  await page.waitForFunction(() => document.querySelector('#game-par').textContent !== '–');
  await page.goto(`${server.url}#/editor`);
  await page.waitForSelector('#palette .palette-tile');
  await page.click('#editor-check');
  await page.waitForFunction(() => document.querySelector('#editor-result').textContent.length > 0);
  await page.goto(`${server.url}#/settings`);
  await page.waitForFunction(() => document.querySelector('#settings-version').textContent.includes('1.'));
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
