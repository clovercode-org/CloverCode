/**
 * Save button.
 * @module components/CodeEditor/SaveButton
 */

import { useAuth } from "../../../lib/AuthContext";

/**
 * Saves a new draft or an existing project owned by the signed-in author.
 * @param {Object} props
 * @function SaveButton
 * @memberof module:components/CodeEditor/SaveButton~
 * @returns {JSX.Element|null}
 */
export default function SaveButton({ project, savingProject, editorReady, saveProgram }) {
  const { session } = useAuth();

  if (!project) return null;
  if (!project.newly_made && (!session?.user?.id || session.user.id !== project.author_id)) return null;

  const disabled = savingProject || !editorReady;

  return (
    <button className="button-primary project-save-action" title="Save program (Ctrl+S / ⌘S)" aria-keyshortcuts="Control+s Meta+s" disabled={disabled} onClick={() => saveProgram()}>
      {savingProject ? 'Saving…' : 'Save'}
    </button>
  );
}
