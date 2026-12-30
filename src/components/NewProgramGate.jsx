/**
 * Keeps drafts available regardless of sign-in state.
 * @module components/NewProgramGate
 */
import { Link } from 'react-router-dom';
import { useState } from 'react';

/**
 * @param {Object} props Auth state, `returnTo` and `children`.
 * @function NewProgramGateView
 * @memberof module:components/NewProgramGate~
 */
export function NewProgramGateView({
  session,
  loading,
  refreshSession,
  returnTo,
  children,
  wasSignedIn,
}) {
  const [checkError, setCheckError] = useState('');
  /**
   * Rechecks the session, for users who logged in from another tab.
   * @function checkSignIn
   * @memberof module:components/NewProgramGate~
   */
  async function checkSignIn() {
    setCheckError('');
    try {
      await refreshSession();
    } catch {
      setCheckError('Could not check your sign-in. Please try again.');
    }
  }

  return (
    <>
      <p
        className="state-message"
        role="alert"
        hidden={Boolean(session) || loading || !wasSignedIn}
      >
        You are signed out. Your draft is still in this tab. Keep it open and{' '}
        <Link
          to="/login"
          state={{ returnTo }}
          target="_blank"
          rel="noopener noreferrer"
        >
          log in in another tab
        </Link>{' '}
        before saving.{' '}
        <button type="button" onClick={() => void checkSignIn()}>
          Check sign-in
        </button>
        {checkError && <span role="alert">{checkError}</span>}
      </p>
      {children}
    </>
  );
}

/**
 * Keeps the editor open if the session ends after it was shown, so work is not lost.
 * @param {Object} props
 * @function NewProgramGate
 * @memberof module:components/NewProgramGate~
 */
export default function NewProgramGate(props) {
  const [wasSignedIn, setWasSignedIn] = useState(Boolean(props.session));
  if (props.session && !wasSignedIn) setWasSignedIn(true);
  return <NewProgramGateView {...props} wasSignedIn={wasSignedIn} />;
}
