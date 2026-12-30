/**
 * Loads one game's scores.
 * @module arcade/useScores
 */
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * @param {Object} game An entry from `arcade/games`.
 * @param {string} [userId]
 * @param {boolean} loading True while the session is still loading.
 * @param {number} [revision] Change it to reload.
 * @returns {{board: ?Object, failed: boolean}}
 * @function useScores
 * @memberof module:arcade/useScores~
 */
export function useScores(game, userId, loading, revision = 0) {
  const [state, setState] = useState({ board: null, failed: false });
  const [retryRevision, setRetryRevision] = useState(0);
  const request = useRef(null);
  const paging = useRef(false);
  const retry = useCallback(() => setRetryRevision((value) => value + 1), []);

  useEffect(() => {
    if (loading) return undefined;
    const controller = new AbortController();
    request.current = controller;
    paging.current = false;
    game
      .getScores({ userId, signal: controller.signal })
      .then((board) => {
        if (!Array.isArray(board?.rows))
          throw new Error('Invalid leaderboard response.');
        if (!controller.signal.aborted) setState({ board, failed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setState((current) => ({ ...current, failed: true }));
      });
    return () => controller.abort();
  }, [game, userId, loading, revision, retryRevision]);

  const offset = state.board?.nextOffset;
  const hasMore = Number.isInteger(offset) && offset > 0;
  const loadMore = useCallback(async () => {
    const controller = request.current;
    if (!hasMore || paging.current || !controller || controller.signal.aborted)
      return;
    paging.current = true;
    setState((current) => ({
      ...current,
      loadingMore: true,
      pageFailed: false,
    }));
    try {
      const page = await game.getScores({
        userId,
        signal: controller.signal,
        offset,
      });
      if (!Array.isArray(page?.rows))
        throw new Error('Invalid leaderboard response.');
      if (controller.signal.aborted) return;
      setState((current) => {
        const known = new Set(current.board.rows.map((row) => row.user_id));
        const added = page.rows.filter((row) => !known.has(row.user_id));
        return {
          ...current,
          loadingMore: false,
          pageFailed: false,
          board: {
            ...current.board,
            rows: [...current.board.rows, ...added],
            nextOffset:
              added.length && page.nextOffset > offset ? page.nextOffset : null,
          },
        };
      });
    } catch {
      if (!controller.signal.aborted)
        setState((current) => ({
          ...current,
          loadingMore: false,
          pageFailed: true,
        }));
    } finally {
      if (request.current === controller) paging.current = false;
    }
  }, [game, userId, hasMore, offset]);

  return { ...state, hasMore, loadMore, retry };
}
