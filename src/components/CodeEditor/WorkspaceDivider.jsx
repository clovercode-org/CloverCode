/**
 * Drag handle between the editor and the preview.
 * @module components/CodeEditor/WorkspaceDivider
 */
export default function WorkspaceDivider({
  workspaceId,
  isMobile,
  splitRef,
  editorShare,
  setEditorShare,
  setResizing,
}) {
  const updateSplit = (event) => {
    const bounds = splitRef.current?.getBoundingClientRect();
    if (bounds?.width)
      setEditorShare(
        Math.max(
          20,
          Math.min(80, ((event.clientX - bounds.left) / bounds.width) * 100),
        ),
      );
  };

  return (
    <div
      className="workspace-divider"
      role="separator"
      tabIndex={isMobile ? -1 : 0}
      aria-label="Resize editor and preview"
      aria-orientation="vertical"
      aria-valuemin={20}
      aria-valuemax={80}
      aria-valuenow={Math.round(editorShare)}
      aria-controls={`${workspaceId}-code ${workspaceId}-preview`}
      title="Drag to resize editor and preview; double-click to reset"
      onDoubleClick={() => setEditorShare(50)}
      onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
          return;
        event.preventDefault();
        setEditorShare((current) =>
          event.key === 'Home'
            ? 20
            : event.key === 'End'
              ? 80
              : Math.max(
                  20,
                  Math.min(80, current + (event.key === 'ArrowLeft' ? -2 : 2)),
                ),
        );
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        setResizing(true);
        updateSplit(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          updateSplit(event);
      }}
      onPointerUp={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
        setResizing(false);
      }}
      onLostPointerCapture={() => setResizing(false)}
      onPointerCancel={() => setResizing(false)}
    />
  );
}
