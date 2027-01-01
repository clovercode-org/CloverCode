import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { defineConfig, transformWithOxc } from 'vite';
import { pilotConfig } from './scripts/pilot.mjs';

const jsWithJsx = {
  name: 'vite:js-jsx',
  enforce: 'pre',
  async transform(code, id) {
    const file = id.split('?')[0].replace(/\\/g, '/');
    if (file.includes('/node_modules/') || !/\/src\/.*\.js$/.test(file))
      return null;

    const result = await transformWithOxc(code, file, {
      lang: 'jsx',
      jsx: { runtime: 'automatic' },
    });
    return { code: result.code, map: result.map };
  },
};

// Local copy of the rewrite rules in public/.htaccess, for `dev` and `preview`.
function cleanUrls() {
  let base;
  const rewrite = (req, _res, next) => {
    // Sandboxed previews use Origin: null when preloading bundled image assets.
    if (req.headers.origin === 'null' && /\/(?:src\/)?assets\//.test(req.url)) {
      _res.setHeader('Access-Control-Allow-Origin', '*');
    }
    const [path, query] = req.url.split(/\?(.*)/s);
    const route = path.startsWith(base) ? path.slice(base.length) : null;
    if (route === 'privacy') req.url = `${base}privacy.html`;
    // Vite's own URLs and real files contain a dot or start with "@".
    else if (
      route &&
      !/^(@|src\/|node_modules\/|assets\/|app\/?$)|\./.test(route)
    ) {
      req.url = `${base}app/index.html${query ? `?${query}` : ''}`;
    }
    next();
  };
  return {
    name: 'clean-urls',
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      server.middlewares.use(rewrite);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite);
    },
  };
}

const defaults = {
  // GitHub Pages uses a subpath; CloverCode hosting sets the domain root.
  base: process.env.DEPLOY_BASE_PATH || '/KACP-Alternative-WIP/',
  devtools: {
    apply: 'serve',
  },
  server: {
    proxy: {
      '/__project-storage': {
        target: 'https://storage.clovercode.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/__project-storage/, ''),
        configure(proxy) {
          proxy.on('proxyReq', (proxyReq) => proxyReq.removeHeader('origin'));
        },
      },
      '/__s3-upload-legacy': {
        target: 'https://storage.64-130-34-143.sslip.io',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/__s3-upload-legacy/, ''),
        configure(proxy) {
          proxy.on('proxyReq', (proxyReq) => proxyReq.removeHeader('origin'));
        },
      },
      '/__s3-upload': {
        target: 'https://storage.clovercode.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/__s3-upload/, ''),
        configure(proxy) {
          proxy.on('proxyReq', (proxyReq) => proxyReq.removeHeader('origin'));
        },
      },
    },
    forwardConsole: {
      unhandledErrors: true,
      logLevels: ['log', 'info', 'warn', 'error', 'debug'],
    },
  },
  // The C++ compiler finds its .wasm files next to its own script, which
  // pre-bundling would move. Its worker also needs to be an ES module.
  // Listing the shim stops a surprise page reload the first time a worker loads it.
  optimizeDeps: {
    exclude: ['@yowasp/clang'],
    include: ['@bjorn3/browser_wasi_shim'],
  },
  worker: { format: 'es' },
  plugins: [cleanUrls(), jsWithJsx, react(), svgr()],
  build: {
    rollupOptions: {
      // Two pages: the cover page at the site root, and the app at /app/
      input: {
        cover: fileURLToPath(new URL('./index.html', import.meta.url)),
        app: fileURLToPath(new URL('./app/index.html', import.meta.url)),
      },
    },
  },
};

export default defineConfig(({ mode, command, isPreview }) => {
  if (mode !== 'pilot') return defaults;
  if (command !== 'serve' || isPreview)
    throw new Error('Pilot is development only. Use npm run dev:pilot.');
  // PILOT ONLY. Replace the complete server block, including every live storage proxy.
  return { ...defaults, ...pilotConfig(defaults.plugins) };
});
