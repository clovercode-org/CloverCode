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

      <section className="docs-category">
        <h3>Running a program</h3>
        <p>
          Press Run, below the editor, to compile and start your program. Press
          Stop to end it. Compile errors are listed under the input box and
          underlined in the editor. The thumbnail of a saved project is what is
          on the canvas when you save, so run it first. A program that has drawn
          nothing shows its code instead.
        </p>
      </section>

      <section className="docs-category">
        <h3>Input and output</h3>
        <p>
          Type everything your program will read into the input box before you
          press Run.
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
        <h3>Limits</h3>
        <ul>
          <li>Exceptions (try, catch and throw) are not available.</li>
          <li>Programs cannot open files or use the network.</li>
          <li>Threads are not supported.</li>
          <li>
            A run stops after 10 seconds or about 100,000 bytes of output.
          </li>
        </ul>
      </section>
    </article>
  );
}
