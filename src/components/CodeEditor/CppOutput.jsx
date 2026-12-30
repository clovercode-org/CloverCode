/**
 * Run and Stop, program input, and output for C++ projects.
 * @module components/CodeEditor/CppOutput
 */
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { createCppRunner } from '../../lib/cppRunner';
import { CANVAS_SIZE, drawFrame } from '../../lib/cppGraphics';
import '../../styles/cpp-output.css';

const ENDINGS = {
  stopped: 'Stopped.',
  timeout: 'Time limit reached. Is there an endless loop?',
  'compile-error': 'Compile failed.',
  failed: 'Could not run the program.',
};

// Canvas pixels per drawing unit, so the enlarged canvas stays sharp.
const RESOLUTION = 2;

/**
 * @param {Object} props `files` of the project, as `{ name, content }`, and
 * `dock`, the element under the workspace that holds the controls. The ref
 * exposes `captureThumbnail()`.
 * @function CppOutput
 * @memberof module:components/CodeEditor/CppOutput~
 */
const CppOutput = forwardRef(function CppOutput(
  { files, dock, onDiagnostics },
  ref,
) {
  const runner = useRef(null);
  const canvas = useRef(null);
  const drawn = useRef(false);
  const [stdin, setStdin] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Press Run to compile your program.');
  const [diagnostics, setDiagnostics] = useState('');
  const [output, setOutput] = useState('');

  useEffect(() => () => runner.current?.dispose(), []);

  useImperativeHandle(
    ref,
    () => ({
      // Null until the program draws, so saving falls back to the code.
      captureThumbnail() {
        if (!drawn.current) return null;
        const copy = document.createElement('canvas');
        copy.width = copy.height = CANVAS_SIZE;
        copy
          .getContext('2d')
          .drawImage(canvas.current, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
        return copy.toDataURL('image/png');
      },
    }),
    [],
  );

  function sendMouse(event, down) {
    const box = event.currentTarget.getBoundingClientRect();
    // The square drawing is centered in the element (object-fit: contain).
    const side = Math.min(box.width, box.height);
    const left = box.left + (box.width - side) / 2;
    const top = box.top + (box.height - side) / 2;
    runner.current?.mouse({
      x: ((event.clientX - left) / side) * CANVAS_SIZE,
      y: ((event.clientY - top) / side) * CANVAS_SIZE,
      down,
    });
  }

  function sendKey(event, down) {
    // Tab, Escape and browser shortcuts keep working.
    if (['Tab', 'Escape'].includes(event.code)) return;
    if (down && (event.ctrlKey || event.metaKey)) return;
    event.preventDefault(); // Stops arrows and Space scrolling the page.
    event.stopPropagation();
    runner.current?.key(event.code, down);
  }

  async function run() {
    runner.current ??= createCppRunner();
    setBusy(true);
    setDiagnostics('');
    onDiagnostics?.('');
    setOutput('');
    const context = canvas.current.getContext('2d');
    context.setTransform(RESOLUTION, 0, 0, RESOLUTION, 0, 0);
    context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    drawn.current = false;

    // Shown in batches, so a fast-printing loop doesn't freeze the page.
    let text = '';
    let timer = null;
    const flush = () => {
      timer = null;
      setOutput(text);
    };

    const result = await runner.current.run(files, {
      stdin,
      onStatus: (step) =>
        setStatus(step === 'running' ? 'Running…' : 'Compiling…'),
      onProgress: (progress) =>
        setStatus(
          progress < 1
            ? `Downloading compiler… ${Math.floor(progress * 100)}%`
            : 'Compiling…',
        ),
      onFrame: (commands) => {
        // Ready for keys, unless the person is typing somewhere else.
        const focused = document.activeElement;
        if (
          !drawn.current &&
          (!focused || /^(BODY|BUTTON)$/.test(focused.tagName))
        )
          canvas.current.focus({ preventScroll: true });
        drawn.current = true;
        drawFrame(context, commands);
      },
      onOutput: (_, chunk) => {
        text += chunk;
        timer ??= setTimeout(flush, 100);
      },
    });

    clearTimeout(timer);
    flush();
    setBusy(false);
    setDiagnostics(
      [result.diagnostics, result.error].filter(Boolean).join('\n'),
    );
    onDiagnostics?.(result.diagnostics);
    setStatus(
      ENDINGS[result.status] ?? `Finished with exit code ${result.exitCode}.`,
    );
  }

  const controls = (
    <div className="cpp-output">
      <div className="cpp-controls">
        <button
          type="button"
          onClick={busy ? () => runner.current.stop() : run}
        >
          {busy ? 'Stop' : 'Run'}
        </button>
        <span role="status">{status}</span>
      </div>
      <label>
        Input for std::cin (enter it before you run)
        <textarea
          rows="2"
          value={stdin}
          spellCheck="false"
          onChange={(event) => setStdin(event.target.value)}
        />
      </label>
      {diagnostics && (
        <pre className="cpp-diagnostics" aria-label="Compiler messages">
          {diagnostics}
        </pre>
      )}
      <pre aria-label="Program output">{output}</pre>
    </div>
  );

  return (
    <>
      <div className="cpp-screen">
        <canvas
          ref={canvas}
          width={CANVAS_SIZE * RESOLUTION}
          height={CANVAS_SIZE * RESOLUTION}
          aria-label="Program graphics"
          tabIndex={0}
          onKeyDown={(event) => sendKey(event, true)}
          onKeyUp={(event) => sendKey(event, false)}
          onBlur={() => runner.current?.key(null, false)}
          onPointerDown={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);
            sendMouse(event, true);
          }}
          onPointerMove={(event) => sendMouse(event, event.buttons > 0)}
          onPointerUp={(event) => sendMouse(event, false)}
          onPointerCancel={(event) => sendMouse(event, false)}
        />
      </div>
      {dock && createPortal(controls, dock)}
    </>
  );
});

export default CppOutput;
