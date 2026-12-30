import { useCallback, useEffect, useRef, useState } from 'react';

/** Expand the existing panel, keeping its iframe and running program mounted. */
export default function usePreviewFullscreen(
  panelRef,
  previewRef,
  { nativeFullscreen = true } = {},
) {
  const [fullscreen, setFullscreen] = useState(false);
  const returnFocus = useRef(null);
  const exit = useCallback(async () => {
    try {
      if (document.fullscreenElement === panelRef.current)
        await document.exitFullscreen();
    } catch {
      // The browser may already have exited in response to Escape.
    } finally {
      setFullscreen(false);
      returnFocus.current?.focus({ preventScroll: true });
    }
  }, [panelRef]);

  const enter = useCallback(async () => {
    const panel = panelRef.current;
    if (!panel) return;
    returnFocus.current = document.activeElement;
    setFullscreen(true);
    try {
      if (nativeFullscreen && panel.requestFullscreen)
        await panel.requestFullscreen();
    } catch {
      // Mobile browsers may not support element fullscreen. Keep the same-tab overlay.
    }
    panel
      .querySelector('.preview-fullscreen-action')
      ?.focus({ preventScroll: true });
  }, [panelRef, nativeFullscreen]);

  useEffect(() => {
    if (!fullscreen) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape') void exit();
    };
    const onMessage = (event) => {
      if (
        event.data?.type === 'clover:exit-fullscreen' &&
        previewRef.current?.isMessageFromPreview(event.source)
      )
        void exit();
    };
    const onChange = () => {
      if (document.fullscreenElement !== panelRef.current) {
        setFullscreen(false);
        returnFocus.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('message', onMessage);
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('message', onMessage);
      document.removeEventListener('fullscreenchange', onChange);
    };
  }, [fullscreen, exit, panelRef, previewRef]);

  return { fullscreen, toggleFullscreen: fullscreen ? exit : enter };
}
