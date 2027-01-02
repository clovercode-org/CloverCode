import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { foldable, StreamLanguage } from '@codemirror/language';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { getDocumentationSection } from '../src/lib/documentationSections.js';
import { findDefinition } from '../src/lib/editorDefinitions.js';
import { getProjectType } from '../src/lib/projectType.js';
import { cleanError, errorLine } from '../src/lib/rubyDiagnostics.js';
import { rubyFolding } from '../src/lib/rubyFolding.js';
import { createRubyRunner } from '../src/lib/rubyRunner.js';
import { WORKER_SOURCE } from '../src/lib/rubyWorker.js';
import { editorCommentFolding } from '../src/lib/editorCommentFolding.js';

const program = `class Ball
  def move
    bounce
  end

  def bounce
    puts "boing"
  end
end

class Box
  def bounce
    puts "thud"
  end
end

ball = Ball.new
ball.move
ball.bounce
`;

const editor = EditorState.create({
  doc: program,
  extensions: [StreamLanguage.define(ruby), rubyFolding],
});

function jumpFrom(lineNumber, name) {
  const line = editor.doc.line(lineNumber);
  const found = findDefinition(editor, line.from + line.text.indexOf(name) + 1);
  return found && editor.doc.lineAt(found.definition.from).number;
}

function fakePage() {
  let listener;
  const frames = [];
  return {
    frames,
    send: (data, source = frames.at(-1).contentWindow) =>
      listener({ source, data }),
    addEventListener: (_, fn) => (listener = fn),
    removeEventListener() {},
    document: {
      createElement() {
        const frame = {
          contentWindow: { postMessage() {} },
          setAttribute() {},
          remove() {},
        };
        frames.push(frame);
        return frame;
      },
      body: { append() {} },
    },
  };
}

test('worker source is valid JavaScript', () => {
  new Function(WORKER_SOURCE.replace(/^\s*import .* from /gm, 'void '));
});

test('runner passes on output and drawings, and ignores strangers', async () => {
  const page = fakePage();
  const runner = createRubyRunner({ page });
  let output = '';
  const drawings = [];
  const run = runner.run([], {
    onOutput: (text) => (output += text),
    onFrame: (commands) => drawings.push(commands),
  });

  page.send({ type: 'output', value: 'hi' });
  page.send({ type: 'output', value: 'no' }, {});
  page.send({ type: 'frame', value: [['clear', 0]] });
  page.send({ type: 'frame', value: 'not a list' });
  page.send({ type: 'done' });

  assert.deepEqual(await run, { status: 'ok' });
  assert.equal(output, 'hi');
  assert.deepEqual(drawings, [[['clear', 0]]]);
});

test('stop ends a run', async () => {
  const runner = createRubyRunner({ page: fakePage() });
  const run = runner.run([]);
  runner.stop();
  assert.deepEqual(await run, { status: 'stopped' });
});

test('errors hide our loader and point at the right line', () => {
  const error = cleanError(
    "/main.rb:3:in 'Object#go': undefined local variable or method 'nope' for main (NameError)\n/main.rb:5:in '<top (required)>'\neval:1:in '<main>'",
  );
  assert.ok(!error.includes('eval:1'));
  assert.equal(errorLine(error, 'main.rb'), 3);
  assert.equal(errorLine(error, 'other.rb'), null);
});

test('saved Ruby projects are still Ruby', () => {
  const code = { format: 'multifile', kind: 'ruby' };
  assert.equal(getProjectType({ code }), 'ruby');
  assert.equal(getDocumentationSection({ code }), 'ruby');
  assert.equal(getDocumentationSection({ type: 'ruby' }), 'ruby');
});

test('blocks fold down to their end', () => {
  const foldEnd = (number) => {
    const line = editor.doc.line(number);
    const range = foldable(editor, line.from, line.to);
    return range && editor.doc.lineAt(range.to).number;
  };
  assert.equal(foldEnd(1), 8);
  assert.equal(foldEnd(2), 3);
  assert.equal(foldEnd(17), null);
});

test('Shift+click finds definitions', () => {
  assert.equal(jumpFrom(3, 'bounce'), 6);
  assert.equal(jumpFrom(17, 'Ball'), 1);
  assert.equal(jumpFrom(18, 'move'), 2);
  assert.equal(jumpFrom(19, 'bounce'), null);
});

test('marked comment regions fold', () => {
  const state = EditorState.create({
    doc: '# setup {\nx = 1\n# }\n',
    extensions: [StreamLanguage.define(ruby), editorCommentFolding],
  });
  const line = state.doc.line(1);
  const range = foldable(state, line.from, line.to);
  assert.equal(state.doc.lineAt(range.to).number, 3);
});
