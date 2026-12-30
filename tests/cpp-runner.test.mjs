import test from 'node:test';
import assert from 'node:assert/strict';
import { createCppRunner } from '../src/lib/cppRunner.js';

/** Fake workers: `reply` decides what each one sends back. */
function setup(run, options) {
  const made = { compile: 0, run: 0, killed: 0 };
  const fake = (kind, reply) => () => {
    made[kind] += 1;
    const worker = {
      postMessage: () =>
        queueMicrotask(() => reply((data) => worker.onmessage?.({ data }))),
      terminate: () => {
        made.killed += 1;
      },
    };
    return worker;
  };
  const runner = createCppRunner({
    ...options,
    createCompileWorker: fake('compile', (send) =>
      send({ type: 'done', result: { ok: true, diagnostics: '' } }),
    ),
    createRunWorker: fake('run', run),
  });
  return { runner, made };
}

const prints = (send) => send({ type: 'output', stream: 'stdout', text: 'hi' });

test('reuses the compiler and replaces the program worker', async () => {
  const { runner, made } = setup((send) =>
    send({ type: 'done', result: { exitCode: 0 } }),
  );
  await runner.run([]);
  assert.equal((await runner.run([])).status, 'ok');
  assert.deepEqual(made, { compile: 1, run: 2, killed: 2 });
});

test('times out an endless program and keeps its output', async () => {
  const { runner, made } = setup(prints, { timeoutMs: 20 });
  const result = await runner.run([]);
  assert.equal(result.status, 'timeout');
  assert.equal(result.stdout, 'hi');
  assert.equal(made.killed, 1);
});

test('stop ends a running program', async () => {
  const { runner } = setup(prints);
  const pending = runner.run([], { onOutput: () => runner.stop() });
  assert.equal((await pending).status, 'stopped');
});

test('gives a program that draws more time', async () => {
  const { runner } = setup(
    (send) => {
      send({ type: 'frame', commands: [] });
      setTimeout(() => send({ type: 'done', result: { exitCode: 0 } }), 40);
    },
    { timeoutMs: 10, graphicsTimeoutMs: 500 },
  );
  assert.equal((await runner.run([])).status, 'ok');
});

test('stops an animation only when a frame stalls', async () => {
  const { runner } = setup(
    (send) => {
      let ticks = 0;
      const id = setInterval(() => {
        send({ type: 'tick' });
        if (++ticks === 5) clearInterval(id);
      }, 10);
    },
    { timeoutMs: 15, stallTimeoutMs: 50 },
  );
  const start = Date.now();
  assert.equal((await runner.run([])).status, 'timeout');
  assert.ok(Date.now() - start >= 80);
});
