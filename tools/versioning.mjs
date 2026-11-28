/** Cache-busting helpers shared by the build and its tests. */

/**
 * Append ?v=<id> to relative URLs. JS: import specifiers. HTML: src/href.
 * CSS: url(). Manifest: icon src. Runtime fetches use getAssetUrl() instead.
 */
export function addVersionToUrls(content, file, id) {
  const version = `?v=${encodeURIComponent(id)}`;
  const isRelative = (url) => !/^(?:[a-z]+:|\/\/|#|\/)/i.test(url) && !url.includes('?');
  if (file.endsWith('.js')) {
    return content
      .replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]+\.js)\2/g, (match, prefix, quote, url) =>
        isRelative(url) ? `${prefix}${quote}${url}${version}${quote}` : match,
      );
  }
  if (file.endsWith('.html')) {
    return content.replace(/\b(src|href)="([^"]+)"/g, (match, attribute, url) =>
      isRelative(url) && /\.(css|js|webmanifest|png|svg|ico)$/.test(url) ? `${attribute}="${url}${version}"` : match,
    );
  }
  if (file.endsWith('.css')) {
    return content.replace(/url\((['"]?)([^'")]+)\1\)/g, (match, quote, url) =>
      isRelative(url) && !url.startsWith('data:') ? `url(${quote}${url}${version}${quote})` : match,
    );
  }
  if (file.endsWith('.webmanifest')) {
    return content.replace(/("src"\s*:\s*")([^"]+)"/g, (match, prefix, url) =>
      isRelative(url) ? `${prefix}${url}${version}"` : match,
    );
  }
  return content;
}
