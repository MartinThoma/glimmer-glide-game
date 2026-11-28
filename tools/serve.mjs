#!/usr/bin/env node
/**
 * Tiny static file server for trying the game locally (no dependencies).
 *
 *   node tools/serve.mjs                 # serves dist/ on http://localhost:8000
 *   PORT=9000 HOST=0.0.0.0 node tools/serve.mjs
 *   node tools/serve.mjs --simulate-cdn  # cache every URL forever, like a
 *                                        # misconfigured CDN (used by e2e tests)
 *
 * Service workers need a secure context: they work on localhost, but not when
 * a phone opens http://<your-ip>:8000 (the game still runs, without offline mode).
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', process.env.SERVE_DIR ?? 'dist');
const PORT = Number(process.env.PORT ?? 8000);
const HOST = process.env.HOST ?? 'localhost';
const SIMULATE_CDN = process.argv.includes('--simulate-cdn');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

/** Simulated CDN: full URL (path + query) → response, never invalidated. */
const cdnCache = new Map();

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host ?? 'localhost'}`);
  const cacheKey = url.pathname + url.search;
  if (SIMULATE_CDN && cdnCache.has(cacheKey)) {
    const cached = cdnCache.get(cacheKey);
    response.writeHead(cached.status, { ...cached.headers, 'x-simulated-cdn': 'HIT' });
    response.end(cached.body);
    return;
  }
  const result = await readStaticFile(url.pathname);
  const headers = {
    'content-type': result.type,
    'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff',
  };
  if (SIMULATE_CDN && result.status === 200) {
    cdnCache.set(cacheKey, { status: result.status, headers, body: result.body });
  }
  response.writeHead(result.status, headers);
  response.end(result.body);
});

async function readStaticFile(pathname) {
  let relative = decodeURIComponent(pathname);
  if (relative.endsWith('/')) relative += 'index.html';
  const filePath = path.join(ROOT, path.normalize(relative));
  if (!filePath.startsWith(ROOT)) {
    return { status: 403, type: 'text/plain', body: 'Forbidden' };
  }
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error('not a file');
    const body = await readFile(filePath);
    return { status: 200, type: TYPES[path.extname(filePath)] ?? 'application/octet-stream', body };
  } catch {
    return { status: 404, type: 'text/plain; charset=utf-8', body: 'Not found' };
  }
}

server.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`Glimmerglide is running at http://${shown}:${PORT}/  (serving ${path.relative(process.cwd(), ROOT) || '.'})`);
  if (SIMULATE_CDN) console.log('Simulating a CDN that caches every URL forever.');
  console.log('Press Ctrl+C to stop.');
});
