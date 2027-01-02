/**
 * Source of the worker that runs Ruby.  It's a string because it
 * is started inside a sandboxed iframe, away from the site's origin
 * and storage
 *
 * @module lib/rubyWorker
 */

export const WORKER_SOURCE = `
import { RubyVM } from 'https://cdn.jsdelivr.net/npm/@ruby/wasm-wasi@2.11.3/dist/esm/index.js';

import { WASI, File, OpenFile, ConsoleStdout, PreopenDirectory } from 'https://cdn.jsdelivr.net/npm/@bjorn3/browser_wasi_shim@0.4.2/dist/index.js';

const RUBY_URL = 'https://cdn.jsdelivr.net/npm/@ruby/3.4-wasm-wasi@2.11.3/dist/ruby+stdlib.wasm';

const FRAME_MS =  16;

let ready;

const post = (type, value) => self.postMessage({ type, value });

self.sendFrame = json => post('frame', JSON.parse(json))
self.sendMedia = json => post('media', JSON.parse(json))

function stream(){
    const decoder = new TextDecoder();
    return new ConsoleStdout(
        bytes => post('output', decoder.decode(bytes, { stream: true }))
    );
}

self.mouse = { x: 0, y: 0, down: false }

const keys = new Set();
self.keyDown = key => keys.has(key);

const queued = new Set();
let pressed = new Set();
self.keyPressed = key => pressed.has(key)

self.onmessage = async ({ data }) => {
    if(data.type === 'mouse') return void Object.assign(self.mouse, data.mouse);

    if(data.type === 'key'){
        if(data.key === null) keys.clear();
        else if(data.down){
            if(!keys.has(data.key)) queued.add(data.key);

            keys.add(data.key)
        }
        else keys.delete(data.key);

        return;
    }

    const { files, entry, stdin, clover } = data;
    
    try {
        post('status', 'loading');

        ready ??= WebAssembly.compileStreaming(fetch(RUBY_URL));
        const module = await ready;

        const encoder = new TextEncoder();
        const folder = new Map(
            files.map(({ name, content }) => [name, new File(encoder.encode(content))])
        );

        if(!folder.has('clover.rb'))
            folder.set('clover.rb', new File(encoder.encode(clover)));

        const wasi = new WASI([], [], [
            new OpenFile(new File(encoder.encode(stdin))),
            stream(),
            stream(),
            new PreopenDirectory('/', folder)
        ]);
        const { vm } = await RubyVM.instantiateModule({ module, wasip1: wasi });

        post('status', 'running');
        vm.eval(
            '$LOAD_PATH << "/"; begin; load ' + JSON.stringify('/' + entry) +
            '; rescue SystemExit; ensure; Clover.flush if defined?(Clover); end'
        );

        const animating = () => String(vm.eval('defined?(Clover) && Clover.animating?')) === 'true';

        while(animating()){
            const start = performance.now();

            pressed = new Set(queued);
            queued.clear();

            vm.eval('Clover.tick');
            const spent = performance.now() - start;

            await new Promise(next => setTimeout(next, Math.max(0, FRAME_MS - spent)))
        }

        post('done', 'ok');
    }
    catch(error){
        post('error', String(error.message ?? error));
    }
};
`;
