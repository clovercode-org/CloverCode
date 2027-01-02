import { Link } from 'react-router-dom';
import '../styles/documentation.css';

const references = [
  [
    'Ruby in Twenty Minutes',
    'https://www.ruby-lang.org/en/documentation/quickstart/',
  ],
  ['Ruby reference', 'https://docs.ruby-lang.org/en/3.4/'],
];

const drawing = [
  ['clear(color)', 'Fills the whole canvas.'],
  ['circle(x, y, radius, color)', 'x and y are the center.'],
  ['rect(x, y, width, height, color)', 'x and y are the top left corner.'],
  ['line(x1, y1, x2, y2, color, width)', 'Connects two points.'],
  ['text(string, x, y, color, size)', 'Writes text.'],
];

const input = [
  ['mouse_x, mouse_y', 'Where the mouse is on the canvas.'],
  ['mouse_down?', 'True while the button is held.'],
  ['key_down?(key)', 'True while a key is held, like "ArrowLeft" or "a".'],
];

function Code({ children }) {
  return (
    <pre className="docs-code-block" data-language="ruby">
      <code>{children}</code>
    </pre>
  );
}

function FunctionList({ items }) {
  return (
    <ul>
      {items.map(([name, description]) => (
        <li key={name}>
          <code>{name}</code>: {description}
        </li>
      ))}
    </ul>
  );
}

export default function RubyDocumentation() {
  return (
    <article className="processing-docs" aria-label="Ruby documentation">
      <header className="docs-header">
        <h2>Ruby</h2>
        <Link to="/new/ruby" className="button-secondary">
          New Ruby program
        </Link>
      </header>
      <p className="docs-lede">
        Run Ruby in your browser, and draw with the built-in clover library.
        This page is a work in progress.
      </p>
      <nav
        className="docs-official-links"
        aria-label="Official Ruby references"
      >
        {references.map(([label, href]) => (
          <a key={href} href={href} target="_blank" rel="noopener noreferrer">
            {label}
          </a>
        ))}
      </nav>

      <section className="docs-category">
        <h3>CloverCode features</h3>

        <details className="docs-custom-entry" open>
          <summary>Auto-run, Restart, and the console</summary>
          <p>
            Auto-run starts <code>main.rb</code> when it opens and after you
            stop typing. Turn it off in the preview header to edit without
            restarting; use Restart below the editor to run manually. The first
            run downloads Ruby, so it takes a little longer. Text from{' '}
            <code>puts</code> and any errors appear in the console. Restart
            replaces the active run; turning off Auto-run also ends its active
            run.
          </p>
          <p>
            Typing input with <code>gets</code> isn’t supported yet.
          </p>
        </details>

        <details className="docs-custom-entry" open>
          <summary>Drawing</summary>
          <p>
            Start with <code>require "clover"</code>. The canvas is 400 by 400,
            and (0, 0) is the top left corner. Colors look like{' '}
            <code>"#ffb347"</code>.
          </p>
          <FunctionList items={drawing} />
          <Code>
            {
              'require "clover"\n\nclear "#17172e"\ncircle 200, 200, 60, "#ffb347"\ntext "Hello!", 20, 40, "#ffffff", 24'
            }
          </Code>
        </details>

        <details className="docs-custom-entry" open>
          <summary>Animation</summary>
          <p>
            <code>animate</code> runs its block about 60 times a second. Keep
            variables that should be remembered outside the block.
          </p>
          <Code>
            {
              'require "clover"\n\nangle = 0\n\nanimate do\n  clear "#17172e"\n\n  x = 200 + Math.cos(angle) * 80\n  y = 200 + Math.sin(angle) * 80\n\n  line 200, 200, x, y, "#5ed3f3", 3\n  circle x, y, 6, "#ffb347"\n\n  angle += 0.02\nend'
            }
          </Code>
        </details>

        <details className="docs-custom-entry" open>
          <summary>Mouse and keyboard</summary>
          <p>
            Use these inside <code>animate</code>. Click the canvas first if it
            isn’t noticing your keys.
          </p>
          <FunctionList items={input} />
          <Code>
            {
              'require "clover"\n\nx = 200\n\nanimate do\n  x -= 4 if key_down?("ArrowLeft")\n  x += 4 if key_down?("ArrowRight")\n\n  clear "#17172e"\n  circle x, 200, 30, "#ffb347"\n  circle mouse_x, mouse_y, 8, "#5ed3f3"\nend'
            }
          </Code>
        </details>
      </section>
    </article>
  );
}
