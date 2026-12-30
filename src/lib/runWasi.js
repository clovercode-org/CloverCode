/**
 * Runs a compiled WASI program. It blocks until the program ends, so the app
 * must only call it from a worker that it can terminate.
 * @module lib/runWasi
 */
import {
  WASI,
  File,
  OpenFile,
  ConsoleStdout,
  WASIProcExit,
} from '@bjorn3/browser_wasi_shim';
import { ANIMATE, createGraphics } from './cppGraphics.js';

export const MAX_OUTPUT = 100_000;

/**
 * @param {Uint8Array} wasm
 * @param {Object} [options] `stdin` text, and `onOutput(key, text)` for live output.
 * @returns {Promise<Object>} `exitCode`, `stdout`, `stderr`, and `error` after a crash.
 */
export async function runWasi(
  wasm,
  { stdin = '', onOutput, onFrame, onTick, mouse, keyboard } = {},
) {
  const result = { exitCode: 0, stdout: '', stderr: '', error: '' };
  let length = 0;

  const stream = (key) => {
    const decoder = new TextDecoder();
    return new ConsoleStdout((bytes) => {
      length += bytes.length;
      if (length > MAX_OUTPUT)
        throw new Error('Too much output. Is there an endless loop?');
      const text = decoder.decode(bytes, { stream: true });
      result[key] += text;
      onOutput?.(key, text);
    });
  };

  const input = new OpenFile(new File(new TextEncoder().encode(stdin)));
  const wasi = new WASI(
    ['program'],
    [],
    [input, stream('stdout'), stream('stderr')],
    { debug: false },
  );

  let memory;
  const graphics = createGraphics(() => memory, onFrame, mouse, keyboard);

  try {
    const { instance } = await WebAssembly.instantiate(wasm, {
      wasi_snapshot_preview1: wasi.wasiImport,
      clover: graphics.imports,
    });
    memory = instance.exports.memory;
    try {
      result.exitCode = wasi.start(instance);
    } catch (error) {
      if (error !== ANIMATE) throw error;
      // Pausing between frames lets mouse and key messages reach the worker.
      // This ends when the program exits or crashes, or the worker is stopped.
      for (;;) {
        graphics.flush();
        onTick?.();
        await new Promise((resolve) => setTimeout(resolve, 16));
        graphics.nextFrame();
        instance.exports.clover_frame();
      }
    }
  } catch (error) {
    if (error instanceof WASIProcExit) result.exitCode = error.code;
    else {
      result.exitCode = 1;
      result.error = error.message;
    }
  }
  // Shows anything drawn without a final present().
  graphics.flush();
  return result;
}
