/**
 * Full screen button.
 * @module components/CodeEditor/FullscreenButton
 */
/**
 * Renders the preview full-screen control.
 * @param {Object} props
 * @function FullscreenButton
 * @memberof module:components/CodeEditor/FullscreenButton~
 * @returns {JSX.Element}
 */
export default function FullscreenButton({
  onClick,
  disabled = false,
  fullscreen = false,
  workspace = false,
}) {
  const label = workspace
    ? fullscreen
      ? 'Exit expanded workspace'
      : 'Expand editor and preview'
    : fullscreen
      ? 'Exit full screen'
      : 'Full screen';
  return (
    <button
      type="button"
      className="preview-fullscreen-action"
      onClick={onClick}
      disabled={disabled}
      title={`${label}${fullscreen ? ' (Escape)' : ''}`}
      aria-label={label}
      aria-pressed={fullscreen}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {workspace ? (
          <>
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M12 4v16M6 8h3m-3 4h3m6-4h3m-3 4h3" />
          </>
        ) : (
          <path
            d={
              fullscreen
                ? 'M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5'
                : 'M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5'
            }
          />
        )}
      </svg>
      <span>{label}</span>
    </button>
  );
}
