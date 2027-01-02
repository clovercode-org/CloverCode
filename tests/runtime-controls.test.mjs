import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('native runtimes share the action-bar Restart rather than separate preview buttons', async () => {
  const read = (path) =>
    readFile(new URL(`../src/${path}`, import.meta.url), 'utf8');
  for (const language of ['Cpp', 'Python', 'Ruby']) {
    const source = await read(`components/CodeEditor/${language}Output.jsx`);
    assert.ok(source.includes('useRuntimeAutoRun'));
    assert.doesNotMatch(source, /<button\b/);
    assert.ok(source.includes('captureThumbnail'));
  }
  const editor = await read('components/CodeEditor/main.jsx');
  assert.match(editor, /restartProgram,\s*saveProjectError/);
  const workspace = await read('components/CodeEditor/Workspace.jsx');
  assert.doesNotMatch(workspace, /cppDock|pythonControls|rubyControls/);
  assert.equal(
    (workspace.match(/autoRun=\{data.autoPreview\}/g) ?? []).length,
    3,
  );
});

test('C++ renders input, output and errors in its preview, preserving compiler progress', async () => {
  const source = await readFile(
    new URL('../src/components/CodeEditor/CppOutput.jsx', import.meta.url),
    'utf8',
  );
  assert.match(source, /className="cpp-preview-output"/);
  assert.match(source, /<summary>Program input<\/summary>/);
  assert.match(source, /aria-label="Program output"/);
  assert.match(source, /aria-label="Compiler messages"/);
  assert.match(source, /Downloading compiler/);
  assert.match(source, /Math.floor\(progress \* 100\)/);
});

test('Ruby displays runtime status in the shared preview heading without extra buttons', async () => {
  const source = await readFile(
    new URL('../src/components/CodeEditor/RubyOutput.jsx', import.meta.url),
    'utf8',
  );
  assert.match(source, /createPortal\(/);
  assert.match(source, /className="runtime-heading-status"/);
  assert.doesNotMatch(source, /<p role="status">/);
  assert.doesNotMatch(source, /<button\b/);
  const workspace = await readFile(
    new URL('../src/components/CodeEditor/Workspace.jsx', import.meta.url),
    'utf8',
  );
  assert.match(workspace, /type === 'cpp' \|\| type === 'ruby'/);
  assert.match(
    workspace,
    /<RubyOutput\s+ref=\{data.rubyRef\}\s+controls=\{runtimeStatusHost\}/,
  );
});

test('Python displays runtime status in the shared preview heading without extra buttons', async () => {
  const source = await readFile(
    new URL('../src/components/CodeEditor/PythonOutput.jsx', import.meta.url),
    'utf8',
  );
  assert.match(source, /createPortal\(/);
  assert.match(source, /className="runtime-heading-status"/);
  assert.doesNotMatch(source, /<p role="status">|<button\b/);
  const workspace = await readFile(
    new URL('../src/components/CodeEditor/Workspace.jsx', import.meta.url),
    'utf8',
  );
  assert.match(
    workspace,
    /type === 'cpp' \|\| type === 'ruby' \|\| type === 'python'/,
  );
  assert.match(
    workspace,
    /<PythonOutput\s+ref=\{data.pythonRef\}\s+controls=\{runtimeStatusHost\}/,
  );
});
