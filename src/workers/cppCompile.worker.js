/**
 * Stays alive between runs, so the compiler is only loaded once.
 * @module workers/cppCompile
 */
import { compileCpp } from '../lib/cppCompiler';

self.onmessage = async ({ data }) => {
  try {
    const result = await compileCpp(data.files, (progress) =>
      self.postMessage({ type: 'progress', progress }),
    );
    self.postMessage({ type: 'done', result });
  } catch (error) {
    self.postMessage({
      type: 'failed',
      error: error?.message ?? String(error),
    });
  }
};
