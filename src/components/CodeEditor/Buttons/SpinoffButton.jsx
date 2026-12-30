/**
 * Spin-off button.
 * @module components/CodeEditor/SpinoffButton
 */

import SpinOffIcon from '../../../assets/fork.svg?react';

/**
 * Renders the spin-off control for published projects.
 * @param {Object} props
 * @function SpinoffButton
 * @memberof module:components/CodeEditor/SpinoffButton~
 * @returns {JSX.Element|null}
 */
export default function SpinoffButton({ project, editorReady, saveProgram }) {
  if (!project) return null;
  if (!project.is_published) return null;

  return (
    <button
      className="project-reload-action project-spinoff-action"
      type="button"
      disabled={!editorReady}
      onClick={() => saveProgram(true)}
    >
      <SpinOffIcon />
      Spin-off
    </button>
  );
}
