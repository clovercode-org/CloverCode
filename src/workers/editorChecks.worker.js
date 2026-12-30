import { getBuddyTip } from '../lib/errorBuddy.js';

// JSHint's browser bundle expects a window global, even in a worker.
globalThis.window = globalThis;

self.onmessage = async ({ data: { source, runtime } }) => {
  try {
    const { lintJavaScript } = await import('../lib/lintJavaScript.js');
    const lint = source === null ? { errors: [] } : lintJavaScript(source);
    self.postMessage({
      ...lint,
      tip: getBuddyTip(lint.errors, runtime, source ?? ''),
    });
  } catch {
    self.postMessage({ failed: true, errors: [], tip: null });
  }
};
