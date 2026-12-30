/**
 * Runs one program. A new one is made for every run, so it can be killed.
 * @module workers/cppRun
 */
import { createKeyboard, setKey } from '../lib/cppGraphics';
import { runWasi } from '../lib/runWasi';

const mouse = { x: 0, y: 0, down: false };
const keyboard = createKeyboard();

self.onmessage = async ({ data }) => {
  if (data.type === 'mouse') {
    Object.assign(mouse, data.mouse);
    return;
  }
  if (data.type === 'key') {
    setKey(keyboard, data.code, data.down);
    return;
  }
  const result = await runWasi(data.wasm, {
    stdin: data.stdin,
    mouse,
    keyboard,
    onOutput: (stream, text) =>
      self.postMessage({ type: 'output', stream, text }),
    onFrame: (commands) => self.postMessage({ type: 'frame', commands }),
    onTick: () => self.postMessage({ type: 'tick' }),
  });
  self.postMessage({ type: 'done', result });
};
