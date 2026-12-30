/**
 * Live service checks, run from the visitor's browser.
 * @module pages/Status
 */
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { contentRequest } from '../lib/content-api';
import '../styles/status.css';
import MaintenanceNotice from './status/MaintenanceNotice';

const SLOW_MS = 3000;

async function checkAuth(signal) {
  const response = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/auth/v1/health`,
    {
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
      signal,
    },
  );
  if (!response.ok) throw new Error();
}

async function checkDatabase(signal) {
  const { error } = await supabase
    .from('projects')
    .select('id', { head: true })
    .limit(1)
    .abortSignal(signal);
  if (error) throw error;
}

const SERVICES = [
  ['Sign-in', checkAuth, 'Logging in and creating accounts'],
  ['Database', checkDatabase, 'Projects, profiles and comments'],
  [
    'Project storage',
    (signal) =>
      contentRequest('/api/v2/discovery/projects?page=1&sort=recent', {
        signal,
      }),
    'Loading and browsing project files',
  ],
];

async function measure([name, check, about]) {
  const start = performance.now();
  try {
    await check(AbortSignal.timeout(10000));
    const ms = Math.round(performance.now() - start);
    return {
      name,
      about,
      state: ms > SLOW_MS ? 'slow' : 'up',
      label: ms > SLOW_MS ? 'Slow' : 'Operational',
      ms,
    };
  } catch {
    return { name, about, state: 'down', label: 'Not responding' };
  }
}

/**
 * The `/status` page.
 * @function Status
 * @memberof module:pages/Status~
 */
export default function Status() {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(true);

  const run = useCallback(async () => {
    setBusy(true);
    const services = await Promise.all(SERVICES.map(measure));
    setResult({ services, time: new Date().toLocaleTimeString() });
    setBusy(false);
  }, []);

  // Recheck every minute while the tab is visible.
  useEffect(() => {
    void run();
    const intervalId = window.setInterval(() => {
      if (!document.hidden) void run();
    }, 60000);
    return () => window.clearInterval(intervalId);
  }, [run]);

  const down = result?.services.some((service) => service.state === 'down');
  const slow = result?.services.some((service) => service.state === 'slow');

  const overall = !result ? 'checking' : down ? 'down' : slow ? 'slow' : 'up';
  const headline = {
    checking: 'Checking services…',
    up: 'All systems operational',
    slow: 'Running slower than usual',
    down: 'Some services aren’t responding',
  }[overall];

  return (
    <main className="status-page">
      <p className="status-eyebrow">CloverCode status</p>
      <header className={`status-hero is-${overall}`} role="status">
        <span className="status-icon" aria-hidden="true">
          {{ checking: '…', up: '✓', slow: '!', down: '✕' }[overall]}
        </span>
        <div>
          <h1>{headline}</h1>
          <p>
            {result
              ? `Last checked at ${result.time}`
              : 'This takes a few seconds.'}
          </p>
        </div>
      </header>
      <MaintenanceNotice />
      <ul className="status-list">
        {(
          result?.services ??
          SERVICES.map(([name, , about]) => ({
            name,
            about,
            state: 'checking',
            label: 'Checking',
          }))
        ).map((service) => (
          <li key={service.name} className={`is-${service.state}`}>
            <div>
              <h2>{service.name}</h2>
              <p>{service.about}</p>
            </div>
            <div className="status-result">
              <span className="status-pill">{service.label}</span>
              {service.ms !== undefined && <small>{service.ms} ms</small>}
            </div>
          </li>
        ))}
      </ul>
      <footer>
        <p></p>
        <button
          type="button"
          className="button-secondary"
          disabled={busy}
          onClick={() => void run()}
        >
          {busy ? 'Checking…' : 'Check again'}
        </button>
      </footer>
    </main>
  );
}
