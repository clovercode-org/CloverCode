import { timeline } from './timeline.js';
import { scoreRequest, scoreUrl } from '../scoreRequest.js';

const directions = new Set([
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'Space',
]);
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

export function slipstream(supabase, server) {
  const base = server.endsWith('/') ? server : server + '/';
  let graphicsModule;
  async function loadFlight() {
    if (graphicsModule) return graphicsModule;
    // Only run the reviewed renderer. The flight simulation stays on Spektor.
    const response = await fetch(new URL('renderer-fac88c91.mjs', base), {
      integrity: 'sha256-+siMkVchsuPi7fU31bhaz5wkGo4SrE8Vgf1kImxp1GY=',
      credentials: 'omit',
      redirect: 'error',
    });
    if (!response.ok) throw Error('Could not load the flight renderer.');
    const url = URL.createObjectURL(await response.blob());
    try {
      graphicsModule = await import(/* @vite-ignore */ url);
      return graphicsModule;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function token(userId) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!userId || session?.user.id !== userId || session.user.is_anonymous)
      throw Error('Log in to fly.');
    return session.access_token;
  }
  async function request(path, { userId, signal, ship, offset }) {
    const headers = userId
      ? { Authorization: 'Bearer ' + (await token(userId)) }
      : {};
    const options = { headers, signal, cache: 'no-store', redirect: 'error' };
    if (path === 'scores')
      return scoreRequest(scoreUrl(path, base, offset), { headers, signal });
    if (ship !== undefined) {
      options.method = 'POST';
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify({ ship });
    }
    const r = await fetch(new URL(path, base), options);
    if (!r.ok) throw Error('Pilot data unavailable.');
    return r.json();
  }
  function startRun({ canvas, userId, onReady, onHud, onEnd, onError }) {
    const events = new AbortController();
    const listen = (el, ev, fn) =>
      el.addEventListener(ev, fn, { signal: events.signal });
    const keys = new Set();
    const scene = document.createElement('canvas');
    const frames = timeline();
    let ws,
      graphics,
      raf,
      active = false,
      paused = false,
      state,
      drag,
      dirty = false,
      lastSent = 0;
    let timeout = setTimeout(
      () => fail('No response from the flight server.'),
      15000,
    );
    function stop() {
      if (events.signal.aborted) return;
      events.abort();
      clearTimeout(timeout);
      cancelAnimationFrame(raf);
      ws?.close();
      graphics?.dispose();
      scene.remove();
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    }
    function fail(message) {
      if (events.signal.aborted) return;
      stop();
      onError(message);
    }
    function input(dash = false) {
      if (!active || paused || ws.readyState !== WebSocket.OPEN) return;
      const held = (a, b) => Number(keys.has(a) || keys.has(b));
      ws.send(
        JSON.stringify({
          type: 'input',
          x: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
          y: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'),
          aim: drag?.aim ?? null,
          dash,
        }),
      );
      lastSent = performance.now();
      dirty = false;
    }
    function reset() {
      keys.clear();
      drag = null;
      input();
    }
    function toggle() {
      if (!active || ws.readyState !== WebSocket.OPEN) return;
      reset();
      ws.send(JSON.stringify({ type: 'pause', paused: !paused }));
    }
    function draw(now) {
      state = frames.sample(now);
      try {
        if (state) graphics.draw(state);
        if (paused) {
          const ctx = canvas.getContext('2d');
          ctx.save();
          ctx.fillStyle = '#09162eab';
          ctx.fillRect(0, 0, 900, 600);
          ctx.textAlign = 'center';
          ctx.font = 'bold 26px system-ui';
          ctx.fillStyle = 'white';
          ctx.fillText('Paused · Tap or press P to resume', 450, 310);
          ctx.restore();
        }
        if (dirty && now - lastSent >= 20) input();
      } catch {
        return fail('Could not render the flight.');
      }
      raf = requestAnimationFrame(draw);
    }
    listen(window, 'pagehide', stop);
    listen(window, 'blur', () => {
      if (active && !paused) toggle();
    });
    listen(window, 'keydown', (e) => {
      if (
        !active ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.target.isContentEditable ||
        e.target.closest?.('input, textarea, select')
      )
        return;
      if (e.code === 'KeyP' && !e.repeat) return toggle();
      if (!directions.has(e.code)) return;
      e.preventDefault();
      if (e.repeat || paused) return;
      keys.add(e.code);
      input(e.code === 'Space');
    });
    listen(window, 'keyup', (e) => {
      if (keys.delete(e.code)) input();
    });
    function point(e) {
      const rect = canvas.getBoundingClientRect();
      return [
        ((e.clientX - rect.left) * 900) / rect.width,
        ((e.clientY - rect.top) * 600) / rect.height,
      ];
    }
    listen(canvas, 'pointerdown', (e) => {
      if (!active || !state || e.button !== 0) return;
      if (paused) return toggle();
      const p = point(e);
      if (graphics.click(...p) || drag) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, last: p, aim: [state.x, state.y] };
      input();
    });
    listen(canvas, 'pointermove', (e) => {
      if (drag?.id !== e.pointerId) return;
      const p = point(e);
      drag.aim = [
        clamp(drag.aim[0] + (p[0] - drag.last[0]) / 29, -10.25, 10.25),
        clamp(drag.aim[1] + (drag.last[1] - p[1]) / 32, 0.86, 9.1),
      ];
      drag.last = p;
      dirty = true;
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      listen(canvas, name, (e) => {
        if (drag?.id === e.pointerId) {
          drag = null;
          input();
        }
      });
    }

    async function connect() {
      const [jwt, { renderer }] = await Promise.all([
        token(userId),
        loadFlight(),
      ]);
      if (events.signal.aborted) return;
      scene.width = 900;
      scene.height = 600;
      scene.className = 'slipstream-world';
      scene.setAttribute('aria-hidden', 'true');
      canvas.before(scene);
      listen(scene, 'webglcontextlost', () =>
        fail('WebGL was interrupted. Start a new flight.'),
      );
      graphics = renderer(scene, canvas, toggle, () => input(true));
      const url = new URL('arcade', base);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(url, ['clover.slipstream.v1', 'jwt.' + jwt]);
      ws.onmessage = (event) => {
        if (events.signal.aborted) return;
        const frame = JSON.parse(event.data);
        clearTimeout(timeout);
        timeout = setTimeout(() => fail('Flight connection timed out.'), 15000);
        if (frame.type === 'ready') ws.send(JSON.stringify({ type: 'start' }));
        if (frame.type === 'pause') paused = frame.paused;
        if (frame.type === 'state') {
          frames.push(frame, performance.now());
          if (!active) {
            active = true;
            onReady();
            raf = requestAnimationFrame(draw);
          }
          onHud({
            score: Math.floor(frame.pose.distance),
            gems: frame.pose.gems,
          });
        }
        if (frame.type === 'end') {
          stop();
          onEnd(frame);
        }
      };
      ws.onclose = () =>
        fail(
          'Flight disconnected. Check your login or close any other flight.',
        );
      ws.onerror = () => fail('Unable to connect to SLIPSTREAM.');
    }
    connect().catch((e) => fail(e.message));
    return { stop };
  }
  return {
    cover: new URL('cover.webp', base).href,
    startRun,
    getScores: (args) => request('scores', args),
    getPilot: (args) => request('pilot', args),
    equip: (args) => request('ship', args),
  };
}
