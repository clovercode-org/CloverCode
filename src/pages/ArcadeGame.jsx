/**
 * One Arcade game and its leaderboard. The game runs on the Arcade server.
 * @module pages/ArcadeGame
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { games } from '../arcade/games';
import { rankOf } from '../arcade/standing';
import { useScores } from '../arcade/useScores';
import RouteFallback from '../components/RouteFallback';
import Hangar from '../arcade/slipstream/Hangar';
import ArcadeProgram from '../arcade/ArcadeProgram';

/**
 * The game card and leaderboard for one account.
 * @param {Object} props `game`, `userId` (undefined for guests) and `loading`.
 * @function Game
 * @memberof module:pages/ArcadeGame~
 */
function Game({ game, userId, loading }) {
  const canvasRef = useRef(null);
  const runRef = useRef(null);
  const [status, setStatus] = useState('idle');
  const [hud, setHud] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [names, setNames] = useState(() => new Map());
  const [revision, setRevision] = useState(0);
  const [purchasing, setPurchasing] = useState(false);
  const { board, failed, retry, hasMore, loadMore, loadingMore, pageFailed } =
    useScores(game, userId, loading, revision);
  const rank = board && (board.rank ?? rankOf(board.rows, userId));
  const moreRef = useRef(null);

  useEffect(() => {
    if (
      !hasMore ||
      loadingMore ||
      pageFailed ||
      !moreRef.current ||
      typeof IntersectionObserver === 'undefined'
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: '200px' },
    );
    observer.observe(moreRef.current);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, pageFailed, loadMore]);

  useEffect(() => () => runRef.current?.stop(), []);

  useEffect(() => {
    if (!board?.rows.length) return undefined;
    let active = true;
    supabase
      .from('profiles')
      .select('id,username')
      .in(
        'id',
        board.rows.map((row) => row.user_id),
      )
      .then(({ data }) => {
        if (active)
          setNames(
            new Map(
              (data ?? []).map((profile) => [profile.id, profile.username]),
            ),
          );
      });
    return () => {
      active = false;
    };
  }, [board]);

  /** Ends the current run and reloads the scores. */
  function finish() {
    runRef.current = null;
    setStatus('idle');
    setRevision((value) => value + 1);
  }

  /** Starts a new run. */
  function play() {
    if (runRef.current) return;
    setStatus('connecting');
    setHud({});
    setResult(null);
    setError('');
    runRef.current = game.startRun({
      canvas: canvasRef.current,
      userId,
      onReady: () => setStatus('playing'),
      onHud: setHud,
      onEnd: (message) => {
        setResult(message);
        finish();
      },
      onError: (message) => {
        setError(message);
        finish();
      },
    });
  }

  return (
    <main className="arcade">
      <div className="arcade-navigation">
        <Link className="back-link" to="/arcade">
          Back to Arcade
        </Link>
        {board?.best != null && (
          <span>
            Your best: {board.best}
            {rank ? ` (rank #${rank})` : ''}
          </span>
        )}
      </div>

      <ArcadeProgram game={game} />
      <section className="arcade-card" aria-label="Game">
        <div className="arcade-stage">
          <canvas
            ref={canvasRef}
            width={game.width}
            height={game.height}
            aria-label={game.title}
          />
          {status === 'playing' && game.hud && (
            <p className="arcade-hud">{game.hud(hud)}</p>
          )}
          {status !== 'playing' && (
            <div className="arcade-overlay" role="status">
              {game.cover && (
                <img className="flight-backdrop" src={game.cover} alt="" />
              )}
              {result && (
                <strong>
                  Score: {result.score}
                  {result.gems != null && ` · ${result.gems} gems`}
                </strong>
              )}
              {result?.saved === false && (
                <span>This score could not be saved.</span>
              )}
              {error && <span>{error}</span>}
              {loading || userId ? (
                <button
                  type="button"
                  className="arcade-play"
                  onClick={play}
                  disabled={loading || purchasing || status === 'connecting'}
                >
                  {status === 'connecting'
                    ? 'Connecting…'
                    : result || error
                      ? 'Play again'
                      : 'Play'}
                </button>
              ) : (
                <Link className="arcade-play" to="/login">
                  Log in to play
                </Link>
              )}
            </div>
          )}
        </div>
        <div className="arcade-controls">
          <span>
            {game.controls.keys.map((key) => (
              <kbd key={key}>{key}</kbd>
            ))}{' '}
            {game.controls.action}
          </span>
          <span>
            {status === 'playing' && game.status
              ? game.status(hud)
              : game.players}
          </span>
        </div>
      </section>

      {game.getPilot && userId && (
        <Hangar
          game={game}
          userId={userId}
          revision={revision}
          idle={status === 'idle'}
          purchasing={purchasing}
          setPurchasing={setPurchasing}
        />
      )}
      <section className="arcade-card" aria-labelledby="arcade-board-title">
        <div className="arcade-card-title">
          <h2 id="arcade-board-title">Leaderboard</h2>
        </div>
        {failed && (
          <p className="arcade-note">
            {board
              ? 'Could not refresh scores. Showing the last loaded scores.'
              : 'The leaderboard is unavailable right now.'}{' '}
            <button type="button" onClick={retry}>
              Retry
            </button>
          </p>
        )}
        {!failed && !board && <p className="arcade-note">Loading scores…</p>}
        {board?.rows.length === 0 && (
          <p className="arcade-note">No scores yet.</p>
        )}
        {board?.rows.length > 0 && (
          <table className="arcade-table">
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Player</th>
                <th scope="col">Best score</th>
              </tr>
            </thead>
            <tbody>
              {board.rows.map((row, index) => (
                <tr key={row.user_id}>
                  <td>{row.rank ?? index + 1}</td>
                  <td>
                    <Link to={`/profile/${row.user_id}`}>
                      {names.get(row.user_id) || 'Player'}
                    </Link>
                  </td>
                  <td>{row.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {hasMore && (
          <div ref={moreRef} className="arcade-note">
            {pageFailed && <span>Could not load more scores. </span>}
            <button type="button" onClick={loadMore} disabled={loadingMore}>
              {loadingMore
                ? 'Loading scores…'
                : pageFailed
                  ? 'Retry'
                  : 'Load more scores'}
            </button>
          </div>
        )}
        {board && !Object.hasOwn(board, 'nextOffset') && (
          <p className="arcade-note">
            The game server currently shares only the top scores
            {board.best != null && !rank
              ? '; your full rank is not available yet'
              : ''}
            .
          </p>
        )}
      </section>
    </main>
  );
}

/**
 * The page for `/arcade/:gameId`. Changing game or account remounts it, so a run never carries over.
 * @function ArcadeGame
 * @memberof module:pages/ArcadeGame~
 */
export default function ArcadeGame() {
  const { gameId } = useParams();
  const { session, loading } = useAuth();
  const userId =
    session && !session.user.is_anonymous ? session.user.id : undefined;
  const game = games.find((entry) => entry.id === gameId);
  if (!game) return <RouteFallback loading={false} />;
  return (
    <Game
      key={`${game.id}:${userId ?? 'guest'}`}
      game={game}
      userId={userId}
      loading={loading}
    />
  );
}
