import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

test('Arcade shows program controls only for the matching project', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, entries: [] },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://example.invalid'),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('test'),
    },
  });
  t.after(() => vite.close());
  const { ProgramBar } = await vite.ssrLoadModule('/src/arcade/ArcadeProgram.jsx');
  const game = { projectId: 'original', author: 'Creator' };
  const project = { id: 'original', author_id: 'player', profiles: { username: 'Creator' } };
  const render = row => renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(ProgramBar, { game, project: row })));

  const bar = render(project);
  assert.match(bar, /href="\/project\/original"/);
  assert.match(bar, /href="\/profile\/player"/);
  assert.match(bar, /Loading subscribers/);
  assert.match(bar, /Vote Up/);

  for (const row of [null, { ...project, id: 'previous' }]) {
    assert.match(render(row), /by Creator/);
    assert.doesNotMatch(render(row), /href=|Vote Up|Loading subscribers/);
  }
});
