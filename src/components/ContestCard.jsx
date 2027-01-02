import { Link } from 'react-router-dom';

const first = (value) => (Array.isArray(value) ? value[0] : value);

function formatDate(date) {
  if (!date) return 'Not set';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(date));
}

export default function ContestCard({
  contest,
  onSubmitEntry,
  canSubmit,
  canRemove,
  removing,
  onRemove,
}) {
  const project = contest.projects;
  const author = first(project?.profiles);
  const collaborators = (project?.project_contributors ?? [])
    .map((contributor) => first(contributor.profiles))
    .filter((profile) => profile?.id && profile.id !== author?.id);
  const hosts = [author, ...collaborators].filter(Boolean);

  return (
    <article className="project-card contest-card" key={contest.id}>
      <Link
        to={`/project/${contest.projects.id}`}
        aria-label={contest.projects.title}
      >
        {contest.projects?.thumbnail ? (
          <img
            className="project-card-preview"
            src={contest.projects.thumbnail}
            alt=""
          />
        ) : (
          <div className="project-card-preview" aria-hidden="true" />
        )}
        <span className="project-card-tag">
          {contest.official ? 'Official' : 'Community'}
        </span>
      </Link>
      <div className="project-card-details contest-card-details">
        <div className="project-card-title-row">
          <h2>{contest.projects.title}</h2>
        </div>
        <p className="contest-card-description">{contest.description}</p>
        <div className="contest-card-meta">
          <div>
            <span className="contest-card-hosts">
              {hosts.length
                ? hosts.map((host) => host.username || 'Member').join(', ')
                : 'Member'}
            </span>
          </div>
          <div>
            <span className="contest-card-meta-label">Dates: </span>
            <span>
              {formatDate(contest.start_date)} - {formatDate(contest.end_date)}
            </span>
          </div>
        </div>
        <div className="project-card-author-row contest-card-actions">
          {canSubmit ? (
            <button
              className="button-primary submit-entry"
              type="button"
              onClick={() => onSubmitEntry?.(contest)}
            >
              Submit entry
            </button>
          ) : (
            <span className="contest-entry-status">
              {contest.start_date &&
              Date.now() < new Date(contest.start_date).getTime()
                ? 'Submission opens soon'
                : 'Submissions closed'}
            </span>
          )}
          {canRemove && (
            <button
              className="button-secondary contest-remove"
              type="button"
              disabled={removing}
              onClick={() => onRemove?.(contest)}
            >
              {removing ? 'Removing...' : 'Remove'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
