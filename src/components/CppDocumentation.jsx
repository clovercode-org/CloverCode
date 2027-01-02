import { Link } from 'react-router-dom';
import '../styles/documentation.css';

const code = (snippet) => (
  <pre className="docs-code-block" data-language="cpp">
    <code>{snippet}</code>
  </pre>
);

/** C++ reference for CloverCode projects. */
export default function CppDocumentation() {
  return (
    <article className="processing-docs" aria-label="C++ documentation">
      <header className="docs-header">
        <div>
          <h2>C++</h2>
        </div>
        <Link to="/new/cpp" className="button-secondary">
          New C++ program
        </Link>
      </header>

      <p className="docs-lede">
        Write console programs in C++20. Clang compiles them in your browser, so
        the first run downloads the compiler and takes longer.
      </p>

      <nav className="docs-official-links" aria-label="Official C++ references">
        <a href="https://isocpp.org/" target="_blank" rel="noopener noreferrer">
          Standard C++ Foundation
        </a>
        <a
          href="https://clang.llvm.org/docs/UsersManual.html"
          target="_blank"
          rel="noopener noreferrer"
        >
          Clang user’s manual
        </a>
        <a
          href="https://libcxx.llvm.org/Status/Cxx20.html"
          target="_blank"
          rel="noopener noreferrer"
        >
          LLVM libc++ C++20 support
        </a>
      </nav>
      <p>
        Use the official references for standard C++. The following notes
        describe CloverCode’s browser environment and custom helpers.
      </p>

      <section className="docs-category">
        <h3>Running a program</h3>
        <p>
          Auto-run compiles and starts your program when it opens and after you
          stop typing. Turn it off in the preview header to edit without
          running. Use Restart below the editor to compile manually or restart a
          running program. Compiler download progress and compilation status
          stay in the preview header. Compile errors and program output appear
          in the preview; errors are also underlined in the editor. The
          thumbnail of a saved project is what is on the canvas when you save,
          so run it first. A program that has drawn nothing shows its code
          instead.
        </p>
      </section>

      <section className="docs-category">
        <h3>Input and output</h3>
        <p>
          Expand Program input in the preview and type everything your program
          will read before you use Restart. Changing the input does not
          automatically restart your program.
        </p>
        {code(`#include <iostream>
#include <string>

int main() {
    std::string name;
    while (std::getline(std::cin, name)) {
        std::cout << "Hello, " << name << "\\n";
    }
}`)}
      </section>

      <section className="docs-category">
        <h3>Several files</h3>
        <p>
          Press the + button beside the file tabs to add a file. Every .cpp, .cc
          and .cxx file is compiled and linked together. Put shared declarations
          in a header and include it.
        </p>
        {code(`// math.h
int square(int n);

// math.cpp
#include "math.h"
int square(int n) { return n * n; }

// main.cpp
#include <iostream>
#include "math.h"
int main() { std::cout << square(7) << "\\n"; }`)}
      </section>

      <section className="docs-category">
        <h3>Graphics</h3>
        <p>
          Include &lt;clovercode/canvas&gt; to draw on a 400 by 400 canvas with
          clear, rect, circle, triangle, line and text. Colors such as
          clover::color::red are built in. For something interactive, end main
          with clover::animate(frame), which calls your function about 60 times
          a second until you press Stop. Read the mouse or a finger with
          mouse_x, mouse_y and mouse_down. You can also draw in your own loop
          and call present, for about a minute. Read the keyboard with key_down
          (held) and key_pressed (once per press), using names such as "a",
          "ArrowLeft" and "Space". Click the canvas if keys do nothing.
        </p>
        {code(`#include <clovercode/canvas>

int main() {
    for (int x = 0; x <= 400; x += 4) {
        clover::clear(0x10231a);
        clover::circle(x, 200, 30, 0x4ade80);
        clover::text(20, 30, "Hello, Clover!");
        clover::present(16);
    }
}`)}
      </section>

      <section className="docs-category">
        <h3>Bundled images, sounds, and music</h3>
        <p>
          Include <code>&lt;clovercode/canvas&gt;</code>. Use bundled asset
          names, not file paths or remote URLs. Images load asynchronously and
          redraw when ready.
        </p>
        <ul>
          <li>
            <code>clover::image(name, x, y, width, height)</code> draws a
            bundled avatar image.
          </li>
          <li>
            <code>clover::playSound(name, volume = 1)</code> plays an effect
            from the beginning. Volume is between 0 and 1.
          </li>
          <li>
            <code>clover::playMusic(name, volume = 0.4, loop = true)</code>{' '}
            starts or resumes a background track.
          </li>
          <li>
            <code>clover::pauseMusic()</code> pauses;{' '}
            <code>clover::stopMusic()</code> also rewinds.
          </li>
        </ul>
        {code(`#include <clovercode/canvas>

void frame() {
    clover::clear(0x10231a);
    clover::image("avatars/cloverGreen", 150, 100, 100, 100);
    if (clover::key_pressed("Space")) {
        clover::playSound("retro/coin", 0.5);
        clover::playMusic("arcade/stage-1", 0.3, true);
    }
    if (clover::key_pressed("p")) clover::pauseMusic();
    if (clover::key_pressed("s")) clover::stopMusic();
}

int main() { clover::animate(frame); }`)}
        <p>
          Click the canvas and press Space to trigger audio. If your browser
          blocks playback, click and trigger it again. Playback stops when the
          program finishes, is stopped, is rerun, or the editor closes. Use{' '}
          <code>animate()</code> to keep a music program running.
        </p>
        <p>
          These are CloverCode helpers, not standard C++, SDL, or OpenGL APIs.
          Only bundled assets are allowed. Each run caches up to 64 images and
          32 effects; rapid sound triggers are rate-limited.
        </p>
        <Link to="/docs/processingjs/image">Bundled avatar image library</Link>
        {' · '}
        <Link to="/docs/processingjs/playSound">Sound library and preview</Link>
        {' · '}
        <Link to="/docs/processingjs/playMusic">Music library and credits</Link>
      </section>

      <section className="docs-category">
        <h3>Limits</h3>
        <ul>
          <li>Exceptions (try, catch and throw) are not available.</li>
          <li>Programs cannot open files or use the network.</li>
          <li>Threads are not supported.</li>
          <li>
            Console runs stop after 10 seconds or about 100,000 bytes of output.
            Drawing extends the time limit to a minute; animate() runs until
            Stop unless a frame stalls for five seconds.
          </li>
        </ul>
      </section>
    </article>
  );
}
