/**
 * Save button.
 * @module components/CodeEditor/SaveButton
 */

import { useAuth } from '../../../lib/AuthContext';

/**
 * Saves a new draft or an existing project editable by the signed-in user.
 * @param {Object} props
 * @function SaveButton
 * @memberof module:components/CodeEditor/SaveButton~
 * @returns {JSX.Element|null}
 */
export default function SaveButton({
  project,
  savingProject,
  editorReady,
  saveProgram,
}) {
  const { session } = useAuth();

  if (!project) return null;
  const userId = session?.user?.id;
  const isOwner = Boolean(userId && userId === project.author_id);
  const isContributor = Boolean(
    userId &&
    project.project_contributors?.some(
      (contributor) => contributor.user_id === userId,
    ),
  );
  if (!project.newly_made && !isOwner && !isContributor) return null;

  const disabled = savingProject || !editorReady;

  return (
    <button
      className="button-primary project-save-action"
      title="Save program (Ctrl+S / ⌘S)"
      aria-keyshortcuts="Control+s Meta+s"
      disabled={disabled}
      onClick={() => saveProgram()}
    >
      {savingProject ? 'Saving…' : 'Save'}
    </button>
  );
}
