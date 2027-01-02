import { Link } from 'react-router-dom';
import '../styles/documentation.css';

const references = [
  ['Python tutorial', 'https://docs.python.org/3/tutorial/'],
  ['Python standard library', 'https://docs.python.org/3/library/'],
  [
    'Pyodide packages',
    'https://pyodide.org/en/stable/usage/packages-in-pyodide.html',
  ],
  [
    'Matplotlib quick start',
    'https://matplotlib.org/stable/users/explain/quick_start.html',
  ],
  ['Plotly Python reference', 'https://plotly.com/python/'],
  ['pygame-ce reference', 'https://pyga.me/docs/'],
];

function Code({ children }) {
  return (
    <pre className="docs-code-block" data-language="python">
      <code>{children}</code>
    </pre>
  );
}

/** Official references plus notes specific to CloverCode's Python preview. */
export default function PythonDocumentation() {
  return (
    <article className="processing-docs" aria-label="Python documentation">
      <header className="docs-header">
        <h2>Python</h2>
        <Link to="/new/python" className="button-secondary">
          New Python program
        </Link>
      </header>
      <p className="docs-lede">
        Run Python in your browser with Pyodide. Use the official references for
        Python and library APIs; the notes below explain CloverCode’s editor,
        preview, and compatibility helpers.
      </p>
      <nav
        className="docs-official-links"
        aria-label="Official Python references"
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
            Auto-run starts your program when it opens and after you stop
            typing. Turn it off in the preview header to run changes manually
            with Restart below the editor. The first run downloads the
            interpreter, and imports may download additional packages. Printed
            text and tracebacks appear in the console; graphics appear in the
            preview. Errors in main.py can also be highlighted in the editor.
          </p>
          <p>
            Restart replaces an active run, including an endless loop. Turning
            off Auto-run also ends its active run. Don’t rely on in-memory files
            or variables surviving an interrupted run.
          </p>
        </details>

        <details className="docs-custom-entry" open>
          <summary>Keyboard input: input()</summary>
          <p>
            Expand Program input below the preview to supply one line per
            input() call before running. When those lines run out, browsers
            supporting JavaScript Promise Integration can show a live answer
            field: type a response and press Enter. Without that browser
            capability, provide all input before using Restart.
          </p>
          <Code>{'name = input("Name? ")\nprint("Hello,", name)'}</Code>
        </details>

        <details className="docs-custom-entry">
          <summary>Project files and imports</summary>
          <p>
            The entry file is <code>main.py</code>. Use the + button beside the
            file tabs to add <code>.py</code>, <code>.txt</code>,{' '}
            <code>.csv</code>, or <code>.json</code> files. Project files are
            copied into the runtime’s virtual filesystem, not your computer’s
            filesystem. Import neighboring Python modules by name and open data
            files using their project filenames.
          </p>
          <Code>
            {
              '# helpers.py\ndef greeting(name):\n    return f"Hello, {name}!"\n\n# main.py\nfrom helpers import greeting\nprint(greeting("Clover"))'
            }
          </Code>
          <p>
            The runner scans Python files for imports and asks Pyodide to load
            supported packages. It also installs seaborn and Plotly when their
            imports are detected. This is not a desktop Python installation:
            native extensions and system integrations must be compatible with
            Pyodide, and arbitrary packages are not guaranteed to work.
          </p>
        </details>

        <details className="docs-custom-entry" open>
          <summary>Matplotlib and seaborn figures</summary>
          <p>
            CloverCode redirects <code>plt.show()</code> to the preview as
            static PNG figures, then closes those figures. Remaining Matplotlib
            figures are also sent when the program finishes. This is not a
            desktop interactive Matplotlib window.
          </p>
          <Code>
            {
              'import numpy as np\nimport matplotlib.pyplot as plt\n\nx = np.linspace(-5, 5, 200)\nplt.plot(x, x ** 2)\nplt.title("A CloverCode figure")\nplt.show()'
            }
          </Code>
        </details>

        <details className="docs-custom-entry">
          <summary>Interactive Plotly charts</summary>
          <p>
            Plotly’s <code>show()</code> renders an HTML chart in a sandboxed
            preview frame. Hover and zoom inside the chart. The chart loads
            Plotly’s JavaScript from its CDN, so it needs a network connection.
          </p>
          <Code>
            {
              'import plotly.express as px\n\npx.bar(x=["a", "b", "c"], y=[3, 1, 2]).show()'
            }
          </Code>
        </details>

        <details className="docs-custom-entry">
          <summary>Turtle drawing compatibility</summary>
          <p>
            CloverCode supplies a small <code>turtle</code> replacement that
            renders the finished drawing as SVG. It supports common movement,
            pen, fill, and text commands, not the complete desktop Tk interface.
            Mouse and keyboard callbacks are not supported. A project file named{' '}
            <code>turtle.py</code> replaces this helper.
          </p>
          <Code>
            {
              'import turtle\n\nfor _ in range(4):\n    turtle.forward(80)\n    turtle.left(90)'
            }
          </Code>
        </details>

        <details className="docs-custom-entry">
          <summary>pygame graphics and input</summary>
          <p>
            The runner loads pygame-ce and adapts its display to the preview.{' '}
            <code>pygame.display.flip()</code> and{' '}
            <code>pygame.display.update()</code> send snapshots rather than
            opening a desktop window. Click the picture to focus keyboard input;
            key events and the primary pointer button are forwarded while the
            program runs.
          </p>
          <p>
            Use <code>pygame.time.Clock().tick(fps)</code> to pace your loop.
            Responsive input depends on browser support for JavaScript Promise
            Integration. Sound is not supported by this preview integration, and
            display-dependent image conversion such as <code>convert()</code>{' '}
            should be avoided.
          </p>
          <Code>
            {
              'import pygame\n\npygame.init()\nscreen = pygame.display.set_mode((300, 200))\nclock = pygame.time.Clock()\nfor x in range(300):\n    screen.fill("black")\n    pygame.draw.circle(screen, "green", (x, 100), 20)\n    pygame.display.flip()\n    clock.tick(30)'
            }
          </Code>
        </details>

        <details className="docs-custom-entry">
          <summary>Saving and thumbnails</summary>
          <p>
            Run the program before saving if you want a graphic thumbnail.
            CloverCode captures the first displayed image, centered on a square;
            HTML-only Plotly charts are not captured by that image helper. When
            no image is available, saving falls back to a code thumbnail. Files
            created only inside the running interpreter are not automatically
            added to your saved project.
          </p>
        </details>
      </section>
    </article>
  );
}
