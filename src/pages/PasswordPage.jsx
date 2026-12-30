/**
 * Forgot password and set a new password.
 * @module pages/PasswordPage
 */
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/AuthContext';

/**
 * `/forgot-password` emails a reset link; `/reset-password` is where that link lands.
 * @function PasswordPage
 * @memberof module:pages/PasswordPage~
 */
export default function PasswordPage() {
  const { pathname, hash } = useLocation();
  const { session, loading } = useAuth();
  const reset = pathname.replace(/\/$/, '') === '/reset-password';
  const [value, setValue] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  // Supabase reports an expired or already used link in the address.
  const linkError =
    reset && new URLSearchParams(hash.slice(1)).get('error_description');
  const invalid = reset && !done && (linkError || (!loading && !session));

  /**
   * @param {Event} event
   * @function submit
   * @memberof module:pages/PasswordPage~
   */
  async function submit(event) {
    event.preventDefault();
    setError('');
    if (reset && value !== confirm) {
      setError('The passwords don’t match.');
      return;
    }
    setBusy(true);
    try {
      const { error: authError } = reset
        ? await supabase.auth.updateUser({ password: value })
        : await supabase.auth.resetPasswordForEmail(value.trim(), {
            redirectTo:
              window.location.origin +
              import.meta.env.BASE_URL +
              'reset-password',
          });
      if (authError) setError(authError.message);
      else setDone(true);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : String(requestError),
      );
    } finally {
      setBusy(false);
    }
  }

  const field = (id, label, fieldValue, onChange, props) => (
    <div className="text-box">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        required
        value={fieldValue}
        onChange={(event) => onChange(event.target.value)}
        {...props}
      />
    </div>
  );
  const newPassword = {
    type: 'password',
    autoComplete: 'new-password',
    minLength: 6,
  };

  let body;
  if (invalid) {
    body = (
      <p className="message error" role="alert">
        This reset link is invalid or has expired.{' '}
        <Link to="/forgot-password">Send a new one</Link>.
      </p>
    );
  } else if (done) {
    body = (
      <p className="message" role="status">
        {reset ? (
          <>
            Password updated. <Link to="/browse">Continue to CloverCode</Link>.
          </>
        ) : (
          'If an account exists for that email, a reset link is on its way. Check your spam folder too.'
        )}
      </p>
    );
  } else if (reset && loading) {
    body = (
      <p className="message" role="status">
        Checking your link…
      </p>
    );
  } else {
    body = (
      <form className="form" onSubmit={submit}>
        {reset ? (
          <>
            <p className="auth-intro">For {session.user.email}</p>
            {field(
              'new-password',
              'New password',
              value,
              setValue,
              newPassword,
            )}
            {field(
              'confirm-password',
              'Confirm new password',
              confirm,
              setConfirm,
              newPassword,
            )}
          </>
        ) : (
          field('reset-email', 'Email', value, setValue, {
            type: 'email',
            autoComplete: 'email',
            spellCheck: false,
          })
        )}
        <button className="submit" type="submit" disabled={busy}>
          {busy
            ? 'Just a moment…'
            : reset
              ? 'Save new password'
              : 'Send reset link'}
        </button>
        {error && (
          <p className="message error" role="alert">
            {error}
          </p>
        )}
      </form>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-frame is-single">
        <section className="panel">
          <h2>{reset ? 'Set a new password' : 'Reset your password'}</h2>
          {!reset && !done && (
            <p className="auth-intro">
              Enter your account email and we’ll send you a link.
            </p>
          )}
          {body}
          {!reset && (
            <p>
              <Link to="/login">Back to log in</Link>
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
