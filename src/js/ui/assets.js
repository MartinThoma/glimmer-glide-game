import { BUILD } from '../version.js';

/**
 * URL for a file shipped with the game, tagged with the build id so that a
 * CDN can never hand out a file from an older version.
 */
export function getAssetUrl(path) {
  return `${path}?v=${encodeURIComponent(BUILD.id)}`;
}

/**
 * Link to the source repository. On GitHub Pages (user.github.io/repo/) it is
 * derived from the address; otherwise the <meta name="repository"> wins.
 */
export function getRepositoryUrl(location = globalThis.location) {
  const meta = globalThis.document?.querySelector('meta[name="repository"]')?.content;
  if (meta) return meta;
  const match = location?.hostname?.match(/^([^.]+)\.github\.io$/i);
  if (match) {
    const repo = location.pathname.split('/').filter(Boolean)[0];
    return repo ? `https://github.com/${match[1]}/${repo}` : `https://github.com/${match[1]}/${match[1]}.github.io`;
  }
  return 'https://github.com/';
}
