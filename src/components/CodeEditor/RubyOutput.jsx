/**
 * Preview for Ruby projects.  Printed text goes to the console.
 * @module components/CodeEditor/RubyOutput.jsx
 */

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

import { CANVAS_SIZE, keyName } from '../../lib/cppGraphics';
import { createCppMedia } from '../../lib/cppMedia';

import { cleanError, errorLine } from '../../lib/rubyDiagnostics';
import { RUBY_ENTRY } from '../../lib/rubyProject';
import { createPortal } from 'react-dom';
import { createRubyRunner } from '../../lib/rubyRunner';

import '../../styles/python-output.css';
import '../../styles/cpp-output.css';

const STATUS = {
  loading: 'Loading Ruby…',
  running: 'Running…',
  ok: 'Finished.  Printed text is in the console.',
  stopped: 'Stopped',
  error: 'Stopped with an error.  See the console.',
};

const RESOLUTION = 2;
const RubyOutput = forwardRef(function RubyOutput(
  { files, controls, onConsole, onDiagnostics },
  ref,
) {
  const runner = useRef(null);
  const latest = useRef(0);
  const canvas = useRef(null);
  const drawn = useRef(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Press Run to start your program.');

  const media = useRef(null);

  useEffect(
    () => () => {
      runner.current?.dispose();
      media.current?.dispose();
    },
    [],
  );

  async function run() {
    const id = ++latest.current;

    runner.current ??= createRubyRunner();
    setBusy(true);
    onConsole([], true);

    onDiagnostics('');

    const context = canvas.current.getContext('2d');
    context.setTransform(RESOLUTION, 0, 0, RESOLUTION, 0, 0);
    context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    drawn.current = false;

    let partial = '';
    let timer = null;
    const log = (lines, level = 'log') =>
      onConsole(lines.map((text) => ({ level, text })));

    const flush = () => {
      clearTimeout(timer);
      timer = null;

      if (partial) log([partial]);
      partial = '';
    };

    media.current?.dispose();
    media.current = createCppMedia((text) =>
      onConsole([{ level: 'error', text }]),
    );

    const result = await runner.current.run(files, {
      onStatus: (step) => setStatus(STATUS[step]),
      onFrame: (commands) => {
        if (
          !drawn.current &&
          /^(BODY|BUTTON)$/.test(document.activeElement?.tagName)
        )
          canvas.current.focus({ preventScroll: true });

        drawn.current = true;
        media.current.render(context, commands);
      },
      onMedia: (command) => media.current?.command(command),
      onOutput: (chunk) => {
        const lines = (partial + chunk).split('\n');
        partial = lines.pop();

        if (lines.length) log(lines);

        if (partial) timer ??= setTimeout(flush, 200);
      },
    });

    if (id !== latest.current) return clearTimeout(timer);

    media.current?.stop();

    flush();

    if (result.error) {
      const text = cleanError(result.error);
      const line = errorLine(text, RUBY_ENTRY);
      onConsole([{ level: 'error', text, line }]);
      onDiagnostics(text);
    }

    setBusy(false);
    setStatus(STATUS[result.status]);
  }

  function sendMouse(event, down) {
    const box = event.currentTarget.getBoundingClientRect();
    const side = Math.min(box.width, box.height);
    const left = box.left + (box.width - side) / 2;
    const top = box.top + (box.height - side) / 2;

    runner.current?.send({
      type: 'mouse',
      mouse: {
        x: ((event.clientX - left) / side) * CANVAS_SIZE,
        y: ((event.clientY - top) / side) * CANVAS_SIZE,
        down,
      },
    });
  }

  function sendKey(event, down) {
    if (['Tab', 'Escape'].includes(event.code)) return;
    if (down && (event.ctrlKey || event.metaKey)) return;

    event.preventDefault();
    event.stopPropagation();
    runner.current?.send({ type: 'key', key: keyName(event.code), down });
  }

  function captureThumbnail() {
    return drawn.current ? canvas.current.toDataURL('image/png') : null;
  }

  useImperativeHandle(ref, () => ({ run, captureThumbnail }));

  return (
    <div className="python-output">
      {controls &&
        createPortal(
          <button
            type="button"
            className="shader-control-button"
            onClick={busy ? () => runner.current.stop() : run}
          >
            {busy ? 'Stop' : 'Run'}
          </button>,
          controls,
        )}

      <p role="status">{status}</p>

      <div className="cpp-screen">
        <canvas
          ref={canvas}
          width={CANVAS_SIZE * RESOLUTION}
          height={CANVAS_SIZE * RESOLUTION}
          aria-label="Program graphics"
          tabIndex={0}
          onPointerDown={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);

            sendMouse(event, true);
          }}
          onPointerMove={(event) => sendMouse(event, event.buttons > 0)}
          onPointerUp={(event) => sendMouse(event, false)}
          onPointerCancel={(event) => sendMouse(event, false)}
          onKeyDown={(event) => sendKey(event, true)}
          onKeyUp={(event) => sendKey(event, false)}
          onBlur={() => runner.current?.send({ type: 'key', key: null })}
        />
      </div>
    </div>
  );
});

export default RubyOutput;
