/**
 * Helpers for the browser tests: build into a temporary directory, serve it
 * with tools/serve.mjs and launch Chromium through Playwright.
 *
 * Set PLAYWRIGHT_CHANNEL=chrome to use an installed Google Chrome instead of
 * Playwright's own Chromium download.
 */

import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';

import { chromium } from 'playwright';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');

export async function createTempDir() {
  return mkdtemp(path.join(tmpdir(), 'glimmerglide-e2e-'));
}

export async function removeDir(directory) {
  await rm(directory, { recursive: true, force: true });
}

/** Build the site into `outDir`, optionally forcing the build id. */
export function buildSite(outDir, buildId) {
  execFileSync(process.execPath, ['tools/build.mjs'], {
    cwd: ROOT,
    env: { ...process.env, BUILD_OUT: outDir, ...(buildId ? { BUILD_ID: buildId, BUILD_COMMIT: 'e2e' } : {}) },
    stdio: 'pipe',
  });
}

export async function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });
}

/** Start tools/serve.mjs for `directory`. Returns { url, stop }. */
export async function startServer(directory, { simulateCdn = false } = {}) {
  const port = await getFreePort();
  const args = ['tools/serve.mjs', ...(simulateCdn ? ['--simulate-cdn'] : [])];
  const child = spawn(process.execPath, args, {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOST: 'localhost', SERVE_DIR: directory },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('running at')) resolve();
    });
    child.on('exit', (code) => reject(new Error(`server exited with ${code}`)));
  });
  return {
    url: `http://localhost:${port}/`,
    stop: () => child.kill(),
  };
}

export async function launchBrowser() {
  return chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
}

/** Collect console errors and page errors of a page. */
export function collectErrors(page) {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}
