// Make a default file that makes usage clear, but leaves most of the work to the docs that need to be written.  Bearkirb edit this for a feeling of accomplishment later.
import { normalizeFileName, sortFilesForTabs } from './projectFiles.js';

export const DEFAULT_WAT_FILES = [
  {
    name: 'index.js',
    content: `// Instantiate the compiled modules and call their exports.
const wasm = await instantiateWasm();
console.log("19 + 23 = "+(wasm.main.add(19, 23)));

ctx.fillStyle = '#ffffff';
ctx.font = '16px Arial';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';


  ctx.fillText("See console for WASM output, optionally use this", width/2,25);
ctx.fillText("canvas for custom debugging and visuals.", width/2,50);
`,
  },
  {
    name: 'main.wat',
    content: `(module
  (func (export "add") (param $left i32) (param $right i32) (result i32)
    local.get $left
    local.get $right
    i32.add)
)
`,
  },
];

//Why bother with vscode jsdoc I will always hate it. Normalizes saved WAT files and guarantees one locked JavaScript entry file.
export function parseWatProjectFiles(code) {
  const savedFiles =
    code?.format === 'multifile' && Array.isArray(code.files) ? code.files : [];
  const seen = new Set();
  const files = [];
  let javascriptFile;

  for (const file of savedFiles) {
    if (
      !file ||
      typeof file.name !== 'string' ||
      typeof file.content !== 'string'
    )
      continue;
    const normalized = normalizeFileName(file.name);
    if (!normalized.ok) continue;
    const extension = normalized.name.split('.').pop().toLowerCase();
    if (extension === 'js' && !javascriptFile) {
      javascriptFile = { name: 'index.js', content: file.content };
      continue;
    }
    if (extension !== 'wat') continue;
    const key = normalized.name.toLowerCase();
    if (key === 'index.js' || seen.has(key)) continue;
    seen.add(key);
    files.push({ name: normalized.name, content: file.content });
  }

  const entry = javascriptFile ?? DEFAULT_WAT_FILES[0];
  if (!files.length) files.push({ ...DEFAULT_WAT_FILES[1] });
  return {
    entry: entry.name,
    files: sortFilesForTabs([entry, ...files], entry.name),
  };
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

//Creates the sandbox page that links compiled modules and runs the JavaScript entry. I did actually learn my lesson with the whole shader debacle, and I need the world to know!! but wouldn't I feel silly if I broke it in another way.
export function buildWatPreviewHtml({
  modules,
  source = '',
  error = '',
  compiling = false,
  width = 400,
  height = 400,
} = {}) {
  const ready = Array.isArray(modules) && !error && !compiling;
  const payload = safeJson({
    modules: modules ?? [],
    source,
    error,
    compiling,
    ready,
  });
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    * { box-sizing: border-box; }
    html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; }
    body, main { width: 100%; height: 100%; }
    body { background: #10141c; }
    #wasm-canvas { display: block; width: 100%; height: 100%; background: #10141c; }
  </style>
</head>
<body>
  <main>
    <canvas id="wasm-canvas" width="${width}" height="${height}" aria-label="WebAssembly canvas preview"></canvas>
  </main>
  <script>
    window.__watProject = ${payload};
    (async () => {
      if (!window.__watProject.ready) {
        const error = window.__watProject.error;
        if (error) console.error(error);
        else if (window.__watProject.compiling) console.info('Compiling WAT modules…');
        else console.error('WAT compilation failed.');
        return;
      }
      const compiled = window.__watProject.modules.map(item => ({
        name: item.name,
        module: new WebAssembly.Module(Uint8Array.from(atob(item.base64), char => char.charCodeAt(0))),
      }));
      const aliases = new Map();
      for (const item of compiled) {
        const id = item.name.replace(/\\.wat$/i, '');
        aliases.set(id, item);
        aliases.set(id.split('/').pop(), item);
      }
      const canvas = document.querySelector('#wasm-canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not create the WebAssembly canvas context.');
      const width = canvas.width;
      const height = canvas.height;
      let memory = new WebAssembly.Memory({ initial: 1 });
      const builtInImports = {
        log_i32: value => console.log(value),
        log_f32: value => console.log(value),
        log_f64: value => console.log(value),
      };
      const instantiateWasm = async (customImports = {}) => {
        const pending = new Set(compiled);
        const exportsByName = Object.create(null);
        const instances = new Map();
        const env = { memory, ...builtInImports, ...(customImports.env ?? {}) };
        while (pending.size) {
          let madeProgress = false;
          for (const item of [...pending]) {
            const imports = {};
            let ready = true;
            for (const dependency of WebAssembly.Module.imports(item.module)) {
              if (dependency.module === 'env') {
                imports.env = env;
                continue;
              }
              const target = aliases.get(dependency.module) || aliases.get(dependency.module.split('/').pop());
              if (target) {
                const instance = instances.get(target);
                if (!instance) {
                  ready = false;
                  break;
                }
                imports[dependency.module] = instance.exports;
                continue;
              }
              if (customImports[dependency.module]) {
                imports[dependency.module] = customImports[dependency.module];
                continue;
              }
              ready = false;
              break;
            }
            if (!ready) continue;
            const instance = await WebAssembly.instantiate(item.module, imports);
            instances.set(item, instance);
            const id = item.name.replace(/\\.wat$/i, '');
            exportsByName[id] = instance.exports;
            exportsByName[id.split('/').pop()] = instance.exports;
            pending.delete(item);
            madeProgress = true;
          }
          if (!madeProgress) {
            const item = pending.values().next().value;
            const dependency = WebAssembly.Module.imports(item.module).find(entry => {
              if (entry.module === 'env' || customImports[entry.module]) return false;
              const target = aliases.get(entry.module) || aliases.get(entry.module.split('/').pop());
              return !target;
            });
            throw new Error(dependency
              ? item.name + ' imports missing module "' + dependency.module + '".'
              : 'Circular WAT module imports are not supported.');
          }
        }
        if (env.memory instanceof WebAssembly.Memory) memory = env.memory;
        window.wasm = exportsByName;
        window.memory = memory;
        return exportsByName;
      };
      window.canvas = canvas;
      window.ctx = ctx;
      window.width = width;
      window.height = height;
      window.memory = memory;
      window.instantiateWasm = instantiateWasm;
      window.println = (...values) => console.log(...values);
      console.info('Running index.js…');
      const runCode = new Function(
        'instantiateWasm', 'memory', 'ctx', 'width', 'height', 'canvas', 'println',
        'return (async () => {\\n' + window.__watProject.source + '\\n})();',
      );
      await runCode(instantiateWasm, memory, ctx, width, height, canvas, window.println);
      console.info('Ready');
    })().catch(error => {
      console.error(error);
    });
  </script>
</body>
</html>`;
}
