import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { parseHtmlProjectFiles } from '../src/lib/projectFiles.js';

// Storage and network modules are replaced, so nothing leaves this machine.
const STUBS = {
  'project-storage': `
    export const putProjectCode = async (id, code) => globalThis.saved.push(code);
    export const deleteProjectCode = async () => {};
    export const storedCodeMetadata = () => ({});`,
  sharedCode: `export const shareProjectCode = async () => {};`,
  'content-api': `export const contentId = (id) => id;
    export const contentRequest = async () => {};`,
};

test('saving a new C++ project stores files that load back', async (t) => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'silent',
    plugins: [
      {
        name: 'stubs',
        enforce: 'pre',
        resolveId: (id) => {
          const name = id.split('/').pop();
          return STUBS[name] ? `\0${name}` : null;
        },
        load: (id) => STUBS[id.slice(1)],
      },
    ],
  });
  t.after(() => server.close());
  const { default: saveProgram } = await server.ssrLoadModule(
    '/src/components/CodeEditor/save-program.jsx',
  );

  globalThis.saved = [];
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({ fillRect() {}, fillText() {} }),
      toDataURL: () => 'data:image/png;base64,AA==',
    }),
  };
  const session = { user: { id: 'me' } };
  const files = [
    { name: 'main.cpp', content: '#include "a.h"\nint main() {}' },
    { name: 'a.h', content: '// header' },
  ];
  const inserted = [];
  const errors = [];
  const nothing = () => {};

  await saveProgram({
    session,
    project: { newly_made: true, code: { kind: 'cpp' }, type: 'cpp' },
    supabase: {
      auth: { getSession: async () => ({ data: { session } }) },
      from: () => ({
        insert: (row) => {
          inserted.push(row);
          return {
            select: () => ({ single: async () => ({ data: { id: row.id } }) }),
          };
        },
      }),
    },
    editorReady: true,
    previewRef: { current: null },
    editorTitle: 'My C++',
    editedFiles: files,
    entryFile: 'main.cpp',
    setSavingProject: nothing,
    setSaveProjectError: (message) => message && errors.push(message),
    setSaveProjectStatus: nothing,
    setEditorTitle: nothing,
    uploadThumbnail: async () => 'thumb.png',
    navigate: nothing,
  });

  assert.deepEqual(errors, []);
  assert.equal(inserted[0].title, 'My C++');
  const [code] = globalThis.saved;
  assert.equal(code.kind, 'cpp');
  const loaded = parseHtmlProjectFiles(code);
  assert.equal(loaded.entry, 'main.cpp');
  assert.deepEqual(
    loaded.files
      .map(({ name, content }) => ({ name, content }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [...files].sort((a, b) => a.name.localeCompare(b.name)),
  );
});
