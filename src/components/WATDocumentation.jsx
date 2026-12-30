import { Link } from 'react-router-dom';
import '../styles/documentation.css';

const code = (snippet, language = 'wat') => (
  <pre className="docs-code-block" data-language={language}>
    <code>{snippet}</code>
  </pre>
);

// WAT reference for CloverCode WebAssembly and wat projects in general

export default function WATDocumentation() {
  return (
    <article
      className="processing-docs wat-documentation"
      aria-label="WebAssembly / WAT documentation"
    >
      <header className="docs-header">
        <div>
          <h2>WebAssembly Text (WAT)</h2>
        </div>
        <Link to="/new/wat" className="button-secondary">
          New WebAssembly program
        </Link>
      </header>

      <p className="docs-lede">
        WAT is the human-readable text form of WebAssembly. A WAT module
        describes functions, memory, tables, imports, exports, and constants;
        the browser compiles it into fast binary WebAssembly code.
      </p>

      <nav className="wat-docs-toc" aria-label="On this page">
        <strong>Contents:</strong>
        <a href="#wat-project">Project layout</a>
        <a href="#wat-module">Modules</a>
        <a href="#wat-types">Types and values</a>
        <a href="#wat-stack">The value stack</a>
        <a href="#wat-functions">Functions</a>
        <a href="#wat-control-flow">Control flow</a>
        <a href="#wat-memory">Memory</a>
        <a href="#wat-javascript">Using JavaScript</a>
        <a href="#wat-modules">Multiple WAT files</a>
        <a href="#wat-reference">Quick reference</a>
      </nav>

      <section id="wat-project" className="docs-category wat-doc-section">
        <h3>Project layout</h3>
        <p>
          A CloverCode WebAssembly project contains one JavaScript entry file
          named
          <code> index.js </code> and one or more <code>.wat</code> module
          files. The JavaScript entry instantiates the modules and is able to
          communicate with and run them.
        </p>
        {code(
          `// index.js
const wasm = await instantiateWasm();
console.log(wasm.main.add(19, 23)); // 42

ctx.fillStyle = "#ffffff";
ctx.fillText("WAT is running", width / 2, 50);`,
          'javascript',
        )}
        {code(`;; main.wat
(module
  (func (export "add")
    (param $left i32) (param $right i32)
    (result i32)
    local.get $left
    local.get $right
    i32.add)
)`)}
        <p className="docs-note">
          Module names do not need to match an export name. In JavaScript,
          <code> wasm.main </code> comes from <code>main.wat</code>, while
          <code> wasm.main.add(...) </code> calls its exported <code>add</code>{' '}
          function.
        </p>
      </section>

      <section id="wat-module" className="docs-category wat-doc-section">
        <h3>Modules</h3>
        <p>
          Every WAT program starts with a <code>module</code>. Imports bring
          values from the host javascript or another <code>.wat</code> file into
          the module. Exports make WASM functions, memory, globals, or tables
          available to JavaScript for the purpose of running machine code at
          near-native speeds. This happens because it is able to circumvent the
          engine running javascript itself, effectively allowing you to program
          in any language that can compile to WAT or WAT itself. This is usually
          done in very high performance applications or web ports of desktop
          softwares.
        </p>
        {code(`(module
  (func $double (param $value i32) (result i32)
    local.get $value
    i32.const 2
    i32.mul)
  (export "double" (func $double))
)`)}
        <p className="docs-note">
          This module defines a function $double and exports it to javascript as
          double. This could be called with <code>wasm.main.double(x);</code>
        </p>
        <p>
          Inline names such as <code>$double</code> and <code>$value</code> are
          optional local labels. WAT internally assigns local variables indices
          starting at zero and counting up by order of appearance. You can
          literally just leave off variable names and type in indicies to refer
          to the implied variable definitions, but naming is very highly
          suggested for code legibility. Use <code>export</code> to give
          JavaScript a public name with which to refer to these WAT variables.
        </p>
      </section>

      <section id="wat-types" className="docs-category wat-doc-section">
        <h3>Types and values</h3>
        <div className="wat-doc-table-wrap">
          <table className="wat-doc-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Meaning</th>
                <th>Examples</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <code>i32</code>
                </td>
                <td>32-bit integer</td>
                <td>
                  <code>i32.const 42</code>
                </td>
              </tr>
              <tr>
                <td>
                  <code>i64</code>
                </td>
                <td>64-bit integer</td>
                <td>
                  <code>i64.const 1000000</code>
                </td>
              </tr>
              <tr>
                <td>
                  <code>f32</code>
                </td>
                <td>32-bit floating point</td>
                <td>
                  <code>f32.const 3.5</code>
                </td>
              </tr>
              <tr>
                <td>
                  <code>f64</code>
                </td>
                <td>64-bit floating point</td>
                <td>
                  <code>f64.const 1.25</code>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          A value in WebAssembly always has a type. Instructions use values of a
          matching type: an <code>i32</code> instruction does not operate on an
          <code> f64</code> value without an explicit conversion instruction.
        </p>
        {code(`i32.const 42
f32.const 3.5
f64.const 1.25`)}
        <p>
          Constants push a value onto the operand stack, which is kind of the
          basis of any programming in WAT modules.
        </p>
      </section>

      <section id="wat-stack" className="docs-category wat-doc-section">
        <h3>The Value Stack</h3>
        <p>
          WebAssembly instructions communicate by passing values through a
          last-in, first-out operand stack. Think of the stack as a temporary
          tray of values: instructions can place values on top, and later
          instructions can remove values from that same top position.
        </p>

        <h4>1. Push constants</h4>
        <p>
          <code>i32.const</code> creates an integer value and pushes it onto the
          stack.
        </p>
        {code(`i32.const 19
i32.const 23`)}
        <div
          className="wat-stack-steps"
          aria-label="Stack steps for pushing constants"
        >
          <div>
            <span>
              After <code>i32.const 19</code>
            </span>
            <code>[19]</code>
          </div>
          <div>
            <span>
              After <code>i32.const 23</code>
            </span>
            <code>[19, 23]</code>
          </div>
        </div>

        <h4>2. Consume values and push a result</h4>
        <p>
          <code>i32.add</code> takes the top two values, removes them, and
          pushes their result. The 23 is removed first because it is on top.
        </p>
        {code(`i32.const 19
i32.const 23
i32.add`)}
        <div
          className="wat-stack-steps"
          aria-label="Stack steps for adding values"
        >
          <div>
            <span>
              Before <code>i32.add</code>
            </span>
            <code>[19, 23]</code>
          </div>
          <div>
            <span>
              After <code>i32.add</code>
            </span>
            <code>[42]</code>
          </div>
        </div>
        <p className="docs-note">
          The result remains on the stack. In a function, that final value
          becomes the result declared by <code>(result i32)</code>.
        </p>

        <h4>
          3. Read parameters with <code>local.get</code>
        </h4>
        <p>
          A function parameter is stored separately from the operand stack.
          <code> local.get</code> reads a parameter and pushes a copy of its
          value onto the stack.
        </p>
        {code(`(func (export "sum") (param $a i32) (param $b i32) (result i32)
  local.get $a
  local.get $b
  i32.add)`)}
        <p>
          For a call to <code>sum(19, 23)</code>, the stack changes as follows:
        </p>
        <div
          className="wat-stack-steps"
          aria-label="Stack steps for adding function parameters"
        >
          <div>
            <span>
              After <code>local.get $a</code>
            </span>
            <code>[19]</code>
          </div>
          <div>
            <span>
              After <code>local.get $b</code>
            </span>
            <code>[19, 23]</code>
          </div>
          <div>
            <span>
              After <code>i32.add</code>
            </span>
            <code>[42]</code>
          </div>
        </div>

        <h4>4. Store and restore a value</h4>
        <p>
          Locals are useful temporary variables. <code>local.set</code> removes
          the top value and stores it in a named local. <code>local.get</code>{' '}
          later pushes another copy onto the stack.
        </p>
        {code(`(local $answer i32)
i32.const 6
i32.const 7
i32.mul
local.set $answer
local.get $answer`)}
        <div
          className="wat-stack-steps"
          aria-label="Stack steps for storing a local"
        >
          <div>
            <span>
              Before <code>i32.mul</code>
            </span>
            <code>[6, 7]</code>
          </div>
          <div>
            <span>
              After <code>i32.mul</code>
            </span>
            <code>[42]</code>
          </div>
          <div>
            <span>
              After <code>local.set $answer</code>
            </span>
            <code>[]</code>
          </div>
          <div>
            <span>
              After <code>local.get $answer</code>
            </span>
            <code>[42]</code>
          </div>
        </div>

        <h4>What pop and push mean</h4>
        <p>
          Other sources of documentation may say that an instruction{' '}
          <strong>pops</strong> values or
          <strong> pushes</strong> a value. Popping means removing from the top;
          pushing means adding to the top. For most arithmetic instructions, pop
          the operands, calculate, and push the result. Parameters and results
          do not need to be written on the stack as if they were ordinary
          variables.
        </p>
        {code(`(func (export "multiply") (param $left i32) (param $right i32) (result i32)
  local.get $left
  local.get $right
  i32.mul)`)}
      </section>

      <section id="wat-functions" className="docs-category wat-doc-section">
        <h3>Functions</h3>
        <p>
          Parameters and results are declared after <code>func</code>. Local
          variables are declared with <code>local</code> and read or written
          with
          <code> local.get</code> and <code>local.set</code>.
        </p>
        {code(`(func (export "square") (param $x i32) (result i32)
  (local $answer i32)
  local.get $x
  local.get $x
  i32.mul
  local.set $answer
  local.get $answer)`)}
        <p>
          Functions can call other functions with <code>call</code>. The called
          function must have already been declared or use a valid function
          index.
        </p>
        {code(`(module
  (func $increment (param i32) (result i32)
    local.get 0
    i32.const 1
    i32.add)

  (func (export "addOne") (param i32) (result i32)
    local.get 0
    call $increment)
)`)}
      </section>

      <section id="wat-control-flow" className="docs-category wat-doc-section">
        <h3>Control flow</h3>
        <p>
          Use <code>if</code>, <code>else</code>, <code>block</code>, and
          <code> loop</code> to control execution. A condition must be on the
          stack before <code>if</code>.
        </p>
        {code(`(func (export "clampPositive") (param $value i32) (result i32)
  local.get $value
  i32.const 0
  i32.gt_s
  if (result i32)
    local.get $value
  else
    i32.const 0
  end)`)}
        {code(`(func (export "countDown") (param $value i32)
  (block $done
    (loop $again
      local.get $value
      i32.eqz
      br_if $done
      local.get $value
      i32.const 1
      i32.sub
      local.set $value
      br $again)))`)}
        <p className="docs-note">
          <code>br_if</code> branches when the condition is nonzero.
          <code> br</code> is an unconditional branch.
        </p>
      </section>

      <section id="wat-memory" className="docs-category wat-doc-section">
        <h3>Memory</h3>
        <p>
          Linear memory is a contiguous array of bytes. Memory is measured in 64
          KiB pages. Load and store instructions include a type and a byte
          offset.
        </p>
        {code(`(module
  (memory (export "memory") 1)
  (func (export "storeAtZero") (param $value i32)
    i32.const 0
    local.get $value
    i32.store)
  (func (export "loadFromZero") (result i32)
    i32.const 0
    i32.load)
)`)}
        <p>
          CloverCode provides a shared <code>memory</code> object to WAT
          projects. JavaScript can inspect the module's exported memory, for
          example
          <code> wasm.main.memory.buffer</code>, or use{' '}
          <code>new DataView(...)</code>.
        </p>
      </section>

      <section id="wat-javascript" className="docs-category wat-doc-section">
        <h3>Using WAT from JavaScript</h3>
        <p>
          Call <code>await instantiateWasm()</code> to compile and instantiate
          every
          <code>.wat</code> file. The result is keyed by module file name:
        </p>
        {code(
          `const wasm = await instantiateWasm();

const main = wasm.main;       // main.wat
const result = main.add(3, 4);
console.log(result);          // 7

println("Exported value:", result);`,
          'javascript',
        )}
        <p>
          For modules with nested paths, the filename stem and final path
          segment are both available as aliases. For example,{' '}
          <code>math/add.wat</code> can be reached as{' '}
          <code>wasm["math/add"]</code> or <code>wasm.add</code>.
        </p>
        <p>WAT modules can import the CloverCode environment namespace:</p>
        {code(`(module
  (import "env" "log_i32" (func $log_i32 (param i32)))
  (func (export "run")
    i32.const 42
    call $log_i32)
)`)}
        <p>
          Built-in environment imports are <code>log_i32</code>,{' '}
          <code>log_f32</code>, and <code>log_f64</code>. The JavaScript entry
          also provides <code>canvas</code>,<code> ctx</code>,{' '}
          <code>width</code>, <code>height</code>, <code>memory</code>, and{' '}
          <code>println</code>.
        </p>
      </section>

      <section id="wat-modules" className="docs-category wat-doc-section">
        <h3>Multiple WAT files</h3>
        <p>
          Import another WAT module with its module name. A file named
          <code> math.wat</code> is imported as <code>"math"</code>. CloverCode
          instantiates dependencies before modules that depend on them.
        </p>
        {code(`;; math.wat
(module
  (func (export "multiply") (param i32 i32) (result i32)
    local.get 0
    local.get 1
    i32.mul)
)`)}
        {code(`;; app.wat
(module
  (import "math" "multiply" (func $multiply (param i32 i32) (result i32)))
  (func (export "square") (param i32) (result i32)
    local.get 0
    local.get 0
    call $multiply)
)`)}
        <p className="docs-note">
          Circular dependencies are not supported. Custom imports can be
          supplied to
          <code> instantiateWasm({'{ moduleName: exports }'})</code>; unresolved
          imports produce a compilation or instantiation error.
        </p>
      </section>

      <section id="wat-reference" className="docs-category wat-doc-section">
        <h3>Quick reference</h3>
        <div className="wat-doc-table-wrap">
          <table className="wat-doc-table">
            <thead>
              <tr>
                <th>Instruction</th>
                <th>Purpose</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <code>i32.const</code>, <code>i64.const</code>
                </td>
                <td>Push an integer constant.</td>
              </tr>
              <tr>
                <td>
                  <code>f32.const</code>, <code>f64.const</code>
                </td>
                <td>Push a floating-point constant.</td>
              </tr>
              <tr>
                <td>
                  <code>local.get</code>, <code>local.set</code>
                </td>
                <td>Read or update a local variable.</td>
              </tr>
              <tr>
                <td>
                  <code>global.get</code>, <code>global.set</code>
                </td>
                <td>Read or update a global variable.</td>
              </tr>
              <tr>
                <td>
                  <code>i32.add</code>, <code>i32.sub</code>,{' '}
                  <code>i32.mul</code>
                </td>
                <td>Integer arithmetic.</td>
              </tr>
              <tr>
                <td>
                  <code>i32.div_s</code>, <code>i32.rem_s</code>
                </td>
                <td>Signed division and remainder.</td>
              </tr>
              <tr>
                <td>
                  <code>i32.load</code>, <code>i32.store</code>
                </td>
                <td>Read or write a 32-bit memory value.</td>
              </tr>
              <tr>
                <td>
                  <code>call</code>
                </td>
                <td>Call a function.</td>
              </tr>
              <tr>
                <td>
                  <code>if ... else ... end</code>
                </td>
                <td>Run one of two conditional branches.</td>
              </tr>
              <tr>
                <td>
                  <code>loop ... end</code>, <code>br</code>
                </td>
                <td>Build and branch out of loops.</td>
              </tr>
              <tr>
                <td>
                  <code>br_if</code>
                </td>
                <td>Branch when a stack value is nonzero.</td>
              </tr>
              <tr>
                <td>
                  <code>return</code>
                </td>
                <td>Return immediately from a function.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <footer className="docs-footer">
        <h3>Keep learning</h3>
        <p>
          Read the{' '}
          <a
            href="https://webassembly.github.io/spec/core/text/index.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            WebAssembly text format specification
          </a>{' '}
          for the complete language, or use{' '}
          <a
            href="https://developer.mozilla.org/en-US/docs/WebAssembly"
            target="_blank"
            rel="noopener noreferrer"
          >
            MDN WebAssembly documentation
          </a>{' '}
          for JavaScript integration details.
        </p>
        <p>
          Clover documentation ·{' '}
          <a
            href={`${import.meta.env.BASE_URL}documentation-credits.txt`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Credits and license
          </a>
        </p>
      </footer>
    </article>
  );
}
