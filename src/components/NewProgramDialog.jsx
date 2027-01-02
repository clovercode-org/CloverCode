import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import '../styles/new-program-dialog.css';

const types = [
  {
    id: 'pjs',
    title: 'ProcessingJS',
    description: 'Drawing and animation, like Khan Academy',
    color: 'green',
    symbol: 'brush',
  },
  {
    id: 'html',
    title: 'HTML',
    description: 'Webpages with HTML, CSS, and JavaScript',
    color: 'orange',
    symbol: 'web',
  },
  {
    id: 'js',
    title: 'p5.js',
    description: 'Creative coding with JavaScript',
    color: 'pink',
    symbol: 'spark',
  },
  {
    id: 'ctx2d',
    title: 'Canvas 2D',
    description: 'Draw with the standard Canvas API',
    color: 'blue',
    symbol: 'canvas',
  },
  {
    id: 'shader',
    title: 'GLSL / Shaders',
    description: 'Pixel effects and multipass graphics',
    color: 'purple',
    symbol: 'shader',
  },
  {
    id: 'wat',
    title: 'WebAssembly / WAT',
    description: 'Compile modules and run them with JavaScript',
    color: 'violet',
    symbol: 'chip',
  },
  {
    id: 'cpp',
    title: 'C++',
    description: 'Compiled console programs and graphics',
    color: 'cyan',
    symbol: 'cpp',
  },
  {
    id: 'python',
    title: 'Python',
    description: 'Python, NumPy, and Matplotlib in your browser',
    color: 'yellow',
    symbol: 'python',
  },
  {
    id: 'ruby',
    title: 'Ruby',
    description: 'Drawings, animations, and games in Ruby',
    color: 'red',
    symbol: 'gem',
  },
];

function ProgramIcon({ symbol }) {
  const art = {
    web: (
      <>
        <rect x="3" y="4" width="26" height="24" rx="4" />
        <path d="M3 11h26 M12 16l-4 4 4 4 M20 16l4 4-4 4" />
        <circle cx="8" cy="7.5" r=".8" fill="currentColor" stroke="none" />
        <circle cx="12" cy="7.5" r=".8" fill="currentColor" stroke="none" />
      </>
    ),
    spark: (
      <>
        <path d="M16 4v24 M5.6 10l20.8 12 M5.6 22l20.8-12" />
      </>
    ),
    brush: (
      <>
        <path d="M12 20 25 5a2.1 2.1 0 0 1 3 3L14 22Z M12 20c-7-2-6 7-9 8 6 1 11-1 11-6" />
      </>
    ),
    canvas: (
      <>
        <rect x="4" y="4" width="24" height="24" rx="4" />
        <circle cx="11" cy="11" r="3" />
        <path d="m7 24 6-7 5 5 5-7 2 3" />
      </>
    ),
    shader: (
      <>
        <path d="m16 3 12 7v12l-12 7-12-7V10L16 3Z M4 10l12 7 12-7 M16 17v12" />
      </>
    ),
    chip: (
      <>
        <rect x="8" y="8" width="16" height="16" rx="3" />
        <path d="M12 3v5 M20 3v5 M12 24v5 M20 24v5 M3 12h5 M3 20h5 M24 12h5 M24 20h5 m-16-6 3 6 3-6" />
      </>
    ),
    cpp: (
      <>
        <path d="M14 10c-1.2-1.3-2.5-2-4-2-4 0-6 3-6 8s2 8 6 8c1.5 0 2.8-.7 4-2 M20 13v6 M17 16h6 M28 13v6 M25 16h6" />
      </>
    ),
    python: (
      <path d="M6 2.5H7M4.5 4V1.5C4.5 0.947715 4.94772 0.5 5.5 0.5H9.5C10.0523 0.5 10.5 0.947715 10.5 1.5V6.5C10.5 7.05228 10.0523 7.5 9.5 7.5H5.5C4.94772 7.5 4.5 7.94772 4.5 8.5V13.5C4.5 14.0523 4.94772 14.5 5.5 14.5H9.5C10.0523 14.5 10.5 14.0523 10.5 13.5V11M8 4.5H1.5C0.947715 4.5 0.5 4.94772 0.5 5.5V10.5C0.5 11.0523 0.947715 11.5 1.5 11.5H4.5M7 10.5H13.5C14.0523 10.5 14.5 10.0523 14.5 9.5V4.5C14.5 3.94772 14.0523 3.5 13.5 3.5H10.5M8 12.5H9" />
    ),
    gem: (
      <>
        <path d="M8 5h16l6 9-14 15L2 14l6-9Z M2 14h28 M8 5l3 9 5 15 5-15 3-9 M11 14l5-9 5 9" />
      </>
    ),
  };
  return (
    <svg
      viewBox={symbol === 'python' ? '0 0 15 15' : '0 0 32 32'}
      fill="none"
      stroke="currentColor"
      strokeWidth={symbol === 'python' ? 1 : 1.7}
      strokeLinecap={symbol === 'python' ? 'butt' : 'round'}
      strokeLinejoin={symbol === 'python' ? 'miter' : 'round'}
      aria-hidden="true"
    >
      {art[symbol]}
    </svg>
  );
}

/** Native modal keeps focus inside the picker and scrolls independently of the page. */
export default function NewProgramDialog({ onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="program-picker"
      aria-labelledby="program-picker-title"
      aria-describedby="program-picker-description"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          onClose();
      }}
    >
      <header className="program-picker-heading">
        <div>
          <h2 id="program-picker-title">Create a new program</h2>
          <p id="program-picker-description">
            Choose a language to get started.
          </p>
        </div>
        <button
          type="button"
          className="program-picker-close"
          aria-label="Close program picker"
          onClick={onClose}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </header>
      <ul className="program-picker-options">
        {types.map((type) => (
          <li key={type.id}>
            <Link
              to={`/new/${type.id}`}
              className={`program-picker-option program-picker-${type.color}`}
              onClick={onClose}
            >
              <span className="program-picker-icon">
                <ProgramIcon symbol={type.symbol} />
              </span>
              <span className="program-picker-copy">
                <strong>{type.title}</strong>
                <span>{type.description}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
