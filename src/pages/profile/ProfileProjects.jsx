/**
 * Project grid on a profile.
 * @module pages/profile/ProfileProjects
 */

import ProgramCard from '../../components/ProgramCard';
import useProgramCardDetails from '../../lib/useProgramCardDetails';

/**
 * @param {Object} props `data`: projects, session and profile.
 * @function ProfileProjects
 * @memberof module:pages/profile/ProfileProjects~
 */
export default function ProfileProjects({ data }) {
  const { visibleProjects, emptyProjectMessage, session, profile } = data;
  const projects = useProgramCardDetails(visibleProjects);

  return (
    <>
      {visibleProjects.length === 0 ? (
        <p className="state-message" role="tabpanel">
          {emptyProjectMessage}
        </p>
      ) : (
        <div className="project-grid">
          {projects.map((project) => (
            <ProgramCard
              key={project.id}
              project={project}
              fallbackProfile={
                !project.author_id || project.author_id === profile.id
                  ? profile
                  : undefined
              }
              showVisibility={session?.user.id === profile.id}
              isContributing={
                project.contributing ||
                Boolean(
                  session?.user.id &&
                  project.author_id !== session.user.id &&
                  project.project_contributors?.some(
                    (row) => row.user_id === session.user.id,
                  ),
                )
              }
            />
          ))}
        </div>
      )}
    </>
  );
}
