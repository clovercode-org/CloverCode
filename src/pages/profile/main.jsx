/**
 * The profile page used by the router.
 * @module pages/profile/main
 */
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../lib/AuthContext';
import { supabase } from '../../lib/supabase';
import handleSubscribe from './subscribe';

import ProfileHero from './ProfileHero';
import ProfileSkeleton from '../../components/ProfileSkeleton';
import ProfileProjectsSkeleton from '../../components/ProfileProjectsSkeleton';
import ProfileProjects from './ProfileProjects';
import ProfileUpdates from './ProfileUpdates';
import ProfileUpdatesSkeleton from './ProfileUpdatesSkeleton';

import loadProfile from '../../lib/load-profile.ts';

/**
 * Loads a profile in sections and shows each as it arrives.
 * @function Profile
 * @memberof module:pages/profile/main~
 */
export default function Profile({ id }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const targetPostId = searchParams.get('post') || '';
  const selectContent = (value) =>
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('view', value);
      return next;
    });
  const { session, loading: authLoading, profileRevision } = useAuth();
  const ownsProfile = Boolean(session?.user.id && session.user.id === id);
  const contentTab =
    searchParams.get('view') === 'updates' ||
    (targetPostId && !searchParams.has('view'))
      ? 'updates'
      : ownsProfile && searchParams.get('view') === 'starred'
        ? 'starred'
        : 'programs';
  const sessionRef = useRef(session);
  const [profile, setProfile] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [subscribers, setSubscribers] = useState(null);
  const [subscribed, setSubscribed] = useState(false);
  const [error, setError] = useState('');
  const [loadedId, setLoadedId] = useState();
  const [starredProjects, setStarredProjects] = useState([]);
  const [contributingProjects, setContributingProjects] = useState([]);
  const loadKey = `${id}:${session?.user.id ?? 'guest'}`;
  const [sortState, setSortState] = useState(null);
  const selectedSort =
    sortState?.key === loadKey
      ? sortState.value
      : ownsProfile
        ? 'recent'
        : 'top';
  const projectSort =
    (contentTab === 'starred' || !ownsProfile) &&
    !['recent', 'top'].includes(selectedSort)
      ? 'recent'
      : selectedSort;
  const setProjectSort = (value) => setSortState({ key: loadKey, value });
  const section =
    contentTab === 'starred'
      ? 'starred'
      : projectSort === 'contributing'
        ? 'contributing'
        : 'projects';
  const projectsReady = profile?.loadedSections?.[section];

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    const controller = new AbortController();

    /**
     * Copies loaded data into state.
     * @param {Object} profileData
     * @function update
     * @memberof module:pages/profile/main~
     */
    const update = (profileData) => {
      if (!active) return;

      setLoading(false);
      setLoadedId(loadKey);
      setError('');
      setProfile(profileData);
      setProjects(profileData.projectData ?? []);
      setSubscribers(profileData.subscribers ?? null);
      setSubscribed(profileData.subscribed ?? false);
      setStarredProjects(profileData.favoriteProjects ?? []);
      setContributingProjects(profileData.contributingProjects ?? []);
    };

    loadProfile(id, sessionRef.current, supabase, {
      onUpdate: update,
      signal: controller.signal,
    })
      .then(update)
      .catch((e) => {
        if (!active) return;

        setError(
          Array.isArray(e?.errors)
            ? e.errors.join(' ')
            : e instanceof Error
              ? e.message
              : 'Could not load profile.',
        );
        setLoading(false);
        setLoadedId(loadKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, authLoading, loadKey, profileRevision]);

  /**
   * Subscribes the viewer to this profile.
   * @function subscribeToProfile
   * @memberof module:pages/profile/main~
   */
  const subscribeToProfile = () =>
    handleSubscribe(session, profile, supabase, setSubscribers, setSubscribed);

  if (authLoading || loading || loadedId !== loadKey) {
    return <ProfileSkeleton />;
  }
  if (error || !profile) {
    return (
      <main className="profile-page">
        <p className="state-message state-error" role="alert">
          {error || 'This profile could not be found.'}
        </p>
      </main>
    );
  }

  const isOwnProfile = session?.user.id === profile.id;
  const contentTabs = [
    ['programs', 'Programs'],
    ...(isOwnProfile ? [['starred', 'Starred']] : []),
    ['updates', isOwnProfile ? 'Your Updates' : 'Creator Updates'],
  ];

  const [visibleProjects, emptyProjectMessage] = (() => {
    if (contentTab === 'starred')
      return [starredProjects, 'No starred programs.'];
    if (isOwnProfile && projectSort === 'unpublished')
      return [
        projects.filter((project) => !project.is_published),
        'No unpublished programs.',
      ];
    if (isOwnProfile && projectSort === 'contributing')
      return [
        contributingProjects.map((project) => ({
          ...project,
          contributing: true,
        })),
        'Not contributing to any programs.',
      ];
    const all = new Map(
      [
        ...projects,
        ...contributingProjects.map((project) => ({
          ...project,
          contributing: true,
        })),
      ].map((project) => [project.id, project]),
    );
    return [[...all.values()], 'No programs.'];
  })();
  const sortedProjects = [...visibleProjects].sort((a, b) => {
    const recent =
      (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0);
    return projectSort === 'top'
      ? (b.vote_count ?? 0) - (a.vote_count ?? 0) || recent
      : recent;
  });

  return (
    <main className="profile-page">
      <section className="profile-wrapper">
        <div className="profile-overview">
          <ProfileHero
            data={{
              session,
              profile,
              isOwnProfile,
              subscribers,
              subscribed,
              subscribeToProfile,
            }}
          />
        </div>
        <div className="profile-content-heading">
          <div
            className="profile-project-sort profile-section-switch"
            style={{
              '--profile-tab-count': contentTabs.length,
              '--profile-tab-index': contentTabs.findIndex(
                ([value]) => value === contentTab,
              ),
            }}
            role="tablist"
            aria-label="Profile content"
          >
            {contentTabs.map(([value, label], index) => (
              <button
                key={value}
                id={`profile-content-tab-${value}`}
                type="button"
                role="tab"
                aria-selected={contentTab === value}
                aria-controls={`profile-content-${value === 'starred' ? 'programs' : value}`}
                tabIndex={contentTab === value ? 0 : -1}
                onClick={() => selectContent(value)}
                onKeyDown={(event) => {
                  if (
                    !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(
                      event.key,
                    )
                  )
                    return;
                  event.preventDefault();
                  const nextIndex =
                    event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? contentTabs.length - 1
                        : (index +
                            (event.key === 'ArrowRight' ? 1 : -1) +
                            contentTabs.length) %
                          contentTabs.length;
                  const next = contentTabs[nextIndex][0];
                  selectContent(next);
                  document
                    .getElementById(`profile-content-tab-${next}`)
                    ?.focus();
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {contentTab !== 'updates' && (
            <select
              className="profile-program-sort"
              aria-label="Sort profile programs"
              value={projectSort}
              onChange={(event) => setProjectSort(event.target.value)}
            >
              <option value="recent">Recent</option>
              <option value="top">Top</option>
              {isOwnProfile && contentTab === 'programs' && (
                <>
                  <option value="unpublished">Unpublished</option>
                  <option value="contributing">Contributing</option>
                </>
              )}
            </select>
          )}
        </div>
        <section
          className="profile-projects"
          id="profile-content-programs"
          role="tabpanel"
          aria-labelledby={`profile-content-tab-${contentTab === 'starred' ? 'starred' : 'programs'}`}
          hidden={contentTab === 'updates'}
        >
          {!projectsReady ? (
            <ProfileProjectsSkeleton />
          ) : profile.loadErrors?.[section] && visibleProjects.length === 0 ? (
            <p className="state-message state-error" role="alert">
              {profile.loadErrors[section]}
            </p>
          ) : (
            <ProfileProjects
              data={{
                visibleProjects: sortedProjects,
                emptyProjectMessage,
                session,
                profile,
                subscribeToProfile,
              }}
            />
          )}
        </section>
        <div
          className="profile-creator-updates"
          id="profile-content-updates"
          role="tabpanel"
          aria-labelledby="profile-content-tab-updates"
          hidden={contentTab !== 'updates'}
        >
          {!profile.loadedSections?.posts ? (
            <ProfileUpdatesSkeleton isOwnProfile={isOwnProfile} />
          ) : (
            <ProfileUpdates
              key={profile.id}
              profile={profile}
              initialPosts={profile.profilePosts}
              initialHasMore={profile.profilePostsHasMore}
              isOwnProfile={isOwnProfile}
              initialError={profile.loadErrors?.posts}
              active={contentTab === 'updates'}
              targetPostId={targetPostId}
              targetSource={searchParams.get('source') || ''}
            />
          )}
        </div>
      </section>
    </main>
  );
}
