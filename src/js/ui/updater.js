/**
 * Automatic updates that survive aggressive CDN caching (e.g. Cloudflare in
 * front of GitHub Pages). See docs/RESEARCH.md → "Updates behind a CDN".
 *
 *  1. version.json is fetched with a unique query string (?t=<now>) and
 *     `cache: 'no-store'`, so neither the browser nor a CDN can answer with
 *     an old copy.
 *  2. If its build id differs from the running one, the service worker is
 *     re-registered as `sw.js?v=<new id>` – a new URL, so it is fetched fresh.
 *  3. The new worker precaches `file?v=<new id>` URLs and takes over.
 *  4. On `controllerchange` the page reloads – right away when the player is
 *     in a menu, otherwise as soon as they leave the level (or tap Restart).
 */

import { BUILD } from '../version.js';

const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const INSTALL_TIMEOUT_MS = 90 * 1000;

let status = { state: 'idle', remote: null };
const listeners = new Set();
let canReloadNow = () => true;
let reloadPending = false;
let initialised = false;

/** Subscribe to status changes: { state, remote }. Returns an unsubscribe. */
export function onUpdateStatus(listener) {
  listeners.add(listener);
  listener(status);
  return () => listeners.delete(listener);
}

/** Tell the updater whether reloading right now would interrupt the player. */
export function setReloadGuard(guard) {
  canReloadNow = guard;
}

/** Call when the player reaches a safe place (menu); applies a waiting update. */
export function applyPendingUpdate() {
  if (reloadPending && canReloadNow()) reloadPage();
}

export function isServiceWorkerSupported() {
  return 'serviceWorker' in navigator && globalThis.isSecureContext;
}

export async function initUpdater() {
  if (initialised) return;
  initialised = true;
  if (!isServiceWorkerSupported()) {
    setStatus({ state: 'unsupported' });
    return;
  }

  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // The first install also fires controllerchange; only reload for updates.
    if (!hadController && !reloadPending && status.state !== 'installing') return;
    reloadPending = true;
    rememberUpdate();
    setStatus({ state: 'ready', remote: status.remote });
    applyPendingUpdate();
  });

  try {
    await registerWorker(BUILD.id);
  } catch (error) {
    console.warn('Service worker registration failed', error);
  }

  setTimeout(() => checkForUpdates(), 1500);
  setInterval(() => {
    if (document.visibilityState === 'visible') checkForUpdates();
  }, CHECK_INTERVAL_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdates();
  });
  globalThis.addEventListener('online', () => checkForUpdates());
}

/** Fetch version.json and install a newer build if there is one. */
export async function checkForUpdates() {
  if (status.state === 'installing' || status.state === 'ready') return status;
  if (!isServiceWorkerSupported()) {
    setStatus({ state: 'unsupported' });
    return status;
  }
  setStatus({ state: 'checking', remote: status.remote });
  let remote;
  try {
    const response = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    remote = await response.json();
  } catch {
    setStatus({ state: 'offline', remote: status.remote });
    return status;
  }
  if (!remote?.id || remote.id === BUILD.id) {
    setStatus({ state: 'latest', remote });
    return status;
  }
  setStatus({ state: 'installing', remote });
  try {
    const registration = await registerWorker(remote.id);
    watchInstall(registration, remote);
  } catch (error) {
    console.warn('Update failed', error);
    setStatus({ state: 'offline', remote });
  }
  return status;
}

/**
 * If the new worker fails to install (e.g. a file 404s while a deployment is
 * still propagating), go back to a state from which the next check retries.
 */
function watchInstall(registration, remote) {
  const resetIfStuck = () => {
    if (status.state === 'installing') setStatus({ state: 'offline', remote });
  };
  const worker = registration.installing ?? registration.waiting;
  worker?.addEventListener('statechange', () => {
    if (worker.state === 'redundant') resetIfStuck();
  });
  setTimeout(resetIfStuck, INSTALL_TIMEOUT_MS);
}

/** Returns the version we just updated to (once), for a "what's new" toast. */
export function takeUpdateNotice() {
  try {
    const previous = sessionStorage.getItem('glimmerglide.updatedFrom');
    sessionStorage.removeItem('glimmerglide.updatedFrom');
    return previous && previous !== BUILD.id ? BUILD.version : null;
  } catch {
    return null;
  }
}

async function registerWorker(buildId) {
  const registration = await navigator.serviceWorker.register(`sw.js?v=${encodeURIComponent(buildId)}`, {
    scope: './',
    updateViaCache: 'none',
  });
  return registration;
}

function rememberUpdate() {
  try {
    sessionStorage.setItem('glimmerglide.updatedFrom', BUILD.id);
  } catch {
    // Not important.
  }
}

function reloadPage() {
  reloadPending = false;
  globalThis.location.reload();
}

function setStatus(next) {
  status = next;
  for (const listener of listeners) listener(status);
}
