/**
 * The entries section. Contest entries.
 * @module pages/project-editor/Entries
 */

import { useState, useEffect } from 'react';
import ContestEntryModal from '../../components/ContestEntryModal';
import { Link } from 'react-router-dom';
import { useAuth } from '../../lib/AuthContext';
import ProjectSectionSkeleton from '../../components/ProjectSectionSkeleton';
import ProfileAvatar from '../../components/ProfileAvatar';
import { supabase } from '../../lib/supabase';

/**
 * @param {Object|Object[]} profiles
 * @returns {Object}
 * @function getProfile
 * @memberof module:pages/project-editor/Entries~
 */
function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

export default function Entries({ project, contestData }) {
  const { session } = useAuth();

  const [contestEntryData, setContestEntryData] = useState({
    hasLoaded: false,
    entries: [],
    error: '',
  });
  const [contestEntryRevision, setContestEntryRevision] = useState(0);
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [removingEntryId, setRemovingEntryId] = useState('');
  const [entryActionError, setEntryActionError] = useState('');
  const [competitors, setCompetitors] = useState([]);
  const [competitorSearch, setCompetitorSearch] = useState('');
  const [competitorSuggestions, setCompetitorSuggestions] = useState([]);
  const [competitorLoading, setCompetitorLoading] = useState(false);
  const [competitorError, setCompetitorError] = useState('');

  const entries = contestEntryData.hasLoaded ? contestEntryData.entries : [];
  const contestNow = Date.now();
  const contestIsActive =
    contestData.contest &&
    (!contestData.contest.start_date ||
      contestNow >= new Date(contestData.contest.start_date).getTime()) &&
    (!contestData.contest.end_date ||
      contestNow <= new Date(contestData.contest.end_date).getTime());
  const canRemoveEntries = project?.author_id === session?.user.id;

  useEffect(() => {
    const contestId = contestData.contest?.id;
    if (!contestId || !canRemoveEntries) return;

    // Load the competitors for this contest
    let active = true;
    setCompetitorLoading(true);
    async function loadCompetitors() {
      const { data, error } = await supabase
        .from('contest_competitors')
        .select('id,profile_id')
        .eq('contest_id', contestId);
      if (!active) return;
      if (error) {
        setCompetitorLoading(false);
        setCompetitorError(error.message);
        return;
      }

      // Get the profile details
      const profileIds = (data ?? []).map((item) => item.profile_id);
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id,username,avatar_url')
        .in('id', profileIds);
      if (!active) return;
      setCompetitorLoading(false);
      if (profilesError) {
        setCompetitorError(profilesError.message);
        return;
      }

      // Create a map to make lookup easier
      const profileById = new Map(
        (profiles ?? []).map((profile) => [profile.id, profile]),
      );
      setCompetitors(
        (data ?? []).map((item) => ({
          ...item,
          profiles: profileById.get(item.profile_id) ?? null,
        })),
      );
    }

    loadCompetitors();

    return () => {
      active = false;
    };
  }, [contestData.contest?.id, canRemoveEntries]);

  useEffect(() => {
    const query = competitorSearch.trim().replace(/^@/, '');
    if (!query) {
      setCompetitorSuggestions([]);
      return;
    }

    // Find names that match the query
    let active = true;
    const timer = window.setTimeout(async () => {
      setCompetitorError('');
      const pattern = query.replace(/[\\%_]/g, '\\$&');
      const { data, error } = await supabase
        .from('profiles')
        .select('id,username,avatar_url')
        .ilike('username', `${pattern}%`)
        .order('username')
        .limit(8);
      if (!active) return;
      if (error) {
        setCompetitorSuggestions([]);
        setCompetitorError(error.message);
        return;
      }
      const existingIds = new Set(competitors.map((item) => item.profile_id));
      setCompetitorSuggestions(
        (data ?? []).filter((profile) => !existingIds.has(profile.id)),
      );
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [competitorSearch, competitors]);

  // Add a competitor
  async function addCompetitor(profile) {
    const contestId = contestData.contest?.id;
    if (!contestId) return;

    setCompetitorError('');
    const { data, error } = await supabase
      .from('contest_competitors')
      .insert({
        id: crypto.randomUUID(),
        contest_id: contestId,
        profile_id: profile.id,
      })
      .select('id,profile_id')
      .maybeSingle();
    if (error) {
      setCompetitorError(error.message);
      return;
    }
    if (data) {
      setCompetitors((current) => [...current, { ...data, profiles: profile }]);
    }
    setCompetitorSuggestions((current) =>
      current.filter((item) => item.id !== profile.id),
    );
  }

  async function removeCompetitor(competitorId) {
    setCompetitorError('');
    const { error } = await supabase
      .from('contest_competitors')
      .delete()
      .eq('id', competitorId);
    if (error) {
      setCompetitorError(error.message);
      return;
    }
    setCompetitors((current) =>
      current.filter((item) => item.id !== competitorId),
    );
  }

  /**
   * Removes the user's entry from the current contest.
   * @param {string} entryId
   * @function removeContestEntry
   * @memberof module:pages/project-editor/ProjectLowerSection~
   * @returns {Promise<void>}
   */
  async function removeContestEntry(entryId) {
    if (removingEntryId) return;
    setRemovingEntryId(entryId);
    setEntryActionError('');
    const { error } = await supabase
      .from('contest_entries')
      .delete()
      .eq('id', entryId);
    setRemovingEntryId('');
    if (error) {
      setEntryActionError(error.message);
      return;
    }
    setContestEntryRevision((value) => value + 1);
  }

  useEffect(() => {
    const contest = contestData.hasLoaded ? contestData.contest : null;
    if (!project) return;
    if (!contest?.id) {
      setContestEntryData({ hasLoaded: false, entries: [], error: '' });
      return;
    }

    // Load the contest entries
    let active = true;
    supabase
      .from('contest_entries')
      .select(
        'id,contest_id,project_id,projects(id,title,author_id,thumbnail:code->>thumbnail,profiles(username))',
      )
      .eq('contest_id', contest.id)
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setContestEntryData({
          hasLoaded: true,
          entries: queryError ? [] : (data ?? []),
          error: queryError?.message ?? '',
        });
      })
      .catch((queryError) => {
        if (!active) return;
        setContestEntryData({
          hasLoaded: true,
          entries: [],
          error:
            queryError instanceof Error
              ? queryError.message
              : String(queryError),
        });
      });
    return () => {
      active = false;
    };
  }, [project?.id, contestData, contestEntryRevision]);

  return (
    <>
      <section className="project-spin-offs contest-entries-section">
        <div className="spin-offs-intro">
          {canRemoveEntries && (
            <div className="contest-competitor-manager">
              <div>
                <h2>Contest competitors</h2>
                <p>
                  Add competitors to restrict entry submissions. If there are no
                  competitors, anyone can submit an entry.
                </p>
              </div>
              {competitorError && (
                <p className="state-message state-error" role="alert">
                  {competitorError}
                </p>
              )}
              {competitorLoading ? (
                <p className="state-message">Loading competitors...</p>
              ) : (
                <>
                  <div className="contest-competitor-search-wrap">
                    <div className="contest-competitor-search">
                      <input
                        type="search"
                        value={competitorSearch}
                        onChange={(event) =>
                          setCompetitorSearch(event.target.value)
                        }
                        placeholder="Search usernames"
                        aria-label="Search usernames"
                      />
                    </div>
                    {competitorSuggestions.length > 0 && (
                      <div className="contest-competitor-suggestions">
                        {competitorSuggestions.map((profile) => (
                          <div key={profile.id}>
                            {profile.avatar_url ? (
                              <ProfileAvatar
                                avatarUrl={profile.avatar_url}
                                size="small"
                              />
                            ) : (
                              <span
                                className="contest-competitor-avatar"
                                aria-hidden="true"
                              >
                                {(profile.username || 'M')[0]}
                              </span>
                            )}
                            <span className="contest-competitor-username">
                              {profile.username || 'Member'}
                            </span>
                            <button
                              type="button"
                              className="button-primary"
                              onClick={() => addCompetitor(profile)}
                            >
                              Add
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {competitors.length > 0 && (
                    <div className="contest-competitor-tags">
                      {competitors.map((competitor) => (
                        <span
                          className="contest-competitor-tag"
                          key={competitor.id}
                        >
                          <ProfileAvatar
                            avatarUrl={
                              getProfile(competitor.profiles)?.avatar_url
                            }
                            size="small"
                          />
                          <span>
                            {getProfile(competitor.profiles)?.username ||
                              'Member'}
                          </span>
                          <button
                            type="button"
                            className=""
                            onClick={() => removeCompetitor(competitor.id)}
                            aria-label={`Remove ${getProfile(competitor.profiles)?.username || 'competitor'}`}
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          <p>Programs submitted to this contest.</p>
          {session && contestIsActive ? (
            <button
              className="button-primary"
              type="button"
              onClick={() => setEntryModalOpen(true)}
            >
              Submit entry
            </button>
          ) : (
            <p className="state-message">
              {!session
                ? 'Sign in to submit an entry.'
                : contestData.contest?.start_date &&
                    contestNow <
                      new Date(contestData.contest?.start_date).getTime()
                  ? 'This contest is not open for entries yet.'
                  : 'This contest is no longer accepting entries.'}
            </p>
          )}
        </div>
        {entryActionError && (
          <p className="state-message state-error" role="alert">
            {entryActionError}
          </p>
        )}

        {session && (
          <>
            <div className="spin-offs-heading">
              <h2>Your entries</h2>
              <span>
                {entries?.filter(
                  (entry) => entry.projects?.author_id === session.user.id,
                ).length ?? 0}
              </span>
            </div>
            {entries?.filter(
              (entry) => entry.projects?.author_id === session.user.id,
            ).length === 0 && (
              <p className="state-message">
                You have not submitted a program to this contest.
              </p>
            )}
            {entries?.filter(
              (entry) => entry.projects?.author_id === session.user.id,
            ).length > 0 && (
              <div className="project-grid" aria-label="Your contest entries">
                {entries
                  .filter(
                    (entry) => entry.projects?.author_id === session.user.id,
                  )
                  .map((entry) => (
                    <article className="project-card" key={`your-${entry.id}`}>
                      <Link
                        className="project-card-preview"
                        to={`/project/${entry.projects.id}`}
                      >
                        {entry.projects.thumbnail && (
                          <img
                            src={entry.projects.thumbnail}
                            alt=""
                            loading="lazy"
                          />
                        )}
                      </Link>
                      <div className="project-card-details">
                        <h3>
                          <Link to={`/project/${entry.projects.id}`}>
                            {entry.projects.title}
                          </Link>
                        </h3>
                        <button
                          className="button-secondary contest-remove-entry"
                          type="button"
                          disabled={removingEntryId === entry.id}
                          onClick={() => removeContestEntry(entry.id)}
                        >
                          {removingEntryId === entry.id
                            ? 'Removing...'
                            : 'Remove from contest'}
                        </button>
                      </div>
                    </article>
                  ))}
              </div>
            )}
          </>
        )}
        <div className="spin-offs-heading">
          <h2>All entries</h2>
          <span>{entries?.length ?? 0}</span>
        </div>
        {!contestEntryData.hasLoaded && (
          <ProjectSectionSkeleton cards label="Loading entries" />
        )}
        {contestEntryData.hasLoaded && contestEntryData.error && (
          <p className="state-message state-error" role="alert">
            {contestEntryData.error}
          </p>
        )}
        {contestEntryData.hasLoaded &&
          !contestEntryData.error &&
          entries.length === 0 && (
            <p className="state-message">No entries yet.</p>
          )}
        {contestEntryData.hasLoaded &&
          !contestEntryData.error &&
          entries.length > 0 && (
            <div className="project-grid">
              {entries.map((entry) => {
                const entryProject = entry.projects;
                if (!entryProject) return null;
                const author = getProfile(entryProject.profiles);
                return (
                  <article className="project-card" key={entry.id}>
                    <Link
                      className="project-card-preview"
                      to={`/project/${entryProject.id}`}
                      aria-label={entryProject.title}
                    >
                      {entryProject.thumbnail && (
                        <img
                          src={entryProject.thumbnail}
                          alt=""
                          loading="lazy"
                        />
                      )}
                    </Link>
                    <div className="project-card-details">
                      <h3>
                        <Link to={`/project/${entryProject.id}`}>
                          {entryProject.title}
                        </Link>
                      </h3>
                      <Link
                        className="project-card-author"
                        to={`/profile/${entryProject.author_id}`}
                      >
                        {author?.username || 'Member'}
                      </Link>
                      {canRemoveEntries && (
                        <button
                          className="button-secondary contest-remove-entry"
                          type="button"
                          disabled={removingEntryId === entry.id}
                          onClick={() => removeContestEntry(entry.id)}
                        >
                          {removingEntryId === entry.id
                            ? 'Removing...'
                            : 'Remove from contest'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
      </section>
      {entryModalOpen && contestData.hasLoaded && (
        <ContestEntryModal
          contest={contestData.contest}
          entries={entries}
          session={session}
          open={entryModalOpen}
          onClose={() => setEntryModalOpen(false)}
          refreshEntries={() => setContestEntryRevision((value) => value + 1)}
        />
      )}
    </>
  );
}
