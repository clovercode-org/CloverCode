/**
 * Profile update posts.
 * @module pages/profile/ProfileUpdates
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import MentionText from '../../components/MentionText';
import { contentId, contentRequest } from '../../lib/content-api';
import { UpdatesFeedSkeleton } from './ProfileUpdatesSkeleton';

const MAX_UPDATE_LENGTH = 500;
const PROFILE_UPDATES_PAGE_SIZE = 10;

/**
 * @param {Object} props `profile`, `initialPosts`, `initialHasMore` and `isOwnProfile`.
 * @function ProfileUpdates
 * @memberof module:pages/profile/ProfileUpdates~
 */
export default function ProfileUpdates({
  profile,
  initialPosts = [],
  initialHasMore = false,
  isOwnProfile,
  initialError = '',
  active = true,
  targetPostId = '',
  targetSource = '',
}) {
  const [posts, setPosts] = useState(initialPosts);
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(initialError);
  const [postsLoading, setPostsLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState('');
  const [nextOffset, setNextOffset] = useState(initialPosts.length);
  const [newCursor, setNewCursor] = useState(null);
  const [newHasMore, setNewHasMore] = useState(false);
  const loadingMoreRef = useRef(false);
  const loadMoreRef = useRef(null);
  const [pageFailed, setPageFailed] = useState(false);
  const targetRef = useRef(null);
  const [targetStatus, setTargetStatus] = useState(null);
  const targetFound = posts.some((post) => post.id === targetPostId);

  useEffect(() => {
    if (!active || !targetPostId || targetFound || postsLoading) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setTargetStatus({
        id: targetPostId,
        message:
          'The linked update took too long to load. Please refresh to try again.',
      });
    }, 20000);
    async function findPost() {
      let found = null;
      if (targetSource !== 'v2') {
        const { data, error: queryError } = await supabase
          .from('profile_posts')
          .select('id,author_id,body,created_at')
          .eq('author_id', profile.id)
          .eq('id', targetPostId)
          .abortSignal(controller.signal)
          .maybeSingle();
        if (queryError && targetSource === 'legacy')
          throw new Error(queryError.message);
        found = data;
      }
      if (!found && targetSource !== 'legacy') {
        let cursor = null;
        const seen = new Set();
        do {
          const page = await contentRequest(
            `/api/v2/profiles/${contentId(profile.id)}/posts?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
            { signal: controller.signal },
          );
          const item = page.items.find((post) => post.id === targetPostId);
          if (item)
            found = {
              id: item.id,
              author_id: item.authorId,
              body: item.body,
              created_at: item.createdAt,
              source: 'v2',
            };
          cursor = page.nextCursor;
          if (seen.has(cursor)) break;
          seen.add(cursor);
        } while (!found && cursor && !controller.signal.aborted);
      }
      if (controller.signal.aborted) return;
      if (found)
        setPosts((current) =>
          current.some((post) => post.id === found.id)
            ? current
            : [...current, found].sort(
                (a, b) =>
                  b.created_at.localeCompare(a.created_at) ||
                  b.id.localeCompare(a.id),
              ),
        );
      else
        setTargetStatus({
          id: targetPostId,
          message: 'This update is no longer available.',
        });
    }
    void findPost()
      .catch(() => {
        if (!controller.signal.aborted)
          setTargetStatus({
            id: targetPostId,
            message:
              'Could not load the linked update. Please refresh to try again.',
          });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [
    active,
    targetPostId,
    targetSource,
    targetFound,
    postsLoading,
    profile.id,
  ]);

  useEffect(() => {
    if (!active || !targetFound || !targetRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      targetRef.current?.focus({ preventScroll: true });
      targetRef.current?.scrollIntoView({
        block: 'center',
        behavior: 'instant',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active, targetFound, targetPostId]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    contentRequest(
      `/api/v2/profiles/${contentId(profile.id)}/posts?limit=${PROFILE_UPDATES_PAGE_SIZE}`,
      { signal: controller.signal },
    )
      .then((page) => {
        if (!active) return;
        setPosts((current) => {
          const byId = new Map(current.map((post) => [post.id, post]));
          for (const item of page.items)
            byId.set(item.id, {
              id: item.id,
              author_id: item.authorId,
              body: item.body,
              created_at: item.createdAt,
              source: 'v2',
            });
          return [...byId.values()].sort(
            (a, b) =>
              b.created_at.localeCompare(a.created_at) ||
              b.id.localeCompare(a.id),
          );
        });
        setNewCursor(page.nextCursor);
        setNewHasMore(Boolean(page.nextCursor));
      })
      .catch((loadError) => {
        if (active)
          setError(
            loadError.name === 'AbortError'
              ? 'Updates took too long to load. Please refresh to try again.'
              : loadError.message,
          );
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (active) setPostsLoading(false);
      });
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [profile.id]);

  /**
   * Publishes a post.
   * @param {Event} event
   * @function submitUpdate
   * @memberof module:pages/profile/ProfileUpdates~
   */
  async function submitUpdate(event) {
    event.preventDefault();
    const trimmedBody = body.trim();
    if (!trimmedBody || saving || loadingMoreRef.current || deletingPostId)
      return;

    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const created = await contentRequest('/api/v2/me/profile-posts', {
        method: 'POST',
        body: { body: trimmedBody },
      });
      const data = {
        id: created.id,
        author_id: created.authorId,
        body: created.body,
        created_at: created.createdAt,
        source: 'v2',
      };

      setPosts((current) => [
        data,
        ...current.filter((post) => post.id !== data.id),
      ]);
      setBody('');
      setSaved(true);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : String(submitError),
      );
    } finally {
      setSaving(false);
    }
  }

  /**
   * Loads the next page from the newer or older store.
   * @function loadMorePosts
   * @memberof module:pages/profile/ProfileUpdates~
   */
  const loadMorePosts = useCallback(async () => {
    if (
      postsLoading ||
      !(hasMore || newHasMore) ||
      loadingMoreRef.current ||
      saving ||
      deletingPostId
    )
      return;

    loadingMoreRef.current = true;
    setLoadingMore(true);
    setPageFailed(false);
    setError('');
    try {
      if (newHasMore) {
        const page = await contentRequest(
          `/api/v2/profiles/${contentId(profile.id)}/posts?limit=${PROFILE_UPDATES_PAGE_SIZE}&cursor=${encodeURIComponent(newCursor)}`,
        );
        setPosts((current) => {
          const byId = new Map(current.map((post) => [post.id, post]));
          for (const item of page.items)
            byId.set(item.id, {
              id: item.id,
              author_id: item.authorId,
              body: item.body,
              created_at: item.createdAt,
              source: 'v2',
            });
          return [...byId.values()].sort(
            (a, b) =>
              b.created_at.localeCompare(a.created_at) ||
              b.id.localeCompare(a.id),
          );
        });
        setNewCursor(page.nextCursor);
        setNewHasMore(
          Boolean(page.nextCursor) && page.nextCursor !== newCursor,
        );
        return;
      }
      const { data, error: queryError } = await supabase
        .from('profile_posts')
        .select('id,author_id,body,created_at')
        .eq('author_id', profile.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(nextOffset, nextOffset + PROFILE_UPDATES_PAGE_SIZE - 1);
      if (queryError) throw new Error(queryError.message);

      const nextPosts = data ?? [];
      setPosts((current) => [
        ...current,
        ...nextPosts.filter(
          (post) => !current.some((existing) => existing.id === post.id),
        ),
      ]);
      setNextOffset((current) => current + nextPosts.length);
      setHasMore(nextPosts.length === PROFILE_UPDATES_PAGE_SIZE);
    } catch (loadError) {
      setPageFailed(true);
      setError(
        loadError instanceof Error ? loadError.message : String(loadError),
      );
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [
    postsLoading,
    hasMore,
    newHasMore,
    saving,
    deletingPostId,
    profile.id,
    newCursor,
    nextOffset,
  ]);

  useEffect(() => {
    if (
      !active ||
      postsLoading ||
      loadingMore ||
      pageFailed ||
      saving ||
      deletingPostId ||
      !(hasMore || newHasMore) ||
      !loadMoreRef.current ||
      typeof IntersectionObserver === 'undefined'
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMorePosts();
      },
      { rootMargin: '300px' },
    );
    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [
    active,
    postsLoading,
    loadingMore,
    pageFailed,
    saving,
    deletingPostId,
    hasMore,
    newHasMore,
    loadMorePosts,
  ]);

  /**
   * Deletes your own post. Only v2 posts can be deleted.
   * @param {Object} post
   * @function deletePost
   * @memberof module:pages/profile/ProfileUpdates~
   */
  async function deletePost(post) {
    if (post.source !== 'v2') return;
    if (
      !isOwnProfile ||
      loadingMoreRef.current ||
      deletingPostId ||
      !window.confirm('Delete this update? This cannot be undone.')
    )
      return;

    setDeletingPostId(post.id);
    setError('');
    try {
      await contentRequest(`/api/v2/me/profile-posts/${contentId(post.id)}`, {
        method: 'DELETE',
      });
      setPosts((current) => current.filter((item) => item.id !== post.id));
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : String(deleteError),
      );
    } finally {
      setDeletingPostId('');
    }
  }

  return (
    <section
      className={`profile-updates${isOwnProfile ? '' : ' profile-updates-public'}`}
      aria-label="Creator updates"
    >
      {isOwnProfile && (
        <form
          className="profile-update-form"
          onSubmit={(event) => void submitUpdate(event)}
        >
          <label htmlFor="profile-update-body">Notify subscribers</label>
          <textarea
            id="profile-update-body"
            value={body}
            onChange={(event) => {
              setBody(event.target.value);
              setSaved(false);
            }}
            maxLength={MAX_UPDATE_LENGTH}
            rows={2}
            placeholder="Share a short update with your subscribers…"
          />
          <div className="profile-update-form-footer">
            <span>
              {body.length}/{MAX_UPDATE_LENGTH}
            </span>
            <button
              className="button-primary"
              type="submit"
              disabled={
                saving || loadingMore || Boolean(deletingPostId) || !body.trim()
              }
            >
              {saving ? 'Posting…' : 'Post update'}
            </button>
          </div>
          <p className="profile-update-hint">
            Your update will appear here and notify your subscribers.
          </p>
          {saved && (
            <p className="profile-update-message" role="status">
              Update posted.
            </p>
          )}
        </form>
      )}
      <div className="profile-updates-feed">
        {postsLoading && posts.length === 0 ? (
          <UpdatesFeedSkeleton />
        ) : posts.length > 0 ? (
          <>
            <ul className="profile-update-list" aria-label="Profile updates">
              {posts.map((post) => (
                <li
                  className={`profile-update${post.id === targetPostId ? ' is-highlighted' : ''}`}
                  key={post.id}
                  id={`profile-update-${post.id}`}
                  tabIndex={post.id === targetPostId ? -1 : undefined}
                  ref={post.id === targetPostId ? targetRef : undefined}
                >
                  <p>
                    <MentionText body={post.body} />
                  </p>
                  <div className="profile-update-meta">
                    <time dateTime={post.created_at}>
                      {new Date(post.created_at).toLocaleString()}
                    </time>
                    {isOwnProfile && post.source === 'v2' && (
                      <button
                        className="profile-update-delete"
                        type="button"
                        disabled={Boolean(deletingPostId) || loadingMore}
                        onClick={() => void deletePost(post)}
                      >
                        {deletingPostId === post.id ? 'Deleting…' : 'Delete'}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {(hasMore || newHasMore) && (
              <div ref={loadMoreRef} className="profile-update-pagination">
                <button
                  className="profile-update-load-more"
                  type="button"
                  disabled={
                    postsLoading ||
                    loadingMore ||
                    saving ||
                    Boolean(deletingPostId)
                  }
                  onClick={() => void loadMorePosts()}
                >
                  {loadingMore
                    ? 'Loading…'
                    : pageFailed
                      ? 'Retry loading updates'
                      : 'Load older updates'}
                </button>
              </div>
            )}
          </>
        ) : (
          <p className="profile-updates-empty">
            {isOwnProfile
              ? 'You haven’t posted any updates yet.'
              : 'This creator hasn’t posted any updates yet.'}
          </p>
        )}
        {error && (
          <p
            className="profile-update-message profile-update-error"
            role="alert"
          >
            {error}
          </p>
        )}
        {active && targetPostId && !targetFound && (
          <p className="profile-update-message" role="status">
            {targetStatus?.id === targetPostId
              ? targetStatus.message
              : 'Finding the linked update…'}
          </p>
        )}
      </div>
    </section>
  );
}
