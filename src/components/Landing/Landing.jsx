import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import PlayfulAvatar from './PlayfulAvatar';
import HotPrograms from './HotPrograms';
import HeroSky from './HeroSky';
import CommunityStats from './CommunityStats';
import ScrollJourney from './ScrollJourney';
import useEditorTheme from '../../lib/useEditorTheme';
import logo from '../../assets/logo.png';
import ThemeIcon from '../ThemeIcon';
import useLandingAccount from './useLandingAccount';
import { siteRouteUrl } from '../../lib/siteRouteUrl';

const LiveEditor = lazy(() => import('./LiveEditor'));
const repository = 'https://github.com/Arrow-programming/KACP-Alternative-WIP';

function Contributors() {
  const [contributors, setContributors] = useState([]);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetch(
      'https://api.github.com/repos/Arrow-programming/KACP-Alternative-WIP/contributors',
      { signal: controller.signal },
    )
      .then((response) => (response.ok ? response.json() : []))
      .then((list) => {
        if (active)
          setContributors(list.filter((person) => person.type === 'User'));
      })
      .catch(() => {});
    return () => {
      active = false;
      controller.abort();
    };
  }, []);
  const scrollerRef = useRef(null);
  const holdUntil = useRef(0);
  const [overflowing, setOverflowing] = useState(false);

  // Only loop and offer arrows when the list is wider than the page.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const group = scroller.querySelector('.contributors-group');
    const measure = () =>
      setOverflowing(group.offsetWidth > scroller.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    observer.observe(group);
    return () => observer.disconnect();
  }, []);

  // Distance from one copy of the list to the next.
  const loopWidth = () => {
    const [first, second] = scrollerRef.current.querySelectorAll(
      '.contributors-group',
    );
    return second.offsetLeft - first.offsetLeft;
  };

  // Drift slowly until someone hovers, focuses, touches or uses an arrow.
  useEffect(() => {
    if (
      !overflowing ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const scroller = scrollerRef.current;
    let frame;
    let last;
    let position = scroller.scrollLeft;
    const tick = (now) => {
      const seconds =
        last === undefined ? 0 : Math.min((now - last) / 1000, 0.1);
      last = now;
      if (
        now < holdUntil.current ||
        scroller.matches(':hover, :focus-within')
      ) {
        position = scroller.scrollLeft;
      } else {
        // Keep our own fractional position: some browsers round scrollLeft.
        const width = loopWidth();
        position = (position + (width / 80) * seconds) % width;
        scroller.scrollLeft = position;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [overflowing]);

  // Lets manual scrolling go around forever in both directions.
  function wrapScroll() {
    if (!overflowing || performance.now() < holdUntil.current) return;
    const scroller = scrollerRef.current;
    if (scroller.scrollLeft >= loopWidth()) scroller.scrollLeft -= loopWidth();
    else if (scroller.scrollLeft <= 0) scroller.scrollLeft += loopWidth();
  }

  function step(direction) {
    const scroller = scrollerRef.current;
    const distance = Math.min(scroller.clientWidth * 0.8, 600);
    const width = loopWidth();
    holdUntil.current = performance.now() + 3000;
    // Jump to the identical spot in the other copy if this one is out of room.
    if (direction < 0 && scroller.scrollLeft < distance)
      scroller.scrollLeft += width;
    else if (
      direction > 0 &&
      scroller.scrollLeft + distance >
        scroller.scrollWidth - scroller.clientWidth
    )
      scroller.scrollLeft -= width;
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    scroller.scrollBy({
      left: direction * distance,
      behavior: reduced ? 'auto' : 'smooth',
    });
  }

  return (
    <section
      className="landing-contributors"
      aria-labelledby="contributors-title"
    >
      <div className="contributors-heading">
        <h2 id="contributors-title">Our Contributors</h2>
        <p>
          Made by the community, for the community. None of this would be
          possible without our awesome team of devs.
        </p>
      </div>
      <div
        className="contributors-scroll"
        ref={scrollerRef}
        onScroll={wrapScroll}
        onTouchStart={() => {
          holdUntil.current = Infinity;
        }}
        onTouchEnd={() => {
          holdUntil.current = performance.now() + 3000;
        }}
        onTouchCancel={() => {
          holdUntil.current = performance.now() + 3000;
        }}
      >
        <div className="contributors-track">
          {[false, true].map((duplicate) => (
            <div
              className="contributors-group"
              key={String(duplicate)}
              aria-hidden={duplicate || undefined}
              hidden={duplicate && !overflowing}
            >
              {contributors.map((person) => (
                <a
                  key={person.login}
                  href={person.html_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={duplicate ? -1 : undefined}
                >
                  <img
                    src={person.avatar_url}
                    alt=""
                    width="48"
                    height="48"
                    loading="lazy"
                  />
                  <div>
                    <h3>{person.login}</h3>
                    <p>{person.contributions} Contributions</p>
                  </div>
                </a>
              ))}
            </div>
          ))}
        </div>
      </div>
      {overflowing && (
        <div className="contributors-arrows">
          <button
            type="button"
            aria-label="Scroll contributors left"
            onClick={() => step(-1)}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="m15 5-7 7 7 7" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Scroll contributors right"
            onClick={() => step(1)}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="m9 5 7 7-7 7" />
            </svg>
          </button>
        </div>
      )}
      <a
        className="landing-text-link"
        href={repository}
        target="_blank"
        rel="noopener noreferrer"
      >
        Contribute on GitHub
      </a>
    </section>
  );
}

export default function Landing() {
  const theme = useEditorTheme();
  const editorSection = useRef(null);
  const [editorVisible, setEditorVisible] = useState(false);
  const {
    session,
    loading: accountLoading,
    username,
    logout,
  } = useLandingAccount();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await logout();
    } catch (error) {
      setLogoutError(
        error instanceof Error
          ? error.message
          : 'Could not log out. Please try again.',
      );
    } finally {
      setLoggingOut(false);
    }
  }

  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setEditorVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(editorSection.current);
    return () => observer.disconnect();
  }, []);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', next === 'dark');
    document.documentElement.classList.toggle('light', next === 'light');
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* Storage is optional. */
    }
  }

  return (
    <>
      <ScrollJourney />
      <a className="landing-skip" href="#main">
        Skip to content
      </a>
      <header className="landing-nav">
        <a href="./" className="landing-brand" aria-label="CloverCode home">
          <img src={logo} alt="" width="32" height="32" />
          CloverCode
        </a>
        <nav aria-label="Main navigation">
          <a href="#programs">Browse</a>
          <a href="#playground">Playground</a>
          <a href="#community">Our community</a>
        </nav>
        <div className="landing-nav-actions">
          <button
            type="button"
            className="landing-theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            <ThemeIcon isDark={theme === 'dark'} />
          </button>
          {session ? (
            <a className="landing-account" href={siteRouteUrl('browse')}>
              Hey, {username}
            </a>
          ) : (
            !accountLoading && (
              <>
                <a className="landing-account" href={siteRouteUrl('login')}>
                  Log in
                </a>
                <a
                  className="landing-button landing-button-small"
                  href={siteRouteUrl('register')}
                >
                  Sign up
                </a>
              </>
            )
          )}
        </div>
      </header>
      <main id="main">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="hero-orbit hero-orbit-one" aria-hidden="true" />
          <div className="hero-orbit hero-orbit-two" aria-hidden="true" />
          <svg
            className="hero-spark spark-one"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M16 2v28M2 16h28M6 6l20 20M6 26 26 6"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </svg>
          <svg
            className="hero-spark spark-two"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M16 2c2 9 5 12 14 14-9 2-12 5-14 14C14 21 11 18 2 16 11 14 14 11 16 2Z"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </svg>
          <span className="hero-spark spark-three" aria-hidden="true">
            +
          </span>
          <HeroSky />
          <PlayfulAvatar
            character="leaf"
            className="hero-friend hero-friend-leaf"
          />
          <PlayfulAvatar
            character="clover"
            className="hero-friend hero-friend-clover"
          />
          <PlayfulAvatar
            character="planet"
            className="hero-friend hero-friend-planet"
          />
          <PlayfulAvatar
            character="dino"
            className="hero-friend hero-friend-dino"
          />
          <PlayfulAvatar
            character="bird"
            className="hero-friend hero-friend-bird"
          />
          <div className="landing-hero-copy">
            <h1 id="landing-title">
              {session ? (
                <>
                  Welcome back,
                  <br />
                  <span>{username}</span>
                </>
              ) : (
                <>
                  Learn to code.
                  <br />
                  <span>Build together.</span>
                </>
              )}
            </h1>
            <div className="landing-hero-actions">
              {session ? (
                <>
                  <a className="landing-button" href={siteRouteUrl('browse')}>
                    Browse Programs
                  </a>
                  <button
                    className="landing-button landing-button-secondary"
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                  >
                    {loggingOut ? 'Logging out…' : 'Logout'}
                  </button>
                </>
              ) : (
                <a
                  className="landing-button landing-button-secondary"
                  href="#programs"
                >
                  Take a look around
                </a>
              )}
            </div>
            {logoutError && (
              <p className="landing-logout-error" role="alert">
                {logoutError}
              </p>
            )}
            <div
              className="landing-social-orbs"
              aria-label="Find our community"
            >
              <a
                className="landing-social-orb social-discord"
                href="https://discord.gg/BkyUUKtfp2"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Join our Discord"
              >
                <img src="https://cdn.simpleicons.org/discord/ffffff" alt="" />
              </a>
              <a
                className="landing-social-orb social-khan"
                href="https://www.khanacademy.org/computing"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Learn on Khan Academy"
              >
                <img
                  src="https://cdn.simpleicons.org/khanacademy/ffffff"
                  alt=""
                />
              </a>
              <a
                className="landing-social-orb social-github"
                href={repository}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="CloverCode on GitHub"
              >
                <img src="https://cdn.simpleicons.org/github/ffffff" alt="" />
              </a>
            </div>
          </div>
        </section>
        <HotPrograms />
        <section
          className="landing-section landing-playground"
          id="playground"
          ref={editorSection}
          aria-labelledby="playground-title"
        >
          <div className="landing-section-heading">
            <div>
              <h2 id="playground-title">
                An idea goes in.
                <br />
                <span>A little magic comes out.</span>
              </h2>
              <p>
                Try the examples below, or edit the code to make your own
                version.
              </p>
            </div>
            <div className="playground-side-note">
              <PlayfulAvatar character="leaf" decorative />
              <span>
                Go on. Break something.
                <br />
                That’s how we learn.
              </span>
            </div>
          </div>
          <div className="landing-editor-shell">
            <div className="landing-editor-chrome">
              <span className="editor-window-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span>your-next-great-idea</span>
              <span className="landing-editor-live">
                <span className="landing-live-dot" /> Live playground
              </span>
            </div>
            {editorVisible ? (
              <Suspense
                fallback={
                  <div className="landing-editor-placeholder" role="status">
                    Getting your playground ready…
                  </div>
                }
              >
                <LiveEditor />
              </Suspense>
            ) : (
              <div className="landing-editor-placeholder">
                <p>A real editor. A blank canvas. Your move.</p>
                <button
                  type="button"
                  className="landing-button"
                  onClick={() => setEditorVisible(true)}
                >
                  Try the live editor
                </button>
              </div>
            )}
          </div>
          <div className="playground-caption">
            <span>
              HTML, Processing.js, p5.js & Canvas · The same editor you’ll use
              on the website
            </span>
            <a className="landing-text-link" href={siteRouteUrl('new/html')}>
              Open the full editor
            </a>
          </div>
        </section>
        <CommunityStats />
        <section
          className="landing-section landing-learning"
          aria-labelledby="learning-title"
        >
          <div>
            <h2 id="learning-title">
              Learn a little.
              <br />
              <span>Make something new.</span>
            </h2>
            <p>
              Video courses are underway, with more ways to learn coding step by
              step. While we’re working on them, explore our coding guides,
              experiment in the live editor, and learn with the community.
            </p>
            <a className="landing-button" href={siteRouteUrl('docs')}>
              Explore coding guides
            </a>
          </div>
          <div className="learning-steps">
            <article>
              <span>01</span>
              <h3>Explore a concept</h3>
              <p>
                Get to know drawing, variables, loops, and more in our
                documentation.
              </p>
            </article>
            <article>
              <span>02</span>
              <h3>Try it in the editor</h3>
              <p>
                Make a change and watch your code come to life in the live
                preview.
              </p>
            </article>
            <article>
              <span>03</span>
              <h3>Make it your own</h3>
              <p>Build a project, share it, and learn from other creators.</p>
            </article>
          </div>
        </section>
        <Contributors />
        <section className="landing-final-cta">
          <div className="cta-friends" aria-hidden="true">
            <PlayfulAvatar character="leaf" decorative />
            <PlayfulAvatar character="clover" decorative />
            <PlayfulAvatar character="dino" decorative />
            <PlayfulAvatar character="bird" decorative />
            <PlayfulAvatar character="planet" decorative />
          </div>
          <h2>
            Come for the code.
            <br />
            <span>Stay for the people.</span>
          </h2>
          {session ? (
            <a className="landing-button" href={siteRouteUrl('browse')}>
              Browse Programs
            </a>
          ) : (
            !accountLoading && (
              <>
                <a className="landing-button" href={siteRouteUrl('register')}>
                  Find your little corner
                </a>
                <p>
                  Already one of us?{' '}
                  <a href={siteRouteUrl('login')}>Welcome back.</a>
                </p>
              </>
            )
          )}
        </section>
      </main>
      <footer className="landing-footer">
        <a href="./" className="landing-brand">
          <img src={logo} alt="" width="32" height="32" />
          CloverCode
        </a>
        <span>Made by the community. For the community.</span>
        <div>
          <a href={repository} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <a href="./privacy.html">Privacy</a>
          <span>© {new Date().getFullYear()} CloverCode</span>
        </div>
      </footer>
    </>
  );
}
