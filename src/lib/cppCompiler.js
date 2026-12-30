/**
 * Compiles C++ to a WASI WebAssembly program with Clang, entirely on this machine.
 * @module lib/cppCompiler
 */
import { runClang } from '@yowasp/clang';
import { CLOVER_HEADER } from './cppGraphics.js';

export const CPP_FLAGS = [
  '-std=c++20',
  '-O1',
  '-Wall',
  '-fno-exceptions',
  '-fdiagnostics-color=never',
];

const SOURCE_RE = /\.(cpp|cc|cxx)$/i;

/**
 * @param {Object[]} files `{ name, content }` sources and headers. Folders are allowed.
 * @param {Function} [onProgress] Gets 0 to 1 while the compiler downloads.
 * @returns {Promise<Object>} `ok`, `diagnostics` text, and `wasm` bytes when `ok`.
 */
export async function compileCpp(files, onProgress) {
  const sources = files
    .filter((file) => SOURCE_RE.test(file.name))
    .map((file) => file.name);
  if (sources.length === 0) {
    return { ok: false, diagnostics: 'Add at least one .cpp file.' };
  }

  // The compiler takes folders as nested objects.
  // A project's own files replace the built-in ones. clover.h is the old name.
  const tree = {
    clovercode: { canvas: CLOVER_HEADER },
    'clover.h': '#pragma once\n#include <clovercode/canvas>\n',
  };
  for (const { name, content } of files) {
    const parts = name.split('/');
    const leaf = parts.pop();
    let folder = tree;
    for (const part of parts) folder = folder[part] ??= {};
    folder[leaf] = content;
  }

  const decoder = new TextDecoder();
  let diagnostics = '';
  const collect = (bytes) => {
    if (bytes) diagnostics += decoder.decode(bytes, { stream: true });
  };

  // Load first: runClang doesn't pass the progress callback on while compiling.
  await runClang(
    null,
    {},
    {
      fetchProgress: ({ doneLength, totalLength }) =>
        onProgress?.(doneLength / totalLength),
    },
  );

  try {
    const output = await runClang(
      // "./" stops a file named like "-x.cpp" being read as an option.
      [
        'clang++',
        ...CPP_FLAGS,
        '-I.',
        ...sources.map((name) => `./${name}`),
        '-o',
        'program.wasm',
      ],
      tree,
      {
        stdout: collect,
        stderr: collect,
      },
    );
    return { ok: true, diagnostics, wasm: output['program.wasm'] };
  } catch (error) {
    // A non-zero exit means the code has errors. Anything else is our problem.
    if (typeof error?.code !== 'number') throw error;
    return { ok: false, diagnostics };
  }
}
