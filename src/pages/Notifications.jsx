/**
 * Notifications panel.
 * @module pages/Notifications
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ProfileAvatar from '../components/ProfileAvatar';
import { useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { contentId, contentRequest } from '../lib/content-api';
import {
  loadNotificationSources,
  markUnreadNotificationSources,
} from '../lib/notification-compat';
import ModMessage from '../components/ModMessage';
import timeAgo from '../lib/timeAgo';
import { projectDiscussionLink } from '../lib/discussionLinks';
import NotificationsLoading from '../components/NotificationsLoading';

const NOTIFICATION_PAGE_SIZE = 20;

/**
 * Lists notifications from both stores.
 * @function Notifications
 * @memberof module:pages/Notifications~
 */
export default function Notifications() {
  const { session, loading: authLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [acceptedProjectIds, setAcceptedProjectIds] = useState([]);
  const [respondingNotificationId, setRespondingNotificationId] = useState('');
  const [error, setError] = useState('');
  const [loadedForUser, setLoadedForUser] = useState(null);
  const [modMessage, setModMessage] = useState({});
  const [modMessageOpen, setModMessageOpen] = useState(false);
  const userId = session?.user.id;
  const panelRef = useRef(null);
  const listRef = useRef(null);
  const moreRef = useRef(null);
  const [pageRequest, setPageRequest] = useState(null);
  const visibleLimit =
    pageRequest?.userId === userId ? pageRequest.limit : NOTIFICATION_PAGE_SIZE;
  const pageAttempt = pageRequest?.userId === userId ? pageRequest.attempt : 0;
  const [pageResult, setPageResult] = useState(null);
  const loadingPage =
    loadedForUser !== userId ||
    pageResult?.userId !== userId ||
    pageResult.limit !== visibleLimit ||
    pageResult.attempt !== pageAttempt;
  const hasMore = pageResult?.userId === userId && pageResult.hasMore;
  const loadMore = useCallback(() => {
    if (loadingPage || !hasMore) return;
    setPageRequest({
      userId,
      limit: pageResult.failed
        ? visibleLimit
        : visibleLimit + NOTIFICATION_PAGE_SIZE,
      attempt: pageAttempt + 1,
    });
  }, [loadingPage, hasMore, userId, pageResult, visibleLimit, pageAttempt]);

  useEffect(() => {
    if (
      loadingPage ||
      !hasMore ||
      pageResult?.failed ||
      !moreRef.current ||
      !listRef.current ||
      typeof IntersectionObserver === 'undefined'
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { root: listRef.current, rootMargin: '150px' },
    );
    observer.observe(moreRef.current);
    return () => observer.disconnect();
  }, [loadingPage, hasMore, pageResult, loadMore]);
  /**
   * Returns to the page behind the panel.
   * @function closeNotifications
   * @memberof module:pages/Notifications~
   */
  const closeNotifications = useCallback(() => {
    if (modMessageOpen) return;
    const background = location.state?.backgroundLocation;
    navigate(
      background
        ? `${background.pathname}${background.search || ''}${background.hash || ''}`
        : '/browse',
      { replace: true },
    );
  }, [location.state?.backgroundLocation, navigate, modMessageOpen]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') closeNotifications();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeNotifications]);
  useEffect(() => {
    /**
     * Closes the panel on an outside click.
     * @param {PointerEvent} event
     * @function handlePointerDown
     * @memberof module:pages/Notifications~
     */
    function handlePointerDown(event) {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        closeNotifications();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [closeNotifications]);
  useEffect(() => {
    let active = true;
    let inFlight = false;
    const controller = new AbortController();
    if (authLoading || !userId)
      return () => {
        active = false;
      };

    /**
     * Loads and merges notifications.
     * @function loadNotifications
     * @memberof module:pages/Notifications~
     */
    async function loadNotifications() {
      if (inFlight) return;
      inFlight = true;
      try {
        let freshHasMore = false;
        let legacyHasMore = false;
        const loadFreshPage = async () => {
          const items = [];
          const seen = new Set();
          let cursor = null;
          do {
            const query = new URLSearchParams({
              limit: String(NOTIFICATION_PAGE_SIZE),
            });
            if (cursor) query.set('cursor', cursor);
            const page = await contentRequest(
              `/api/v2/me/notifications?${query}`,
              { session, signal: controller.signal },
            );
            items.push(...page.items);
            cursor = page.nextCursor;
            if (cursor && seen.has(cursor))
              throw new Error('Notification paging did not advance.');
            seen.add(cursor);
          } while (cursor && items.length < visibleLimit);
          freshHasMore = Boolean(cursor);
          return items;
        };
        const legacyCombined = Promise.all([
          supabase
            .from('project_notifications')
            .select(
              'id,actor_id,project_id,comment_id,profile_post_id,notification_type,created_at,read_at',
            )
            .eq('recipient_id', userId)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(0, visibleLimit - 1)
            .abortSignal(controller.signal),
          supabase
            .from('mod_notifications')
            .select('*')
            .eq('recipient_id', userId)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(0, visibleLimit - 1)
            .abortSignal(controller.signal),
        ]).then(([projectNotifs, modNotifs]) => {
          legacyHasMore =
            projectNotifs.data?.length === visibleLimit ||
            modNotifs.data?.length === visibleLimit;
          return {
            data: [
              ...(projectNotifs.data ?? []),
              ...(modNotifs.data ?? []).map((notif) => ({
                ...notif,
                actor_id: notif.mod_id,
                notification_type: 'mod_message',
              })),
            ],
            error: projectNotifs.error ?? modNotifs.error,
          };
        });
        const {
          legacy: data,
          fresh,
          warning,
        } = await loadNotificationSources(legacyCombined, loadFreshPage());

        const rows = [
          ...(data ?? []).map((row) => ({ ...row, source: 'legacy' })),
          ...fresh.map((row) => ({
            id: row.id,
            actor_id: row.actorId,
            project_id: row.projectId,
            comment_id: row.commentId,
            profile_post_id: row.profilePostId,
            notification_type: row.notificationType,
            created_at: row.createdAt,
            read_at: row.readAt,
            commentExcerpt: row.commentExcerpt,
            commentCategory: row.commentCategory,
            profilePostExcerpt: row.profilePostExcerpt,
            source: 'v2',
          })),
        ].sort(
          (a, b) =>
            b.created_at.localeCompare(a.created_at) ||
            b.id.localeCompare(a.id),
        );
        const moreAvailable =
          legacyHasMore || freshHasMore || rows.length > visibleLimit;
        rows.splice(visibleLimit);
        const actorIds = [...new Set(rows.map((item) => item.actor_id))];
        const projectIds = [
          ...new Set(rows.map((item) => item.project_id).filter(Boolean)),
        ];
        const commentIds = [
          ...new Set(
            rows
              .filter((item) => item.source === 'legacy')
              .map((item) => item.comment_id)
              .filter(Boolean),
          ),
        ];
        const profilePostIds = [
          ...new Set(
            rows
              .filter((item) => item.source === 'legacy')
              .map((item) => item.profile_post_id)
              .filter(Boolean),
          ),
        ];
        const [
          actorsResult,
          projectsResult,
          commentsResult,
          profilePostsResult,
        ] = await Promise.all([
          actorIds.length
            ? supabase
                .from('profiles')
                .select('id,username,avatar_url')
                .in('id', actorIds)
            : Promise.resolve({ data: [], error: null }),
          projectIds.length
            ? supabase.from('projects').select('id,title').in('id', projectIds)
            : Promise.resolve({ data: [], error: null }),
          commentIds.length
            ? supabase
                .from('project_comments')
                .select('id,body,category')
                .in('id', commentIds)
            : Promise.resolve({ data: [], error: null }),
          profilePostIds.length
            ? supabase
                .from('profile_posts')
                .select('id,body')
                .in('id', profilePostIds)
            : Promise.resolve({ data: [], error: null }),
        ]);
        const detailError =
          actorsResult.error ||
          projectsResult.error ||
          commentsResult.error ||
          profilePostsResult.error;
        if (detailError) throw new Error(detailError.message);

        const inviteProjectIds = [
          ...new Set(
            rows
              .filter((item) => item.notification_type === 'contributor_invite')
              .map((item) => item.project_id),
          ),
        ];
        let acceptedIds = [];
        if (inviteProjectIds.length > 0) {
          const { data: memberships, error: membershipError } = await supabase
            .from('project_contributors')
            .select('project_id')
            .eq('user_id', userId)
            .in('project_id', inviteProjectIds);
          if (membershipError) throw new Error(membershipError.message);
          acceptedIds = (memberships ?? []).map(
            (membership) => membership.project_id,
          );
        }

        const actors = new Map(
          (actorsResult.data ?? []).map((profile) => [profile.id, profile]),
        );
        const projects = new Map(
          (projectsResult.data ?? []).map((project) => [project.id, project]),
        );
        const comments = new Map(
          (commentsResult.data ?? []).map((comment) => [comment.id, comment]),
        );
        const profilePosts = new Map(
          (profilePostsResult.data ?? []).map((post) => [post.id, post]),
        );
        const enriched = rows.map((item) => ({
          ...item,
          actor: actors.get(item.actor_id),
          project: projects.get(item.project_id),
          comment:
            item.source === 'v2'
              ? { body: item.commentExcerpt, category: item.commentCategory }
              : comments.get(item.comment_id),
          profilePost:
            item.source === 'v2'
              ? { body: item.profilePostExcerpt }
              : profilePosts.get(item.profile_post_id),
        }));

        if (!active) return;
        setNotifications((current) => {
          if (!warning) return enriched;
          const merged = new Map(
            current.map((item) => [`${item.source}:${item.id}`, item]),
          );
          for (const item of enriched)
            merged.set(`${item.source}:${item.id}`, item);
          return [...merged.values()]
            .sort(
              (a, b) =>
                b.created_at.localeCompare(a.created_at) ||
                b.id.localeCompare(a.id),
            )
            .slice(0, visibleLimit);
        });
        setAcceptedProjectIds((current) =>
          warning ? [...new Set([...current, ...acceptedIds])] : acceptedIds,
        );
        setError(warning);
        setLoadedForUser(userId);
        setPageResult({
          userId,
          limit: visibleLimit,
          attempt: pageAttempt,
          hasMore: moreAvailable || Boolean(warning),
          failed: Boolean(warning),
        });
      } catch (queryError) {
        if (!active) return;
        setError(
          queryError instanceof Error ? queryError.message : String(queryError),
        );
        setLoadedForUser(userId);
        setPageResult({
          userId,
          limit: visibleLimit,
          attempt: pageAttempt,
          hasMore: true,
          failed: true,
        });
      } finally {
        inFlight = false;
      }
    }

    loadNotifications();
    const intervalId = window.setInterval(loadNotifications, 30000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [authLoading, userId, session, visibleLimit, pageAttempt]);

  /**
   * Marks a notification read and opens its page in a new tab.
   * @param {Object} notification
   * @function openNotification
   * @memberof module:pages/Notifications~
   */
  async function openNotification(notification) {
    /**
     * @param {string} id Path inside the app.
     * @function openPage
     * @memberof module:pages/Notifications~
     */
    function openPage(id) {
      window.open(
        import.meta.env.BASE_URL + id,
        '_blank',
        'noopener,noreferrer',
      );
    }

    if (notification.notification_type === 'contributor_invite') {
      openPage(`project/${notification.project_id}`);
      return;
    }

    // Open from the user's click, before awaiting writes (also avoids popup blockers).
    if (notification.notification_type === 'mod_message') {
      setModMessage(notification);
      setModMessageOpen(true);
    } else if (notification.notification_type === 'profile_post') {
      const query = new URLSearchParams({ view: 'updates' });
      if (notification.profile_post_id) {
        query.set('post', notification.profile_post_id);
        query.set('source', notification.source === 'v2' ? 'v2' : 'legacy');
      }
      openPage(`profile/${notification.actor_id}?${query}`);
    } else {
      openPage(
        projectDiscussionLink(
          notification.project_id,
          notification.comment_id,
          notification.comment?.category || notification.commentCategory,
        ).slice(1),
      );
    }

    if (!notification.read_at) {
      try {
        const readAt = new Date().toISOString();
        if (notification.source === 'v2') {
          await contentRequest(
            `/api/v2/me/notifications/${contentId(notification.id)}/read`,
            {
              method: 'PUT',
              session,
            },
          );
        } else {
          if (notification.notification_type === 'mod_message') {
            const { error: updateError } = await supabase
              .from('mod_notifications')
              .update({ read_at: readAt })
              .eq('id', notification.id)
              .eq('recipient_id', userId);
            if (updateError) throw new Error(updateError.message);
          } else {
            const { error: updateError } = await supabase
              .from('project_notifications')
              .update({ read_at: readAt })
              .eq('id', notification.id)
              .eq('recipient_id', userId);
            if (updateError) throw new Error(updateError.message);
          }
        }
        setNotifications((items) =>
          items.map((item) =>
            item.id === notification.id ? { ...item, read_at: readAt } : item,
          ),
        );
      } catch (updateError) {
        setError(
          `Couldn’t mark notification as read: ${updateError instanceof Error ? updateError.message : String(updateError)}`,
        );
      }
    }
  }

  /**
   * Accepts or declines a contributor invite.
   * @param {Object} notification
   * @param {boolean} accept
   * @function respondToInvite
   * @memberof module:pages/Notifications~
   */
  async function respondToInvite(notification, accept) {
    if (respondingNotificationId) return;
    setRespondingNotificationId(notification.id);
    setError('');

    try {
      if (notification.source === 'v2') {
        await contentRequest(
          `/api/v2/me/invitations/${contentId(notification.id)}/respond`,
          {
            method: 'POST',
            session,
            body: { accept },
          },
        );
      } else {
        if (accept) {
          const { error: insertError } = await supabase
            .from('project_contributors')
            .insert({ project_id: notification.project_id, user_id: userId });
          if (insertError && insertError.code !== '23505')
            throw new Error(insertError.message);
        }
        const { error: readError } = await supabase
          .from('project_notifications')
          .update({ read_at: new Date().toISOString() })
          .eq('id', notification.id)
          .eq('recipient_id', userId);
        if (readError) throw new Error(readError.message);
      }
      if (accept)
        setAcceptedProjectIds((items) => [
          ...new Set([...items, notification.project_id]),
        ]);
      const readAt = new Date().toISOString();
      setNotifications((items) =>
        items.map((item) =>
          item.id === notification.id ? { ...item, read_at: readAt } : item,
        ),
      );
    } catch (responseError) {
      setError(
        responseError instanceof Error
          ? responseError.message
          : String(responseError),
      );
    } finally {
      setRespondingNotificationId('');
    }
  }

  if (authLoading || (session && loadedForUser !== userId)) {
    return (
      <div ref={panelRef}>
        <NotificationsLoading onClose={closeNotifications} />
      </div>
    );
  }
  if (!session) {
    return (
      <main className="notifications-page" ref={panelRef}>
        <section className="notifications-card notifications-empty">
          <header className="notifications-heading">
            <button
              className="notifications-back"
              aria-label="Go back"
              onClick={closeNotifications}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="m15 5-7 7 7 7M8 12h12" />
              </svg>
            </button>
            <h1>Notifications</h1>
            <span />
          </header>
          <p>Sign in to view your notifications.</p>
          <button className="button-primary" onClick={() => navigate('/login')}>
            Log in
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="notifications-page" ref={panelRef}>
      <section className="notifications-card">
        <header className="notifications-heading">
          <button
            className="notifications-back"
            aria-label="Go back"
            onClick={closeNotifications}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="m15 5-7 7 7 7M8 12h12" />
            </svg>
          </button>
          <h1>Notifications</h1>
          {notifications.some(
            (item) =>
              !item.read_at && item.notification_type !== 'contributor_invite',
          ) ? (
            <button
              className="notifications-mark-all"
              onClick={async () => {
                try {
                  const readAt = new Date().toISOString();
                  const legacyUnreadNotifications = () =>
                    Promise.all([
                      supabase
                        .from('project_notifications')
                        .update({ read_at: readAt })
                        .eq('recipient_id', userId)
                        .neq('notification_type', 'contributor_invite')
                        .is('read_at', null),
                      supabase
                        .from('mod_notifications')
                        .update({ read_at: readAt })
                        .eq('recipient_id', userId)
                        .is('read_at', null),
                    ]);
                  await markUnreadNotificationSources(
                    notifications,
                    async () => {
                      const markUnread = await legacyUnreadNotifications();
                      const errors = markUnread
                        .map((res) => res.error)
                        .filter(Boolean);
                      if (errors.length > 0) {
                        errors.forEach((error) => console.error(error));
                      }
                    },
                    () =>
                      contentRequest('/api/v2/me/notifications/mark-read', {
                        method: 'POST',
                        session,
                        body: { excludeInvites: true },
                      }),
                    (source) =>
                      setNotifications((items) =>
                        items.map((item) =>
                          item.source === source &&
                          item.notification_type !== 'contributor_invite'
                            ? { ...item, read_at: item.read_at || readAt }
                            : item,
                        ),
                      ),
                  );
                } catch (updateError) {
                  setError(
                    `Couldn’t mark notifications as read: ${updateError instanceof Error ? updateError.message : String(updateError)}`,
                  );
                }
              }}
            >
              Mark all read
            </button>
          ) : (
            <span />
          )}
        </header>
        {error && (
          <p className="discussion-error" role="alert">
            {error}
          </p>
        )}
        {notifications.length === 0 && !error ? (
          <p className="notifications-empty">You’re all caught up.</p>
        ) : (
          <ul className="notification-list" ref={listRef}>
            {notifications.map((notification) => {
              const isModerator =
                notification.notification_type === 'mod_message';
              const actor = notification.actor;
              const project = notification.project;
              const comment = notification.comment;
              const profilePost = notification.profilePost;
              const isProfilePost =
                notification.notification_type === 'profile_post';
              const action = isModerator
                ? 'left you a message'
                : notification.notification_type === 'contributor_invite'
                  ? 'invited you to collaborate on'
                  : isProfilePost
                    ? 'posted an update on their profile'
                    : notification.notification_type === 'new_program'
                      ? 'published'
                      : notification.notification_type === 'mention'
                        ? 'mentioned you in a discussion on'
                        : notification.notification_type === 'reply'
                          ? 'replied in a discussion on'
                          : comment?.category === 'questions'
                            ? 'asked a question on'
                            : comment?.category === 'help'
                              ? 'posted a help request on'
                              : 'commented on';

              return (
                <li
                  className={`notification-item${notification.read_at ? '' : ' is-unread'}`}
                  key={`${notification.source}:${notification.id}`}
                >
                  <button
                    className="notification-open"
                    onClick={() => void openNotification(notification)}
                  >
                    <ProfileAvatar avatarUrl={actor?.avatar_url} size="small" />
                    <span className="notification-copy">
                      <span>
                        <strong>
                          {isModerator ? 'A moderator ' : ''}
                          {actor?.username || 'A member'}
                        </strong>{' '}
                        {action}
                        {!isProfilePost && (
                          <>
                            {' '}
                            <strong>
                              {project?.title ||
                                (isModerator ? '' : 'a program')}
                            </strong>
                          </>
                        )}
                      </span>
                      {(profilePost?.body || comment?.body) && (
                        <span className="notification-excerpt">
                          {profilePost?.body || comment?.body}
                        </span>
                      )}
                      <time dateTime={notification.created_at}>
                        {timeAgo(notification.created_at)}
                      </time>
                    </span>
                    {!notification.read_at && (
                      <span
                        className="notification-unread-dot"
                        aria-label="Unread"
                      />
                    )}
                  </button>
                  {notification.notification_type === 'contributor_invite' && (
                    <div className="notification-invite-actions">
                      {!notification.read_at ? (
                        <>
                          <button
                            type="button"
                            className="button-primary"
                            disabled={
                              respondingNotificationId === notification.id
                            }
                            onClick={() =>
                              void respondToInvite(notification, true)
                            }
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            className="button-secondary"
                            disabled={
                              respondingNotificationId === notification.id
                            }
                            onClick={() =>
                              void respondToInvite(notification, false)
                            }
                          >
                            Deny
                          </button>
                        </>
                      ) : (
                        <span className="notification-invite-status">
                          {acceptedProjectIds.includes(notification.project_id)
                            ? 'Accepted'
                            : 'Denied'}
                        </span>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
            {(hasMore || loadingPage) && (
              <li className="notification-pagination" ref={moreRef}>
                <button type="button" onClick={loadMore} disabled={loadingPage}>
                  {loadingPage
                    ? 'Loading notifications…'
                    : pageResult?.failed
                      ? 'Retry loading notifications'
                      : 'Load older notifications'}
                </button>
              </li>
            )}
          </ul>
        )}
      </section>
      {modMessageOpen && (
        <ModMessage
          message={modMessage}
          setModMessageOpen={setModMessageOpen}
        />
      )}
    </main>
  );
}
