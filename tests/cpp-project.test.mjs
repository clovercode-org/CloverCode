import test from 'node:test';
import assert from 'node:assert/strict';
import { compileCpp } from '../src/lib/cppCompiler.js';
import { runWasi } from '../src/lib/runWasi.js';
import { DEFAULT_CPP_FILES } from '../src/lib/cppProject.js';

test('the starter circles compile cleanly, fall and stay inside', async () => {
  const result = await compileCpp(DEFAULT_CPP_FILES);
  assert.ok(result.ok, result.diagnostics);
  assert.equal(result.diagnostics, '');

  const drawn = [];
  await runWasi(result.wasm, {
    onFrame: (commands) =>
      drawn.push(commands.filter(([name]) => name === 'circle')),
    onTick: () => {
      if (drawn.length >= 300) throw new Error('enough');
    },
  });
  assert.ok(drawn.every((circles) => circles.length === 4));
  assert.ok(drawn.at(-1)[0][2] > drawn[0][0][2], 'the first circle fell');
  for (const [, x, y] of drawn.flat()) {
    assert.ok(x >= 30 && x <= 370 && y <= 370, `${x}, ${y}`);
  }
});
