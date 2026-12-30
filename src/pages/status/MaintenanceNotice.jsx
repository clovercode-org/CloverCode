/**
 * Maintenance banner, with a switch for moderators and admins.
 * @module pages/status/MaintenanceNotice
 */
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/AuthContext';

export default function MaintenanceNotice() {
  const userId = useAuth().session?.user.id;
  const [flag, setFlag] = useState(null);
  const [message, setMessage] = useState('');
  const [staffId, setStaffId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = () =>
      supabase
        .from('site_status')
        .select('maintenance,message')
        .maybeSingle()
        .then(({ data }) => {
          if (!active || !data) return;
          setFlag(data);
          setMessage((current) => current || data.message);
        });
    void load();
    const intervalId = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 60000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    supabase
      .rpc('is_project_moderator')
      .then(({ data }) => setStaffId(data === true ? userId : null));
  }, [userId]);

  async function save(maintenance) {
    setBusy(true);
    setError('');
    const { data, error: saveError } = await supabase
      .from('site_status')
      .update({ maintenance, message: message.trim() })
      .eq('id', true)
      .select('maintenance,message')
      .maybeSingle();
    if (saveError || !data)
      setError(
        saveError?.message ?? 'Only moderators and admins can change this.',
      );
    else setFlag(data);
    setBusy(false);
  }

  if (!flag) return null;
  return (
    <>
      {flag.maintenance && (
        <p className="status-maintenance" role="alert">
          <strong>Maintenance in progress.</strong> {flag.message}
        </p>
      )}
      {userId && staffId === userId && (
        <div className="status-admin">
          <label htmlFor="maintenance-message">Maintenance message</label>
          <input
            id="maintenance-message"
            maxLength={300}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <button
            type="button"
            className="button-secondary"
            disabled={busy}
            onClick={() => void save(true)}
          >
            {flag.maintenance ? 'Update message' : 'Turn maintenance on'}
          </button>
          {flag.maintenance && (
            <button
              type="button"
              className="button-secondary"
              disabled={busy}
              onClick={() => void save(false)}
            >
              Turn maintenance off
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </>
  );
}
