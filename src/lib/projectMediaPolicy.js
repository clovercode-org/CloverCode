/** External code/fonts are supported; network images and media stay allowlisted. */
export function protectProjectPreview(source, origin, baseUrl) {
  const base = new URL(baseUrl, origin).href.replace(/\/$/, '');
  const local = (path) => `${base}/${path}`;
  // Only bundled assets, not user-uploaded storage or arbitrary same-origin URLs.
  const assets = [local('assets/'), local('src/assets/')];
  const images = [
    ...assets,
    'https://cdn.kastatic.org/third_party/javascript-khansrc/live-editor/build/images/',
  ];
  const media = [
    ...assets,
    'https://cdn.kastatic.org/third_party/javascript-khansrc/live-editor/sounds/',
  ];
  const scripts = [
    local('processing.js'),
    local('exporter.js'),
    local('shader-runtime.js'),
    'https://cdn.jsdelivr.net/npm/p5@2.3.0/lib/p5.min.js',
  ];
  const policy = [
    "default-src 'none'",
    `script-src 'unsafe-inline' 'unsafe-eval' data: blob: https: ${new URL(origin).origin} ${scripts.join(' ')}`,
    "style-src 'unsafe-inline' https:",
    'font-src data: https:',
    `img-src blob: ${images.join(' ')}`,
    `media-src data: blob: ${media.join(' ')}`,
    `connect-src data: blob: ${[...images, ...media].join(' ')}`,
    'worker-src blob:',
    // Bundled local HTML pages inherit this policy; external frames stay blocked.
    'frame-src data: blob: about:',
    "object-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ');
  const escaped = policy.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  // Before all user markup: even images or scripts placed before <head> are covered.
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${escaped}">${source.replace(/<!doctype[^>]*>/i, '')}`;
}
