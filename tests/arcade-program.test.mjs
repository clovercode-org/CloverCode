import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

test('Arcade shows program controls only for the matching project', async (t) => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, entries: [] },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(
        'https://example.invalid',
      ),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('test'),
    },
  });
  t.after(() => vite.close());
  const { ProgramBar } = await vite.ssrLoadModule(
    '/src/arcade/ArcadeProgram.jsx',
  );
  const game = { projectId: 'original', title: 'Game', author: 'Creator' };
  const project = {
    id: 'original',
    title: 'Published game',
    is_published: true,
    author_id: 'player',
    profiles: { username: 'Creator' },
    created_at: '2026-12-01T12:00:00Z',
    updated_at: '2026-12-02T12:00:00Z',
  };
  const render = (row) =>
    renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ProgramBar, { game, project: row }),
      ),
    );

  const bar = render(project);
  assert.match(
    bar,
    /<h1><a [^>]*href="\/project\/original"[^>]*>Published game<\/a><\/h1>/,
  );
  assert.match(bar, /Report this program/);
  assert.match(bar, /Star this program/);
  assert.match(bar, /Created /);
  assert.match(bar, /Updated /);
  assert.ok(
    bar.includes(project.created_at) && bar.includes(project.updated_at),
  );
  assert.match(bar, /href="\/profile\/player"/);
  assert.match(bar, /Loading subscribers/);
  assert.match(bar, /Vote Up/);

  for (const row of [
    null,
    { ...project, id: 'previous' },
    { ...project, is_published: false },
  ]) {
    assert.match(render(row), /by Creator/);
    assert.doesNotMatch(
      render(row),
      /href=|Vote Up|Loading subscribers|Star this program|Report this program/,
    );
  }
});
