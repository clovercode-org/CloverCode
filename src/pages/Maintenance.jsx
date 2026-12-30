/**
 * Shown to visitors while the site is under maintenance.
 * @module pages/Maintenance
 */
import { Link, Navigate } from 'react-router-dom';
import '../styles/status.css';

export default function Maintenance({ flag }) {
  if (flag && !flag.maintenance) return <Navigate to="/browse" replace />;
  return (
    <main className="status-page">
      <header className="status-hero is-slow">
        <span className="status-icon" aria-hidden="true">
          !
        </span>
        <div>
          <h1>CloverCode is under maintenance</h1>
          <p>{flag?.message || 'We’ll be back soon.'}</p>
        </div>
      </header>
      <p>
        <Link to="/status">Check service status</Link>
      </p>
    </main>
  );
}
