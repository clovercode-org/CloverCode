import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

let vite, Editor, CollabModal;
const session = { user: { id: 'owner' } };
const project = { id: 'example', author_id: 'owner', title: 'Demo', code: { format: 'pjs', source: 'draw();' } };
const render = (component, props) => renderToStaticMarkup(
  createElement(MemoryRouter, null, createElement(component, props)),
);

before(async () => {
  // Keep real editor state and actions, replacing the browser-only workspace and remote services.
  const stubs = {
    'lib/AuthContext.jsx': 'export const useAuth = () => ({ session: { user: {id:"owner"} } });',
    'lib/supabase.js': 'export const supabase = {};',
    'lib/storage.js': 'export const uploadDataUrl = () => {};',
    'lib/useUnsavedWarning.js': 'export default function useUnsavedWarning() {}',
    'components/CodeEditor/Heading.jsx': 'export default () => "Project heading";',
    'components/CodeEditor/ActionBar.jsx': 'export default () => "Ordinary actions";',
    'components/CodeEditor/save-program.js': 'export default () => {};',
    'components/CodeEditor/Workspace.jsx': `
      import {createElement} from 'react';
      export default ({children, data}) =>
        createElement('section', {'data-title-locked': data.readOnlyTitle}, children);
    `,
  };
  vite = await createServer({
    plugins: [{
      name: 'collaboration-editor-fixture',
      enforce: 'pre',
      load(id) { return stubs[id.replaceAll('\\', '/').split('/src/').at(-1)]; },
    }],
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, entries: [] },
  });
  ({ default: Editor } = await vite.ssrLoadModule('/src/components/CodeEditor/main.jsx'));
  ({ default: CollabModal } = await vite.ssrLoadModule('/src/components/CodeEditor/Modals/CollabModal.jsx'));
  globalThis.window = { location: { origin: 'http://localhost' } };
});

after(async () => { delete globalThis.window; await vite?.close(); });

test('only signed-in saved projects link to collaboration from Manage contributors', () => {
  const props = { session, project, contributors: [], contributorSuggestions: [], contributorUsername: '' };
  const html = render(CollabModal, props);
  assert.match(html, /href="\/collaboration\/example"/);
  assert.match(html, /Add contributor/);
  assert.doesNotMatch(render(CollabModal, { ...props, session: null }), /Open collaboration/);
  assert.doesNotMatch(render(CollabModal, { ...props, project: { ...project, newly_made: true } }), /Open collaboration/);
});

test('ordinary projects keep the editor heading and save controls', () => {
  const html = render(Editor, { project });
  assert.match(html, /Project heading/);
  assert.match(html, /data-title-locked="false">Ordinary actions/);
  assert.doesNotMatch(html, /Commit changes/);
});

test('branch actions replace standard controls and lock the title', () => {
  const html = render(Editor, { project, collaboration: { canWrite: true } });
  assert.match(html, /data-title-locked="true"/);
  assert.match(html, /Commit message/);
  assert.match(html, /Commit changes/);
  assert.doesNotMatch(html, /Project heading|Ordinary actions/);
});

test('a historical revision cannot commit, and conflict resolution has separate controls', () => {
  const preview = render(Editor, { project, collaboration: { canWrite: false } });
  assert.match(preview, /Preview only/);
  assert.doesNotMatch(preview, /Commit changes|Ordinary actions|Save resolution/);
  const resolving = render(Editor, { project, collaboration: { canWrite: true, resolving: true, busy: true } });
  assert.match(resolving, /disabled="">Save resolution/);
  assert.doesNotMatch(resolving, /Commit message|Commit changes/);
});
