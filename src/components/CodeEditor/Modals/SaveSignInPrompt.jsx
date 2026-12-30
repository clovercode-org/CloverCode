import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../lib/AuthContext';

/** Authenticate in another tab without navigating away from unsaved code. */
export default function SaveSignInPrompt({ onClose }) {
  const { refreshSession } = useAuth();
  const closeRef = useRef(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const previous = document.activeElement;
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [onClose]);

  async function checkSignIn() {
    setChecking(true);
    setError('');
    try {
      const session = await refreshSession();
      if (!session)
        setError('Log in or sign up in the other tab, then try again.');
    } catch {
      setError('Could not check sign-in. Please try again.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div
      className="project-settings-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="project-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-sign-in-title"
      >
        <div className="project-settings-heading">
          <h2 id="save-sign-in-title">Log in or sign up to save</h2>
          <button
            ref={closeRef}
            className="button-secondary"
            type="button"
            onClick={onClose}
          >
            Keep editing
          </button>
        </div>
        <p>
          Your draft is still here. Log in or create an account in another tab,
          then return here and click Save.
        </p>
        <div className="project-settings-actions">
          <Link
            className="button-primary"
            to="/login"
            target="_blank"
            rel="noopener noreferrer"
          >
            Log in
          </Link>
          <Link
            className="button-secondary"
            to="/register"
            target="_blank"
            rel="noopener noreferrer"
          >
            Sign up
          </Link>
          <button
            className="button-secondary"
            type="button"
            disabled={checking}
            onClick={() => void checkSignIn()}
          >
            {checking ? 'Checking…' : 'I’ve signed in'}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
