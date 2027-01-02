/**
 * A project page: editor, discussion, spin-offs, contributors and settings.
 * @module pages/Project
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { getPublishedProjectCode } from '../lib/project-storage';
import { loadProject, ProjectNotFoundError } from '../lib/loadProject';
import NotFound from './NotFound';
import CloverLoading from '../components/CloverLoading';
import { useProfileStatus } from '../App';
import ProjectLowerSection from '../components/LazyProjectLowerSection';
import '../styles/project-skeleton.css';

// Comments, documentation and other tabs download after the program, so they never hold it up.

/**
 * Checks that a loaded row has a usable code format.
 * @param {*} value
 * @returns {boolean}
 * @function isProjectRecord
 * @memberof module:pages/Project~
 */
function isProjectRecord(value) {
  if (!value || typeof value !== 'object') return false;
  const project = value;
  if (typeof project.id !== 'string' || typeof project.title !== 'string')
    return false;
  if (
    typeof project.author_id !== 'string' ||
    typeof project.is_published !== 'boolean'
  )
    return false;
  if (!project.code || typeof project.code !== 'object') return false;
  const code = project.code;
  if (code.format === 'pjs') return typeof code.source === 'string';
  if (code.format === 'single') return typeof code.source === 'string';
  if (code.format === 'multifile') {
    return (
      Array.isArray(code.files) &&
      code.files.length > 0 &&
      code.files.every(
        (file) =>
          file &&
          typeof file.name === 'string' &&
          typeof file.content === 'string',
      )
    );
  }
  return (
    typeof code.html === 'string' &&
    typeof code.css === 'string' &&
    typeof code.js === 'string'
  );
}

/**
 * The project page.
 * @function Project
 * @memberof module:pages/Project~
 */
export default function Project() {
  const { id } = useParams();
  const { session, loading: authLoading } = useAuth();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadedFor, setLoadedFor] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const profilesLoadedFor = useRef(new Set());
  const [loadRevision, setLoadRevision] = useState(0);
  const [error, setError] = useState('');
  const [projectTab, setProjectTab] = useState('documentation');
  const [documentationSection, setDocumentationSection] = useState();
  const [projectActionError, setProjectActionError] = useState('');
  const helpRequestCallbackRef = useRef(null); // helpRequestCallbackRef.current is called when the "Request Help" button is pressed.
  const [contestData, setContestData] = useState({
    hasLoaded: false,
    contest: null,
    error: '',
  });

  const profile = useProfileStatus(session?.user?.id);

  // Load project
  useEffect(() => {
    if (authLoading) return;
    let active = true;

    /**
     * Loads the project, showing not found where appropriate.
     * @function fetchProject
     * @memberof module:pages/Project~
     */
    async function fetchProject() {
      setLoading(true);
      setError('');
      setNotFound(false);
      setProject(null);
      try {
        const loaded = await loadProject(
          supabase,
          id,
          session?.user.id,
          undefined,
          {
            deferDetails: true,
            prefetchCode: getPublishedProjectCode,
          },
        );
        if (!active) return;
        if (!isProjectRecord(loaded))
          throw new Error('This project has invalid code.');
        setProjectTab(loaded.is_published ? 'discussion' : 'documentation');
        setProject(loaded);
      } catch (loadError) {
        if (!active) return;
        if (loadError instanceof ProjectNotFoundError) setNotFound(true);
        else
          setError(
            loadError instanceof Error ? loadError.message : String(loadError),
          );
      } finally {
        if (active) {
          setLoadedFor(`${id}:${session?.user.id ?? 'guest'}:${loadRevision}`);
          setLoading(false);
          profilesLoadedFor.current = new Set();
        }
      }
    }

    void fetchProject();
    return () => {
      active = false;
    };
  }, [authLoading, id, session?.user.id, loadRevision]);

  // Load profiles
  useEffect(() => {
    if (!project?.author_id || !project?.project_contributors) return;

    let active = true;
    const timeout = window.setTimeout(() => {
      active = false;
    }, 10000);
    const ids = [
      ...new Set(
        [
          project.author_id,
          ...project.project_contributors.map((item) => item.user_id),
        ].filter(Boolean),
      ),
    ];

    // Only fetch unloaded profiles
    const missingIds = ids.filter((id) => !profilesLoadedFor.current.has(id));
    if (missingIds.length === 0) return;

    const loadProfiles = async () => {
      if (!active) return;
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id,username,avatar_url,project_moderators(role)')
          .in('id', missingIds);

        if (error) throw error;

        const fetchedProfiles = new Map(
          (data ?? []).map((profile) => [profile.id, profile]),
        );

        setProject((current) => ({
          ...current,
          profiles: fetchedProfiles.get(current.author_id) ?? null,
          project_contributors: current.project_contributors.map((item) => ({
            ...item,
            profiles: fetchedProfiles.get(item.user_id) ?? null,
          })),
        }));

        missingIds.forEach((id) => profilesLoadedFor.current.add(id));
      } catch (error) {
        window.clearTimeout(timeout);
      }
    };

    loadProfiles();

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [project?.author_id, project?.project_contributors]);

  // Load contest info
  useEffect(() => {
    if (!project?.id) return;
    let active = true;
    setContestData({ hasLoaded: false, contest: null, error: '' });

    supabase
      .from('contests')
      .select(
        'id,rules,status,description,project_id,start_date,end_date,created_at',
      )
      .eq('project_id', project?.id)
      .maybeSingle()
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setContestData({
          hasLoaded: true,
          contest: queryError ? null : data,
          error: queryError?.message ?? '',
        });
      })
      .catch((queryError) => {
        if (!active) return;
        setContestData({
          hasLoaded: true,
          contest: null,
          error:
            queryError instanceof Error
              ? queryError.message
              : String(queryError),
        });
      });

    return () => {
      active = false;
    };
  }, [project?.id]);

  if (
    authLoading ||
    loading ||
    loadedFor !== `${id}:${session?.user.id ?? 'guest'}:${loadRevision}`
  ) {
    return (
      <main className="project-page">
        <CloverLoading label="Loading project…" />
      </main>
    );
  }
  if (notFound) return <NotFound />;
  if (error || !project) {
    return (
      <main className="project-page">
        <section className="project-error">
          <h1>Unavailable</h1>
          <p role="alert">
            {error || 'This project doesn’t exist or isn’t available to you.'}
          </p>
          <button
            className="button-secondary"
            type="button"
            onClick={() => setLoadRevision((value) => value + 1)}
          >
            Try again
          </button>
          <Link className="button-primary" to="/browse">
            Browse
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="project-page">
      <CodeEditor
        onDocumentationSectionChange={setDocumentationSection}
        project={project}
        setProject={setProject}
        projectTab={projectTab}
        setProjectTab={setProjectTab}
        helpRequestCallbackRef={helpRequestCallbackRef}
        setProjectActionError={setProjectActionError}
        contestRules={contestData.contest?.rules}
        contestStartDate={contestData.contest?.start_date}
        contestEndDate={contestData.contest?.end_date}
      />
      {projectActionError && (
        <p className="discussion-error" role="alert">
          {projectActionError}
        </p>
      )}
      <ProjectLowerSection
        documentationSection={documentationSection}
        isNew={false}
        isPublished={project.is_published}
        identity={{ project, session, profile }}
        tabs={{ projectTab, setProjectTab }}
        discussion={{ helpRequestCallbackRef }}
        entries={{ contestData }}
      />
    </main>
  );
}
