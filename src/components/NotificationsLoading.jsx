import { useLocation, useNavigate } from 'react-router-dom';

/** Immediate, closeable panel while its module or notification data loads. */
export default function NotificationsLoading({ onClose }) {
  const location = useLocation();
  const navigate = useNavigate();
  const close =
    onClose ||
    (() => {
      const background = location.state?.backgroundLocation;
      navigate(
        background
          ? `${background.pathname}${background.search || ''}`
          : '/browse',
        { replace: true },
      );
    });
  return (
    <main className="notifications-page" aria-label="Notifications">
      <section className="notifications-card" aria-busy="true">
        <header className="notifications-heading">
          <button
            className="notifications-back"
            aria-label="Close notifications"
            onClick={close}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
          <h1>Notifications</h1>
          <span />
        </header>
        <div
          className="notifications-skeleton"
          role="status"
          aria-label="Loading notifications"
        >
          {[0, 1, 2, 3].map((index) => (
            <div
              className="notification-placeholder"
              key={index}
              aria-hidden="true"
            >
              <span className="loading notification-placeholder-avatar" />
              <span>
                <i className="loading" />
                <i className="loading" />
                <i className="loading" />
              </span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
