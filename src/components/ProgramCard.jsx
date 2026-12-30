import { Link } from 'react-router-dom';
import ProgramThumbnail from './ProgramThumbnail';
import RoleBadges from './RoleBadges';

const first = (value) => (Array.isArray(value) ? value[0] : value);

/** Shared compact card for discovery and profile program lists. */
export default function ProgramCard({
  project,
  fallbackProfile,
  showRoles = true,
  showVisibility = false,
  isContributing = false,
}) {
  const author = first(project.profiles) ?? fallbackProfile;
  const authorId = project.author_id ?? author?.id;
  const contributors = (project.project_contributors ?? []).filter(
    (row) => row.user_id !== authorId,
  );
  const contributor = contributors[0];
  const collaborator = first(contributor?.profiles);
  const score = project.vote_count ?? 0;
  const scoreLabel = `${score} ${score === 1 ? 'vote' : 'votes'}`;

  function person(profile, id) {
    return id ? (
      <Link
        className="project-card-author"
        to={`/profile/${id}`}
        title={profile?.username || 'Member'}
      >
        <span>{profile?.username || 'Member'}</span>
        {showRoles && <RoleBadges roles={profile?.project_moderators} />}
      </Link>
    ) : (
      <span className="project-card-author">
        {profile?.username || 'Member'}
      </span>
    );
  }

  return (
    <article className="project-card program-card">
      <Link
        className="project-card-preview"
        to={`/project/${project.id}`}
        aria-label={project.title}
      >
        <ProgramThumbnail src={project.thumbnail} />
        {project.tags && (
          <span className="project-card-tag" title={project.tags}>
            {project.tags}
          </span>
        )}
      </Link>
      <div className="project-card-details">
        {showVisibility && (
          <div className="program-card-statuses">
            <span
              className="program-card-status"
              title={
                project.is_published
                  ? 'This project is visible to the public.'
                  : project.is_hidden
                    ? 'Only you and your contributors can see this project.'
                    : 'Accessible by direct link, but not listed publicly.'
              }
            >
              {project.is_published
                ? 'Published'
                : project.is_hidden
                  ? 'Hidden'
                  : 'Unpublished'}
            </span>
            {isContributing && (
              <span className="program-card-status">Contributing</span>
            )}
          </div>
        )}
        <h2>
          <Link to={`/project/${project.id}`} title={project.title}>
            {project.title}
          </Link>
        </h2>
        <div className="project-card-author-row">
          <div className="program-card-people">
            {person(author, authorId)}
            {contributor && (
              <>
                <span className="program-card-separator" aria-label="and">
                  &amp;
                </span>
                {person(collaborator, contributor.user_id ?? collaborator?.id)}
              </>
            )}
          </div>
          <span
            className="project-card-votes"
            title={scoreLabel}
            aria-label={scoreLabel}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 15 6-6 6 6" />
            </svg>
            {score}
          </span>
        </div>
      </div>
    </article>
  );
}
