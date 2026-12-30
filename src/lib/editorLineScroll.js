/**
 * Makes each mouse wheel notch jump by whole lines, without smooth scrolling.
 * @module lib/editorLineScroll
 */
import { ViewPlugin } from '@codemirror/view';

const LINES_PER_NOTCH = 3;

/**
 * Browsers don't say what sent a wheel event, so this goes by the numbers:
 * wheels report lines, or large steps in multiples of 120. Trackpads don't.
 *
 * @param {WheelEvent} event
 * @returns {boolean}
 */
export function isWheelNotch(event) {
  // Firefox only reports lines if deltaMode is read before deltaY.
  if (event.deltaMode !== 0) return true;
  const legacy = event.wheelDeltaY;
  return Boolean(legacy) && legacy % 120 === 0 && Math.abs(event.deltaY) >= 50;
}

export const editorLineScroll = ViewPlugin.define((view) => {
  const scroller = view.scrollDOM;
  const onWheel = (event) => {
    // Zooming and sideways scrolling stay with the browser.
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    if (
      !isWheelNotch(event) ||
      Math.abs(event.deltaY) <= Math.abs(event.deltaX)
    )
      return;
    const height = view.defaultLineHeight;
    const line =
      Math.round(scroller.scrollTop / height) +
      Math.sign(event.deltaY) * LINES_PER_NOTCH;
    const top = Math.max(
      0,
      Math.min(line * height, scroller.scrollHeight - scroller.clientHeight),
    );
    // At either end, let the page scroll instead.
    if (Math.abs(top - scroller.scrollTop) < 1) return;
    event.preventDefault();
    scroller.scrollTop = top;
  };
  scroller.addEventListener('wheel', onWheel, { passive: false });
  return { destroy: () => scroller.removeEventListener('wheel', onWheel) };
});
