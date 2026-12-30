import test from 'node:test';
import assert from 'node:assert/strict';
import { Text } from '@codemirror/state';
import { cppDiagnostics } from '../src/lib/cppDiagnostics.js';
import { compileCpp } from '../src/lib/cppCompiler.js';

test('underlines the right word, for the open file only', async () => {
  const content = 'int main() {\n  /* é */ oops;\n}';
  const { diagnostics } = await compileCpp([{ name: 'main.cpp', content }]);
  const doc = Text.of(content.split('\n'));
  const [found] = cppDiagnostics(diagnostics, 'main.cpp', doc);
  assert.equal(doc.sliceString(found.from, found.to), 'oops');
  assert.equal(found.severity, 'error');
  assert.deepEqual(cppDiagnostics(diagnostics, 'other.cpp', doc), []);
});
