import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthorBar } from '../components/CodeEditor/Heading';
import VoteButton from '../components/CodeEditor/Buttons/VoteButton';
import { supabase } from '../lib/supabase';

/** Keep social actions on the published program, independent of the Arcade server. */
export default function ArcadeProgram({ game }) {
  const [project, setProject] = useState(null);

  useEffect(() => {
    if (!game.projectId) return;
    const controller = new AbortController();
    supabase.from('projects')
      .select('id,author_id,profiles(username,avatar_url,project_moderators(role))')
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
  if (!project?.author_id || project.id !== game.projectId) {
    return <div className="arcade-card-title"><span>by {game.author}</span></div>;
  }

  return (
    <header className="arcade-program">
      <AuthorBar project={project} />
      <div className="project-heading-actions">
        <Link to={`/project/${project.id}`}>View program</Link>
        <VoteButton project={project} setProjectActionError={setError} />
      </div>
      {error && <p role="alert">{error}</p>}
    </header>
  );
}
