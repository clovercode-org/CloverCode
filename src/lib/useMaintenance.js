/**
 * Decides whether maintenance mode should keep the current visitor off a page.
 * @module lib/useMaintenance
 */
import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from './AuthContext';

const OPEN_PATHS = [
  '/status',
  '/login',
  '/forgot-password',
  '/reset-password',
  '/maintenance',
];

export function useMaintenance(pathname) {
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const [flag, setFlag] = useState(null);
  const [staff, setStaff] = useState({ id: null, value: false });
  // An editor that was already open when maintenance started, so its work isn't lost.
  const [keptPath, setKeptPath] = useState(null);
  const path = pathname.replace(/(.)\/$/, '$1');
  const pathRef = useRef(path);
  pathRef.current = path;

  useEffect(() => {
    let active = true;
    let previous = null;
    async function load() {
      if (document.hidden) return;
      const { data } = await supabase
        .from('site_status')
        .select('maintenance,message')
        .maybeSingle();
      // A failed read keeps the last answer, so an outage here never locks the site.
      if (!active || !data) return;
      if (data.maintenance && previous === false) {
        setKeptPath(
          /^\/(new|project)\//.test(pathRef.current) ? pathRef.current : null,
        );
      }
      previous = data.maintenance;
      setFlag(data);
    }
    void load();
    const intervalId = window.setInterval(load, 60000);
    document.addEventListener('visibilitychange', load);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', load);
    };
  }, []);

  const on = Boolean(flag?.maintenance);
  useEffect(() => {
    if (!on || !userId) return;
    supabase
      .rpc('is_project_moderator')
      .then(({ data }) => setStaff({ id: userId, value: data === true }));
  }, [on, userId]);

  const isStaff = Boolean(userId) && staff.id === userId && staff.value;
  const restricted = on && !OPEN_PATHS.includes(path);
  const checking =
    restricted && (loading || (Boolean(userId) && staff.id !== userId));
  const kept = restricted && path === keptPath;
  return {
    flag,
    checking: checking && !kept,
    blocked: restricted && !checking && !isStaff && !kept,
    warn: restricted && !checking && (isStaff || kept),
  };
}
