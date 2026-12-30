/**
 * Preview and Code tabs shown on small screens.
 * @module components/CodeEditor/MobileTabs
 */
export default function MobileTabs({
  workspaceId,
  isMobile,
  mobilePanel,
  setMobilePanel,
}) {
  return (
    <div
      className="workspace-mobile-tabs"
      role="tablist"
      aria-label="Program workspace"
      hidden={!isMobile}
    >
      {['preview', 'code'].map((panel) => (
        <button
          key={panel}
          type="button"
          role="tab"
          id={`${workspaceId}-${panel}-tab`}
          aria-controls={`${workspaceId}-${panel}`}
          aria-selected={mobilePanel === panel}
          tabIndex={mobilePanel === panel ? 0 : -1}
          onClick={() => setMobilePanel(panel)}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
              return;
            event.preventDefault();
            const next =
              event.key === 'Home'
                ? 'preview'
                : event.key === 'End'
                  ? 'code'
                  : mobilePanel === 'preview'
                    ? 'code'
                    : 'preview';
            setMobilePanel(next);
            document.getElementById(`${workspaceId}-${next}-tab`)?.focus();
          }}
        >
          {panel === 'preview' ? 'Preview' : 'Code'}
        </button>
      ))}
    </div>
  );
}
