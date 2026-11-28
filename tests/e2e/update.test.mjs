import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildSite, startServer, launchBrowser, createTempDir, removeDir } from './helpers.mjs';

test('An open game updates itself to a new deployment behind a CDN that caches every URL', async () => {
  const directory = await createTempDir();
  // The simulated CDN never invalidates anything, like a Cloudflare cache rule
  // that caches HTML and JS for a long time.
  buildSite(directory, 'e2e-v1');
  const server = await startServer(directory, { simulateCdn: true });
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForFunction(() => globalThis.glimmerglide?.build.id === 'e2e-v1');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 });

    // Deploy version 2 while the page stays open.
    buildSite(directory, 'e2e-v2');
    await page.evaluate(() => globalThis.glimmerglide.checkForUpdates());

    // The page reloads itself (we are on the home screen) and runs v2.
    await page.waitForFunction(() => globalThis.glimmerglide?.build.id === 'e2e-v2', null, { timeout: 20000 });
    const swBuild = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return registration.active.scriptURL;
    });
    assert.match(swBuild, /sw\.js\?v=e2e-v2$/);

    // A completely fresh visit is served from the new cache, even though the
    // CDN still holds the old index.html.
    await page.reload();
    await page.waitForFunction(() => globalThis.glimmerglide?.build.id === 'e2e-v2');
    await context.close();
  } finally {
    await browser.close();
    server.stop();
    await removeDir(directory);
  }
});

test('An update waits while a level is in progress and applies when the player leaves', async () => {
  const directory = await createTempDir();
  buildSite(directory, 'e2e-v1');
  const server = await startServer(directory, { simulateCdn: true });
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(server.url);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 });
    await page.goto(`${server.url}#/level/frozen-shore/first-glide`);
    await page.waitForSelector('#screen-game:not([hidden])');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(600);

    buildSite(directory, 'e2e-v2');
    await page.evaluate(() => globalThis.glimmerglide.checkForUpdates());
    await page.waitForSelector('.toast .button', { timeout: 20000 });
    // Still the old version and the move is still there.
    assert.equal(await page.evaluate(() => globalThis.glimmerglide.build.id), 'e2e-v1');
    assert.equal(await page.textContent('#game-moves'), '1');

    await page.click('#game-back');
    await page.waitForFunction(() => globalThis.glimmerglide?.build.id === 'e2e-v2', null, { timeout: 20000 });
    await context.close();
  } finally {
    await browser.close();
    server.stop();
    await removeDir(directory);
  }
});
