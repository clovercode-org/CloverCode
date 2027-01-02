import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

test('program picker keeps all nine creation routes with labelled icons', async () => {
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, entries: [] },
  });
  try {
    const { default: Picker } = await vite.ssrLoadModule(
      '/src/components/NewProgramDialog.jsx',
    );
    const html = renderToString(
      createElement(
        MemoryRouter,
        null,
        createElement(Picker, { onClose() {} }),
      ),
    );
    assert.match(html, /<dialog/);
    assert.match(html, /Create a new program/);
    assert.match(html, /aria-label="Close program picker"/);
    for (const route of [
      'html',
      'js',
      'pjs',
      'ctx2d',
      'shader',
      'wat',
      'cpp',
      'python',
      'ruby',
    ]) {
      assert.ok(html.includes(`href="/new/${route}"`), route);
    }
    assert.equal((html.match(/class="program-picker-icon"/g) ?? []).length, 9);
    assert.match(html, /ProcessingJS/);
    assert.match(html, /WebAssembly \/ WAT/);
    assert.equal(
      [...html.matchAll(/href="(\/new\/[^"]+)"/g)][0][1],
      '/new/pjs',
    );
  } finally {
    await vite.close();
  }
});
