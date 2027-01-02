import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';

test('thumbnail keeps a blurred backdrop behind the intact foreground artwork', async () => {
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, entries: [] },
  });
  try {
    const { default: Thumbnail } = await vite.ssrLoadModule(
      '/src/components/ProgramThumbnail.jsx',
    );
    const html = renderToString(
      createElement(Thumbnail, { src: 'https://example.test/wide.png' }),
    );
    assert.ok(
      html.indexOf('program-thumbnail-backdrop') <
        html.indexOf('program-thumbnail-art'),
    );
    assert.equal(
      (html.match(/src="https:\/\/example.test\/wide.png"/g) ?? []).length,
      2,
    );
    assert.match(html, /class="program-thumbnail-image"/);
    assert.match(html, /<span class="program-thumbnail-backdrop"><img/);
    const empty = renderToString(createElement(Thumbnail));
    assert.doesNotMatch(empty, /<img/);
  } finally {
    await vite.close();
  }
});
