import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

let vite;
let NewProgramGate;
let NewProgramGateView;
let SaveButton;
let authState;

before(async () => {
  vite = await createServer({
    plugins: [
      {
        name: 'test-auth-context',
        enforce: 'pre',
        load(id) {
          if (id.replaceAll('\\', '/').endsWith('/src/lib/AuthContext.jsx')) {
            return 'export const authState = { session: null }; export const useAuth = () => authState;';
          }
        },
      },
    ],
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, entries: [] },
  });
  ({ default: NewProgramGate, NewProgramGateView } = await vite.ssrLoadModule(
    '/src/components/NewProgramGate.jsx',
  ));
  ({ default: SaveButton } = await vite.ssrLoadModule(
    '/src/components/CodeEditor/Buttons/SaveButton.jsx',
  ));
  ({ authState } = await vite.ssrLoadModule('/src/lib/AuthContext.jsx'));
});

after(async () => {
  await vite?.close();
});

function renderGate(session, loading = false) {
  return renderToString(
    createElement(
      MemoryRouter,
      null,
      createElement(
        NewProgramGate,
        { session, loading, returnTo: '/new/html' },
        createElement('div', null, 'Program editor'),
      ),
    ),
  );
}

test('signed-out and loading visitors can edit a new program without signing in', () => {
  const signedOut = renderGate(null);
  assert.match(signedOut, /Program editor/);
  assert.doesNotMatch(signedOut, /Log in to create a program/);

  const loading = renderGate(null, true);
  assert.match(loading, /Program editor/);
  assert.doesNotMatch(loading, /Checking sign-in/);
});

test('signed-in visitors can reach a new-program editor', () => {
  assert.match(renderGate({ user: { id: 'user-1' } }), /Program editor/);
});

test('losing a session keeps an open editor mounted and offers sign-in in another tab', () => {
  const html = renderToString(
    createElement(
      MemoryRouter,
      null,
      createElement(
        NewProgramGateView,
        {
          session: null,
          loading: false,
          wasSignedIn: true,
          returnTo: '/new/html',
        },
        createElement('div', null, 'Unsaved code'),
      ),
    ),
  );
  assert.match(html, /Unsaved code/);
  assert.match(html, /log in in another tab/);
});

test('guests can save new drafts but never get owner Save on existing programs', () => {
  const renderSave = (session, authorId, newlyMade = false) => {
    authState.session = session;
    return renderToString(
      createElement(SaveButton, {
        project: { author_id: authorId, newly_made: newlyMade },
        savingProject: false,
        editorReady: true,
        saveProgram() {},
      }),
    );
  };
  try {
    assert.match(renderSave(null, undefined, true), /Save/);
    assert.doesNotMatch(renderSave(null, undefined), /Save/);
    assert.doesNotMatch(renderSave({ user: {} }, undefined), /Save/);
    assert.doesNotMatch(
      renderSave({ user: { id: 'other-user' } }, 'user-1'),
      /Save/,
    );
    assert.match(renderSave({ user: { id: 'user-1' } }, 'user-1'), /Save/);
  } finally {
    authState.session = null;
  }
});
