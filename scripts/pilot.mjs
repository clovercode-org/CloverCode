// PILOT ONLY. See docs/local-pilot.md before changing any of these ports.
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const host = '127.0.0.1'
const port = 19380
const origin = 'http://' + host + ':' + port
const gateway = 'http://127.0.0.1:19383'
const uploads = 'http://127.0.0.1:19382'
const expectedHost = new URL(origin).host

function fromPilot({ headers }) {
  return headers.host === expectedHost && (!headers.origin || headers.origin === origin)
}

function readKey() {
  try {
    return parseEnv(readFileSync('.env.pilot.local', 'utf8')).CLOVER_PILOT_PUBLISHABLE_KEY
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

// Check the existing private forwards without reading member data or creating a session.
export async function checkPilot(key, request = fetch) {
  async function probe(url, status, headers = {}) {
    const response = await request(url, { headers, redirect: 'error', signal: AbortSignal.timeout(5000) })
    if (response.status !== status) throw new Error(new URL(url).pathname + ' returned ' + response.status)
    return response
  }
  try {
    const settings = await probe(gateway + '/auth/v1/settings', 200, { apikey: key })
    const { external } = await settings.json()
    if (!external?.email || external.github || external.google) throw new Error('Unexpected pilot login settings')
    const db = await probe(gateway + '/rest/v1/projects?select=id&limit=0', 200, { apikey: key })
    if ((await db.text()).trim() !== '[]') throw new Error('Unexpected projects response')
    // Expected denials prove that these requests were not answered by the HTML fallback.
    await probe(gateway + '/api/v2/projects/00000000-0000-0000-0000-000000000000/collaboration', 401)
    await probe(uploads + '/', 403)
  } catch (error) {
    throw new Error('Pilot unavailable. Check the private forwards (19383 and 19382) and pilot browser key. ' + error.message)
  }
}

export function pilotConfig(plugins, key = readKey()) {
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error('Set CLOVER_PILOT_PUBLISHABLE_KEY in .env.pilot.local using the pilot browser key. See docs/local-pilot.md.')
  }
  return {
    base: '/',
    envDir: false,
    envPrefix: 'CLOVER_PILOT_PUBLIC_',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(origin),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(key),
      'import.meta.env.VITE_PROJECT_STORAGE_URL': JSON.stringify(origin),
      'import.meta.env.VITE_ARCADE_URL': JSON.stringify(origin),
    },
    server: {
      host, port, strictPort: true, cors: false,
      headers: {
        'Content-Security-Policy': "connect-src 'self' http://127.0.0.1:19382 ws://127.0.0.1:19380 blob: data:; img-src 'self' data: blob:; form-action 'self'; frame-ancestors 'none'; base-uri 'self'",
        'Referrer-Policy': 'no-referrer',
      },
      proxy: {
        '^/(api/v[12]|khan-community|auth/v1|rest/v1|storage/v1|functions/v1)/': { target: gateway, changeOrigin: true },
        '^/(realtime/v1/|arcade(?:[?]|$)|scores(?:[?]|$))': {
          target: gateway, changeOrigin: true, ws: true,
          // WebSocket upgrades skip Vite's HTTP middleware.
          bypass: req => fromPilot(req) ? undefined : false,
        },
      },
    },
    // Keep the normal React plugins. Run checks only when starting the dev server.
    plugins: [...plugins, {
      name: 'clovercode-private-pilot',
      async configureServer(server) {
        const options = server.config.server
        if (options.host !== host || options.port !== port || !options.strictPort) {
          throw new Error('Pilot requires ' + origin + ' without host or port overrides.')
        }
        await checkPilot(key)
        server.middlewares.use((req, res, next) => {
          if (!fromPilot(req)) {
            res.writeHead(403).end()
            return
          }
          next()
        })
        server.config.logger.info('Private pilot ready. Open ' + origin + '/app/ with your test account.')
      },
    }],
  }
}
