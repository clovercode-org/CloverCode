/**
 * Tells the editor when the preview has loaded.
 * @module lib/previewLoading
 */
/**
 * Script tag that posts `clover:preview-ready` to the parent, with an error message on failure.
 * @param {string} channel Identifies which preview sent it.
 * @returns {string} HTML.
 */
export function previewLoadingScript(channel) {
  return `<script>
(() => {
  let done = false;
  const finish = error => {
    if (done) return;
    done = true;
    parent.postMessage({ type: 'clover:preview-ready', channel: ${JSON.stringify(channel)}, error: error || null }, '*');
  };
  window.__cloverPreviewReady = () => finish();
  window.__cloverPreviewFailed = () => finish('The program could not start. Check the console or restart the preview.');
  window.addEventListener('pointerdown', event => {
    const target = event.target;
    if (target?.closest?.('input, textarea, select, button, a, [contenteditable]:not([contenteditable="false"])')) return;
    const canvas = target?.closest?.('canvas');
    if (canvas) {
      if (!canvas.hasAttribute('tabindex')) canvas.tabIndex = 0;
      canvas.focus({ preventScroll: true });
    } else {
      window.focus();
    }
  }, true);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') parent.postMessage({ type: 'clover:exit-fullscreen' }, '*');
    const gameKey = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)
      || [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key);
    const control = event.target?.closest?.('input, textarea, select, button, a, [contenteditable]:not([contenteditable="false"]), [role="slider"], [role="textbox"]');
    if (gameKey && !control && !event.ctrlKey && !event.metaKey && !event.altKey && document.querySelector('canvas')) {
      // Stop scrolling, not propagation: game handlers must still receive the key.
      event.preventDefault();
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey
      || !(event.code === 'KeyS' || event.key?.toLowerCase() === 's' || event.key === String.fromCharCode(19))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) parent.postMessage({ type: 'clover:save-program' }, '*');
  }, true);
  window.addEventListener('error', event => {
    if (event.message || event.target?.tagName === 'SCRIPT') window.__cloverPreviewFailed();
  }, true);
  window.addEventListener('unhandledrejection', window.__cloverPreviewFailed);
  window.addEventListener('load', () => {
    const runtime = document.querySelector('meta[name="clover-runtime"]');
    if (!runtime && !document.getElementById('shader-canvas') && !document.querySelector('canvas.sketch')) finish();
  }, { once: true });
})();
</script>`;
}
