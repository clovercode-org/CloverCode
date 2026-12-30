/**
 * Compiles and runs C++ in workers, with stop and a time limit.
 * @module lib/cppRunner
 */
const compileWorker = () =>
  new Worker(new URL('../workers/cppCompile.worker.js', import.meta.url), {
    type: 'module',
  });
const runWorker = () =>
  new Worker(new URL('../workers/cppRun.worker.js', import.meta.url), {
    type: 'module',
  });

/**
 * @param {Object} [options] `timeoutMs` limits running, not compiling.
 * `graphicsTimeoutMs` replaces it once a program draws. An animating program has no
 * limit, but stops if one frame takes `stallTimeoutMs`. The worker factories are
 * replaced in tests.
 * @returns {Object} `run(files, { stdin, onStatus, onProgress, onOutput })`, `mouse(state)`, `key(code, down)`, `stop()` and `dispose()`.
 */
export function createCppRunner({
  timeoutMs = 10_000,
  graphicsTimeoutMs = 60_000,
  stallTimeoutMs = 5_000,
  createCompileWorker = compileWorker,
  createRunWorker = runWorker,
} = {}) {
  let compiler = null;
  let cancel = null;
  let active = null;

  const mouse = (state) => active?.postMessage({ type: 'mouse', mouse: state });

  const key = (code, down) => active?.postMessage({ type: 'key', code, down });

  const stop = () => cancel?.('stopped');

  const dispose = () => {
    stop();
    compiler?.terminate();
    compiler = null;
  };

  function run(
    files,
    { stdin = '', onStatus, onProgress, onOutput, onFrame } = {},
  ) {
    stop();
    return new Promise((resolve) => {
      const result = {
        status: 'ok',
        diagnostics: '',
        stdout: '',
        stderr: '',
        exitCode: null,
        error: '',
      };
      let program = null;
      let timer;
      let drew = false;

      const finish = (status, extra) => {
        clearTimeout(timer);
        cancel = null;
        active = null;
        program?.terminate();
        if (compiler) compiler.onmessage = compiler.onerror = null;
        resolve({ ...result, ...extra, status });
      };

      // A worker that was interrupted or broke mid-compile can't be reused.
      const dropCompiler = () => {
        compiler?.terminate();
        compiler = null;
      };

      cancel = (status) => {
        if (!program) dropCompiler();
        finish(status);
      };

      const execute = (wasm) => {
        onStatus?.('running');
        program = createRunWorker();
        active = program;
        program.onerror = (event) => finish('failed', { error: event.message });
        program.onmessage = ({ data }) => {
          if (data.type === 'frame') {
            // Animations get longer. Only the first frame restarts the clock.
            if (!drew) {
              drew = true;
              clearTimeout(timer);
              timer = setTimeout(() => cancel('timeout'), graphicsTimeoutMs);
            }
            onFrame?.(data.commands);
          } else if (data.type === 'tick') {
            clearTimeout(timer);
            timer = setTimeout(() => cancel('timeout'), stallTimeoutMs);
          } else if (data.type === 'output') {
            result[data.stream] += data.text;
            onOutput?.(data.stream, data.text);
          } else finish('ok', data.result);
        };
        timer = setTimeout(() => cancel('timeout'), timeoutMs);
        program.postMessage({ wasm, stdin });
      };

      const fail = (error) => {
        dropCompiler();
        finish('failed', { error });
      };

      onStatus?.('compiling');
      try {
        compiler ??= createCompileWorker();
        compiler.onerror = (event) =>
          fail(event.message || 'The compiler could not start.');
        compiler.onmessage = ({ data }) => {
          if (data.type === 'progress') return onProgress?.(data.progress);
          if (data.type === 'failed') return fail(data.error);
          const { ok, diagnostics, wasm } = data.result;
          result.diagnostics = diagnostics;
          if (ok) execute(wasm);
          else finish('compile-error');
        };
        compiler.postMessage({ files });
      } catch (error) {
        fail(error.message);
      }
    });
  }

  return { run, mouse, key, stop, dispose };
}
