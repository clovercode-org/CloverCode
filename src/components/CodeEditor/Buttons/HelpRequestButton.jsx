/**
 * Request help button.
 * @module components/CodeEditor/HelpRequestButton
 */

import { useAuth } from '../../../lib/AuthContext';

/**
 * Renders the help-request control for a published project's author.
 * @param {Object} props
 * @function HelpRequestButton
 * @memberof module:components/CodeEditor/HelpRequestButton~
 * @returns {JSX.Element|null}
 */
export default function HelpRequestButton({ project, helpRequestCallbackRef }) {
  const { session } = useAuth();

  if (!project || !session) return null;
  if (!project.is_published) return null;
  if (session?.user.id !== project.author_id) return null;

  return (
    <button
      className="project-help-action"
      onClick={() => helpRequestCallbackRef.current?.()}
    >
      Request help
    </button>
  );
}
