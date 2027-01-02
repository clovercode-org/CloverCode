/**
 * Preview for Python projects. Figures show here, text goes to the console.
 * @module components/CodeEditor/PythonOutput
 */
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import useRuntimeAutoRun from '../../lib/useRuntimeAutoRun';
import { createPythonRunner } from '../../lib/pythonRunner';
import { cleanTraceback, errorLine } from '../../lib/pythonDiagnostics';
import '../../styles/python-output.css';

const STATUS = {
  loading: 'Loading Python…',
  packages: 'Loading libraries…',
  running: 'Running…',
  ok: 'Finished. Printed text is in the console.',
  stopped: 'Stopped.',
  error: 'Stopped with an error. See the console.',
};

/**
 * @param {Object} props `files`, `autoRun`, and `onConsole(entries, reset)`. The ref exposes `run()`.
 * @function PythonOutput
 * @memberof module:components/CodeEditor/PythonOutput~
 */
const PythonOutput = forwardRef(function PythonOutput(
  { files, controls, onConsole, onDiagnostics, autoRun = true },
  ref,
) {
  const runner = useRef(null);
  const latest = useRef(0);
  const figures = useRef(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Ready.');
  const [images, setImages] = useState([]);
  const [pages, setPages] = useState([]);
  const [asking, setAsking] = useState(false);
  const [reply, setReply] = useState('');
  const [stdin, setStdin] = useState('');

  useEffect(() => () => runner.current?.dispose(), []);
  useRuntimeAutoRun({
    files,
    autoRun,
    run,
    stop: () => runner.current?.stop(),
  });

  async function run() {
    const id = ++latest.current;
    runner.current ??= createPythonRunner();
    setBusy(true);
    setImages([]);
    setPages([]);
    setAsking(false);
    onConsole([], true);
    onDiagnostics('');
    // The console takes whole lines, so hold back an unfinished one briefly.
    let partial = '';
    let timer = null;
    const log = (lines, level = 'log') =>
      onConsole(lines.map((text) => ({ level, text })));
    const flush = () => {
      clearTimeout(timer);
      if (partial) log([partial]);
      partial = '';
    };
    const result = await runner.current.run(files, {
      stdin,
      onStatus: (step) => setStatus(STATUS[step]),
      onImage: (url) => setImages((current) => [...current, url].slice(-20)),
      onInput: () => {
        flush();
        setAsking(true);
      },
      onFrame: (url) => {
        // Ready for keys, unless the person is typing somewhere else.
        if (/^(BODY|BUTTON)$/.test(document.activeElement?.tagName))
          figures.current?.focus({ preventScroll: true });
        setImages([url]);
      },
      onHtml: (html) => setPages((current) => [...current, html].slice(-5)),
      onOutput: (chunk) => {
        clearTimeout(timer);
        const lines = (partial + chunk).split('\n');
        partial = lines.pop();
        if (lines.length) log(lines);
        timer = setTimeout(flush, 200);
      },
    });
    if (id !== latest.current) return clearTimeout(timer);
    flush();
    if (result.error) {
      const text = cleanTraceback(result.error);
      const line = errorLine(text, 'main.py');
      onConsole([{ level: 'error', text, line }]);
      onDiagnostics(text);
    }
    setBusy(false);
    setAsking(false);
    setStatus(STATUS[result.status]);
  }

  // The first figure, centred on a square. Null if there is none.
  function captureThumbnail() {
    const figure = figures.current?.querySelector('img');
    if (!figure?.naturalWidth) return null;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 400;
    const context = canvas.getContext('2d');
    const scale = 400 / Math.max(figure.naturalWidth, figure.naturalHeight);
    const width = figure.naturalWidth * scale;
    const height = figure.naturalHeight * scale;
    const x = (400 - width) / 2;
    const y = (400 - height) / 2;
    context.fillStyle = '#fff';
    context.fillRect(x, y, width, height);
    context.drawImage(figure, x, y, width, height);
    return canvas.toDataURL('image/png');
  }

  function sendKey(event) {
    if (!busy || event.key === 'Tab' || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    runner.current.send({ event: { kind: event.type, key: event.key } });
  }

  // Positions are sent in the program's own pixels.
  function sendPointer(event) {
    const image = event.target;
    if (!busy || image.tagName !== 'IMG') return;
    const box = image.getBoundingClientRect();
    const scale = image.naturalWidth / box.width;
    runner.current.send({
      event: {
        kind: event.type,
        x: (event.clientX - box.left) * scale,
        y: (event.clientY - box.top) * scale,
      },
    });
  }

  useImperativeHandle(ref, () => ({ run, captureThumbnail }));

  return (
    <div className="python-output">
      {controls &&
        createPortal(
          <span className="runtime-heading-status" role="status" title={status}>
            {status}
          </span>,
          controls,
        )}
      <div
        className="python-figures"
        ref={figures}
        tabIndex={0}
        aria-label="Program graphics"
        onKeyDown={sendKey}
        onKeyUp={sendKey}
        onPointerDown={(event) => {
          figures.current.focus({ preventScroll: true });
          sendPointer(event);
        }}
        onPointerMove={sendPointer}
        onPointerUp={sendPointer}
      >
        {images.map((url, index) => (
          <img key={index} src={url} alt={`Figure ${index + 1}`} />
        ))}
        {pages.map((html, index) => (
          <iframe
            key={index}
            title={`Chart ${index + 1}`}
            sandbox="allow-scripts"
            srcDoc={html}
          />
        ))}
      </div>
      {asking && (
        <input
          autoFocus
          aria-label="Answer for input()"
          placeholder="Type your answer and press Enter"
          value={reply}
          onChange={(event) => setReply(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            runner.current.send({ reply });
            setReply('');
            setAsking(false);
          }}
        />
      )}
      <details>
        <summary>Program input</summary>
        <textarea
          aria-label="Lines for input(), entered before you run"
          placeholder="One line for each input() call, entered before you run"
          rows="3"
          value={stdin}
          spellCheck="false"
          onChange={(event) => setStdin(event.target.value)}
        />
      </details>
    </div>
  );
});

export default PythonOutput;
