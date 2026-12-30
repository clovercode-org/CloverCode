import { useEffect, useState } from 'react';
import Heading from '../components/CodeEditor/Heading';
import { supabase } from '../lib/supabase';

/** Keep social actions on the published program, independent of the Arcade server. */
export default function ArcadeProgram({ game }) {
  const [project, setProject] = useState(null);

  useEffect(() => {
    if (!game.projectId) return;
    const controller = new AbortController();
    supabase
      .from('projects')
      .select(
        'id,title,author_id,is_published,created_at,updated_at,profiles(username,avatar_url,project_moderators(role))',
      )
      .eq('id', game.projectId)
      .eq('is_published', true)
      .abortSignal(controller.signal)
      .maybeSingle()
      .then(({ data }) => {
        if (!controller.signal.aborted) setProject(data);
      });
    return () => controller.abort();
  }, [game.projectId]);

  return <ProgramBar game={game} project={project} />;
}

export function ProgramBar({ game, project }) {
  const [error, setError] = useState('');
  if (
    !project?.is_published ||
    !project.author_id ||
    project.id !== game.projectId
  ) {
    return (
      <header>
        <h1>{game.title}</h1>
        <span>by {game.author}</span>
      </header>
    );
  }

  return (
    <>
      <Heading
        project={project}
        titleTo={`/project/${project.id}`}
        setProjectActionError={setError}
      />
      {error && (
        <p role="alert" className="project-settings-error">
          {error}
        </p>
      )}
    </>
  );
}
