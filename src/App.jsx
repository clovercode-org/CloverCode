/**
 * Routes, top navigation and footer.
 * @module App
 */
import {
  createBrowserRouter,
  RouterProvider,
  Routes,
  Route,
  Link,
  NavLink,
  useLocation,
  useNavigate,
  Navigate,
} from 'react-router-dom';
import { redirectLegacyUrl } from './lib/legacyUrl';
import { AuthProvider, useAuth, signIn, signOut } from './lib/AuthContext';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import RouteScrollReset from './components/RouteScrollReset';
import RecoverableBoundary from './components/RecoverableBoundary';
import { supabase } from './lib/supabase';
import { allUnreadCount } from './lib/content-api';
import ProfileAvatar from './components/ProfileAvatar';
import Home from './pages/Home';
import NewProgramGate from './components/NewProgramGate';
import RouteFallback from './components/RouteFallback';
import CloverLoading from './components/CloverLoading';
import NotificationsLoading from './components/NotificationsLoading';
import DarkModeBtn from './components/DarkModeButton';
import HamburgerMenu from './components/HamburgerMenu';
import { useMaintenance } from './lib/useMaintenance';
import './styles/status.css';
import logo from './assets/logo.png';

// Each page downloads when first visited, so opening one does not wait for all of them.
const Editor = lazy(() => import('./pages/Editor'));
const EditorJS = lazy(() => import('./pages/EditorJS'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const PasswordPage = lazy(() => import('./pages/PasswordPage'));
const Status = lazy(() => import('./pages/Status'));
const Maintenance = lazy(() => import('./pages/Maintenance'));
const EditorShader = lazy(() => import('./pages/EditorShader'));
const EditorWat = lazy(() => import('./pages/EditorWat'));
const EditorCpp = lazy(() => import('./pages/EditorCpp'));
const Subscriptions = lazy(() => import('./pages/Subscriptions'));
const Project = lazy(() => import('./pages/Project'));
const ProfileRoute = lazy(() => import('./pages/profile/ProfileRoute'));
const EditProfile = lazy(() => import('./pages/EditProfile'));
const loadNotificationsPage = () => import('./pages/Notifications');
const Notifications = lazy(loadNotificationsPage);
const ModCenter = lazy(() => import('./pages/ModCenter'));
const Documentation = lazy(() => import('./pages/Documentation'));
const Contests = lazy(() => import('./pages/Contests'));
const CreateContest = lazy(() => import('./pages/CreateContest'));
const Collaboration = lazy(() => import('./teams/Teams'));
const Arcade = lazy(() => import('./pages/Arcade'));
const Help = lazy(() => import('./pages/Help'));
const ArcadeGame = lazy(() => import('./pages/ArcadeGame'));

/**
 * Loads a user's profile, roles and standing. Reloads after `refreshProfile`.
 * @param {string} [userId]
 * @returns {?Object}
 * @function useProfileStatus
 * @memberof module:App~
 */
export function useProfileStatus(userId) {
  const [profileStatus, setProfileStatus] = useState(null);
  const { profileRevision } = useAuth();

  useEffect(() => {
    let active = true;
    if (!userId)
      return () => {
        active = false;
      };

    supabase
      .from('profiles')
      .select('id,username,bio,avatar_url,standing,project_moderators(role)')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (active) {
          setProfileStatus({
            userId: data?.id ?? userId,
            username: data?.username ?? '',
            bio: data?.bio ?? '',
            avatarUrl: data?.avatar_url ?? '',
            avatar_url: data?.avatar_url ?? '',
            standing: data?.standing ?? null,
            project_moderators: data?.project_moderators ?? [],
            error: error?.message ?? '',
          });
        }
      })
      .catch((error) => {
        if (active) {
          setProfileStatus({
            userId,
            username: '',
            bio: '',
            avatarUrl: '',
            avatar_url: '',
            standing: null,
            project_moderators: [],
            error: error instanceof Error ? error.message : String(error),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [userId, profileRevision]);

  return profileStatus?.userId === userId ? profileStatus : null;
}

/**
 * Top navigation bar with account menu and unread count.
 * @function Nav
 * @memberof module:App~
 */
function Nav() {
  const { session } = useAuth();
  const nav = useNavigate();
  const userId = session?.user.id;
  const location = useLocation();
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [isModerator, setIsModerator] = useState(false);
  const accountMenuRef = useRef(null);
  const headerRef = useRef(null);
  const notificationBackground =
    location.pathname === '/notifications'
      ? (location.state?.backgroundLocation ?? {
          ...location,
          pathname: '/browse',
          search: '',
          hash: '',
          state: null,
        })
      : location;
  const profileStatus = useProfileStatus(userId);
  const communityUsername = profileStatus?.username
    ? `${profileStatus.username[0].toUpperCase()}${profileStatus.username.slice(1)}`
    : 'Loading...';
  const [unreadStatus, setUnreadStatus] = useState({
    userId: null,
    count: 0,
    error: '',
  });
  const unreadCount = unreadStatus.userId === userId ? unreadStatus.count : 0;
  const notificationError =
    unreadStatus.userId === userId ? unreadStatus.error : '';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const header = headerRef.current;
    const menu = header?.querySelector('#primary-nav');
    const toggle = header?.querySelector('.hamburger-menu');
    const closeOutside = (event) => {
      if (!menu?.contains(event.target) && !toggle?.contains(event.target)) {
        setMobileMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setMobileMenuOpen(false);
      toggle?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    let active = true;
    if (!userId)
      return () => {
        active = false;
      };

    supabase
      .rpc('is_project_moderator')
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setIsModerator(data === true);
      })
      .catch((checkError) => {
        if (active) {
          setIsModerator(false);
        }
      });

    /**
     * Refreshes the unread notification count.
     * @function loadUnreadCount
     * @memberof module:App~
     */
    function loadUnreadCount() {
      allUnreadCount(userId, session)
        .then((count) => {
          if (!active) return;
          setUnreadStatus({ userId, count, error: '' });
        })
        .catch((error) => {
          if (active) {
            setUnreadStatus({
              userId,
              count: 0,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        });
    }

    loadUnreadCount();
    const intervalId = window.setInterval(loadUnreadCount, 30000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [userId, session, location.key]);

  useEffect(() => {
    if (!newMenuOpen) return undefined;

    /**
     * @param {KeyboardEvent} event
     * @function closeOnEscape
     * @memberof module:App~
     */
    function closeOnEscape(event) {
      if (event.key === 'Escape') setNewMenuOpen(false);
    }

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [newMenuOpen]);

  useEffect(() => {
    /**
     * Closes the account menu on Escape or an outside click.
     * @param {Event} event
     * @function closeAccountMenu
     * @memberof module:App~
     */
    function closeAccountMenu(event) {
      const menu = accountMenuRef.current;
      if (!menu?.open) return;

      if (event.type === 'keydown' && event.key === 'Escape') {
        menu.open = false;
        menu.querySelector('summary')?.focus();
      } else if (event.type === 'pointerdown' && !menu.contains(event.target)) {
        menu.open = false;
      }
    }

    document.addEventListener('pointerdown', closeAccountMenu);
    document.addEventListener('keydown', closeAccountMenu);
    return () => {
      document.removeEventListener('pointerdown', closeAccountMenu);
      document.removeEventListener('keydown', closeAccountMenu);
    };
  }, []);

  return (
    <>
      <header className="site-header" ref={headerRef}>
        <a className="brand" href={import.meta.env.BASE_URL}>
          <img
            className="brand-logo"
            src={logo}
            alt=""
            width="32"
            height="32"
          />
          CloverCode
          {import.meta.env.MODE === 'pilot' && (
            <span className="beta-tag" title="Private pilot data">
              Pilot
            </span>
          )}
        </a>
        <nav
          id="primary-nav"
          className={`site-nav${mobileMenuOpen ? ' is-open' : ''}`}
          aria-label="Main navigation"
          onClick={(event) => {
            if (event.target.closest('a[href]')) setMobileMenuOpen(false);
          }}
        >
          <NavLink to="/browse" end>
            Browse Projects
          </NavLink>
          <NavLink to="/help">Help</NavLink>
          <NavLink to="/docs">Documentation</NavLink>
          <NavLink to="/contests">Contests</NavLink>
          {session && <NavLink to="/collaboration">Collaboration</NavLink>}
          <NavLink to="/arcade">
            Arcade <span className="beta-tag">Beta</span>
          </NavLink>
          {isModerator && <NavLink to="/mod-center">Mod Center</NavLink>}
          {session && (
            <button
              className="nav-create"
              type="button"
              aria-haspopup="dialog"
              aria-expanded={newMenuOpen}
              onClick={() => setNewMenuOpen(true)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              New Program
            </button>
          )}

          {session && (
            <details className="nav-account" ref={accountMenuRef}>
              <summary
                aria-label="Account menu"
                title={profileStatus?.error || undefined}
              >
                {profileStatus?.avatarUrl && (
                  <ProfileAvatar
                    avatarUrl={profileStatus?.avatarUrl}
                    size="small"
                  />
                )}
                <span className="nav-account-name">{communityUsername}</span>
                {userId && unreadCount > 0 && (
                  <span className="nav-unread-dot" aria-hidden="true" />
                )}
                <svg
                  className="nav-account-chevron"
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                >
                  <path d="m3 6 5 5 5-5" />
                </svg>
              </summary>
              <div className="nav-account-menu">
                <Link
                  aria-label={
                    notificationError
                      ? `Notifications (unread count unavailable: ${notificationError})`
                      : `Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`
                  }
                  className="nav-account-notifications"
                  to="/notifications"
                  onPointerEnter={() => {
                    void loadNotificationsPage().catch(() => {});
                  }}
                  onFocus={() => {
                    void loadNotificationsPage().catch(() => {});
                  }}
                  state={{ backgroundLocation: notificationBackground }}
                  onClick={(event) => {
                    event.currentTarget.closest('details').open = false;
                  }}
                >
                  <svg
                    className="nav-account-menu-icon"
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                  >
                    <path d="M15.5 8a5.5 5.5 0 0 0-11 0c0 6-2 6-2 7.5h15C17.5 14 15.5 14 15.5 8ZM8 18h4" />
                  </svg>
                  <span className="nav-account-link-copy">
                    <strong>Notifications</strong>
                    <small>
                      {notificationError
                        ? 'Unread count unavailable'
                        : unreadCount
                          ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`
                          : 'No new notifications'}
                    </small>
                  </span>
                  {notificationError && (
                    <span
                      className="notification-count"
                      title={notificationError}
                    >
                      !
                    </span>
                  )}
                  {userId && unreadCount > 0 && (
                    <span className="notification-count">{unreadCount}</span>
                  )}
                  <svg
                    className="nav-account-menu-chevron"
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                  >
                    <path d="m5 3 5 5-5 5" />
                  </svg>
                </Link>
                <Link
                  className="nav-account-menu-item"
                  to={`/profile/${session.user.id}`}
                  onClick={(event) => {
                    event.currentTarget.closest('details').open = false;
                  }}
                >
                  <svg
                    className="nav-account-menu-icon"
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                  >
                    <circle cx="10" cy="6.5" r="3.2" />
                    <path d="M3.5 17a6.5 6.5 0 0 1 13 0" />
                  </svg>
                  <span>Profile</span>
                </Link>
                <Link
                  className="nav-account-menu-item"
                  to="/profile/edit"
                  onClick={(event) => {
                    event.currentTarget.closest('details').open = false;
                  }}
                >
                  <svg
                    className="nav-account-menu-icon"
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                  >
                    <path d="M8.2 2.5h3.6l.5 2a6 6 0 0 1 1.3.8l1.9-.7 1.8 3.1-1.5 1.4a6 6 0 0 1 0 1.7l1.5 1.4-1.8 3.1-1.9-.7a6 6 0 0 1-1.3.8l-.5 2H8.2l-.5-2a6 6 0 0 1-1.3-.8l-1.9.7-1.8-3.1 1.5-1.4a6 6 0 0 1 0-1.7L2.7 7.7l1.8-3.1 1.9.7a6 6 0 0 1 1.3-.8l.5-2Z" />
                    <circle cx="10" cy="10" r="2.1" />
                  </svg>
                  <span>Settings</span>
                </Link>
                <div className="nav-account-menu-divider" />
                <button
                  className="nav-account-menu-item nav-account-signout"
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest('details').open = false;
                    setMobileMenuOpen(false);
                    signOut();
                  }}
                >
                  <svg
                    className="nav-account-menu-icon"
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                  >
                    <path d="M8 3H4.5A1.5 1.5 0 0 0 3 4.5v11A1.5 1.5 0 0 0 4.5 17H8M11 6l4 4-4 4m4-4H7" />
                  </svg>
                  <span>Sign out</span>
                </button>
              </div>
            </details>
          )}
          {!session && (
            <Link className="nav-login" to="/login">
              Login
            </Link>
          )}
          <DarkModeBtn />
        </nav>
        <HamburgerMenu
          isOpen={mobileMenuOpen}
          hasUnread={unreadCount > 0}
          onClick={() => setMobileMenuOpen((open) => !open)}
        />
      </header>

      {newMenuOpen && (
        <div
          className="new-project-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setNewMenuOpen(false);
          }}
        >
          <section
            className="new-project-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-project-title"
          >
            <div className="new-project-heading">
              <h2 id="new-project-title">Create a new project</h2>
              <button
                className="discrete-btn new-project-close"
                type="button"
                aria-label="Close"
                onClick={() => setNewMenuOpen(false)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <p>Choose a program type.</p>
            <div className="new-project-options">
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  nav('/new/html');
                }}
              >
                <strong>HTML</strong>
                <span>HTML, CSS, and JavaScript</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  nav('/new/js');
                }}
              >
                <strong>p5.js</strong>
                <span>JavaScript canvas</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  nav('/new/pjs');
                }}
              >
                <strong>ProcessingJS</strong>
                <span>Drawing and animation, like the Khan Academy canvas</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  nav('/new/ctx2d');
                }}
              >
                <strong>Canvas 2D</strong>
                <span>Standard Canvas API</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  nav('/new/shader');
                }}
              >
                <strong>GLSL / Shaders</strong>
                <span>Multipass shader workspace</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  nav('/new/wat');
                }}
              >
                <strong>WebAssembly / WAT</strong>
                <span>Compile WAT modules and run them from JavaScript</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  nav('/new/cpp');
                }}
              >
                <strong>C++</strong>
                <span>Console programs, compiled in your browser</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

/**
 * Site footer.
 * @function Footer
 * @memberof module:App~
 */
function Footer() {
  return (
    <footer className="site-footer">
      <div id="footer-flexbox">
        <div className="footer-brand">
          <Link to="/browse" className="footer-home">
            <img src={logo} alt="" width="26" height="26" />
            <strong>CloverCode</strong>
          </Link>
          <span>Learn, build, and share.</span>
        </div>
        <nav className="footer-links" aria-label="Footer">
          <Link to="/docs" className="footer-link">
            Documentation
          </Link>
          <a
            href={`${import.meta.env.BASE_URL}privacy.html`}
            className="footer-link"
          >
            Privacy
          </a>
          <a
            href="https://opensource.org/license/mit"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link"
          >
            MIT License
          </a>
          <a
            href="https://github.com/Arrow-programming/KACP-Alternative-WIP"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link"
          >
            GitHub
          </a>
        </nav>
        <p className="footer-disclaimer">
          Independent community project. Not affiliated with or endorsed by Khan
          Academy.
        </p>
      </div>
    </footer>
  );
}

/**
 * The routes. Notifications opens over the previous page.
 * @function AppContent
 * @memberof module:App~
 */
function AppContent() {
  const location = useLocation();
  const { session, loading: authLoading, refreshSession } = useAuth();
  /**
   * Wraps a new-program editor in the sign-in gate.
   * @param {Object} editor
   * @function newProgram
   * @memberof module:App~
   */
  const newProgram = (editor) => (
    <NewProgramGate
      session={session}
      loading={authLoading}
      refreshSession={refreshSession}
      returnTo={location.pathname}
    >
      {editor}
    </NewProgramGate>
  );
  const maintenance = useMaintenance(location.pathname);
  const isNotificationsOpen = location.pathname === '/notifications';
  const backgroundLocation =
    location.state?.backgroundLocation ??
    (isNotificationsOpen
      ? { ...location, pathname: '/browse', search: '', hash: '', state: null }
      : null);
  return (
    <>
      <Nav />
      <RouteScrollReset pathname={(backgroundLocation || location).pathname} />
      <div className="page-content">
        <RecoverableBoundary
          resetKey={(backgroundLocation || location).pathname}
        >
          {maintenance.warn && (
            <p className="maintenance-banner" role="status">
              CloverCode is under maintenance. Saving may not work.
            </p>
          )}
          <Suspense fallback={<CloverLoading label="Loading…" />}>
            {maintenance.blocked ? (
              <Navigate to="/maintenance" replace />
            ) : maintenance.checking ? (
              <CloverLoading label="Loading…" />
            ) : (
              <Routes location={backgroundLocation || location}>
                <Route path="/" element={<Navigate to="/browse" replace />} />
                <Route path="/browse" element={<Home />} />
                <Route path="/help" element={<Help />} />
                <Route path="/contests" element={<Contests />} />
                <Route path="/collaboration/:id?" element={<Collaboration />} />
                <Route path="/arcade" element={<Arcade />} />
                <Route path="/arcade/:gameId" element={<ArcadeGame />} />
                <Route path="/contests/new" element={<CreateContest />} />
                <Route path="/new/html" element={newProgram(<Editor />)} />
                <Route path="/login" element={<AuthPage />} />
                <Route path="/register" element={<AuthPage />} />
                <Route path="/forgot-password" element={<PasswordPage />} />
                <Route path="/reset-password" element={<PasswordPage />} />
                <Route
                  path="/new/js"
                  element={newProgram(<EditorJS key="p5" />)}
                />
                <Route
                  path="/new/pjs"
                  element={newProgram(<EditorJS key="pjs" renderer="pjs" />)}
                />
                <Route
                  path="/new/ctx2d"
                  element={newProgram(
                    <EditorJS key="ctx2d" renderer="ctx2d" />,
                  )}
                />
                <Route
                  path="/new/shader"
                  element={newProgram(<EditorShader />)}
                />
                <Route path="/new/wat" element={newProgram(<EditorWat />)} />
                <Route path="/new/cpp" element={newProgram(<EditorCpp />)} />
                <Route path="/project/:id" element={<Project />} />
                <Route path="/profile/edit" element={<EditProfile />} />
                <Route path="/profile/:id" element={<ProfileRoute />} />
                <Route path="/subscriptions/:id" element={<Subscriptions />} />
                <Route path="/mod-center" element={<ModCenter />} />
                <Route path="/status" element={<Status />} />
                <Route
                  path="/maintenance"
                  element={<Maintenance flag={maintenance.flag} />}
                />
                <Route path="/docs" element={<Documentation />} />
                <Route path="/docs/:sectionId" element={<Documentation />} />
                <Route
                  path="/docs/:sectionId/:entryId"
                  element={<Documentation />}
                />
                <Route
                  path="*"
                  element={<RouteFallback loading={authLoading} />}
                />
              </Routes>
            )}
          </Suspense>
        </RecoverableBoundary>
      </div>
      {isNotificationsOpen && !maintenance.blocked && !maintenance.checking && (
        <Suspense fallback={<NotificationsLoading />}>
          <Routes location={location}>
            <Route path="/notifications" element={<Notifications />} />
          </Routes>
        </Suspense>
      )}
      <Footer />
    </>
  );
}

// Must run before the router reads the address.
redirectLegacyUrl(window, import.meta.env.BASE_URL);
const router = createBrowserRouter([{ path: '*', element: <AppContent /> }], {
  basename: import.meta.env.BASE_URL,
});

/**
 * Root component.
 * @function App
 * @memberof module:App~
 */
export default function App() {
  return (
    <AuthProvider>
      <RouterProvider
        router={router}
        fallbackElement={<CloverLoading label="Loading Clover…" />}
      />
    </AuthProvider>
  );
}
