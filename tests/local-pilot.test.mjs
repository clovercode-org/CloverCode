import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import config from '../vite.config.js'
import { checkPilot, pilotConfig } from '../scripts/pilot.mjs'

const key = 'sb_publishable_fixture'
const origin = 'http://127.0.0.1:19380'

test('pilot refuses missing and privileged keys, preview and deployment', () => {
  for (const bad of ['', 'sb_secret_fixture', 'unrelated']) {
    assert.throws(() => pilotConfig([], bad), /browser key/)
  }
  assert.throws(() => config({ mode: 'pilot', command: 'build' }), /development only/)
  assert.throws(() => config({ mode: 'pilot', command: 'serve', isPreview: true }), /development only/)
  const normal = config({ mode: 'development', command: 'serve' })
  assert.ok(normal.server.proxy['/__project-storage'])
  assert.equal(normal.define, undefined)
})

test('only the pilot gateway gets API and WebSocket requests', () => {
  const { server, define, base } = pilotConfig([], key)
  assert.equal(base, '/')
  assert.equal(server.host, '127.0.0.1')
  assert.equal(server.port, 19380)
  assert.equal(server.strictPort, true)
  for (const name of ['SUPABASE', 'PROJECT_STORAGE', 'ARCADE']) {
    assert.equal(JSON.parse(define['import.meta.env.VITE_' + name + '_URL']), origin)
  }
  const route = path => Object.entries(server.proxy).find(([pattern]) => new RegExp(pattern).test(path))?.[1]
  for (const path of ['/api/v1/x', '/api/v2/projects', '/khan-community/thumbnails/x', '/auth/v1/token',
    '/rest/v1/projects', '/storage/v1/object', '/functions/v1/s3-upload-url', '/scores?limit=5']) {
    assert.equal(route(path).target, 'http://127.0.0.1:19383')
  }
  for (const path of ['/realtime/v1/websocket?vsn=1', '/arcade']) {
    const proxy = route(path)
    assert.equal(proxy.ws, true)
    const headers = { host: new URL(origin).host, origin }
    assert.equal(proxy.bypass({ headers }), undefined)
    assert.equal(proxy.bypass({ headers: { ...headers, origin: 'https://other.invalid' } }), false)
  }
  for (const path of ['/app/', '/src/arcade/games.js', '/__project-storage', '/__s3-upload', '/__s3-upload-legacy', '/studio/']) {
    assert.equal(route(path), undefined)
  }
})

test('pilot startup checks use no member records, credentials or writes', async () => {
  const replies = [
    [200, { external: { email: true, github: false, google: false } }],
    [200, []], [401, {}], [403, {}],
  ]
  const paths = []
  await checkPilot(key, async (url, options) => {
    assert.equal(options.redirect, 'error')
    assert.equal(options.method ?? 'GET', 'GET')
    const parsed = new URL(url)
    assert.equal(parsed.hostname, '127.0.0.1')
    assert.equal(options.headers.apikey, paths.length < 2 ? key : undefined)
    paths.push(parsed.pathname + parsed.search)
    const [status, body] = replies.shift()
    return Response.json(body, { status })
  })
  assert.equal(replies.length, 0)
  assert.equal(paths[1], '/rest/v1/projects?select=id&limit=0')
  await assert.rejects(checkPilot(key, async () => new Response(null, { status: 401 })), /Pilot unavailable/)
  await assert.rejects(checkPilot(key, async () => Response.json({ external: { email: true, github: true } })), /login settings/)
})

test('Vite injects only loopback API values even with existing live settings', async () => {
  const options = pilotConfig([], key)
  // Transform the real client modules offline, without running the private tunnel checks.
  const vite = await createServer({
    ...options, mode: 'pilot', configFile: false, plugins: [],
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  try {
    for (const file of ['lib/content-api.js', 'lib/project-storage.js', 'lib/supabase.js', 'arcade/games.js']) {
      const { code } = await vite.transformRequest('/src/' + file)
      assert.ok(code.includes(origin))
      assert.ok(code.includes(key))
      assert.ok(code.includes('"MODE":"pilot"') || code.includes('"MODE": "pilot"'))
    }
  } finally {
    await vite.close()
  }
})
