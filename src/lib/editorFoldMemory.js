/**
 * Remembers which code blocks are folded, per file, in this browser.
 * @module lib/editorFoldMemory
 */
import {
  foldable,
  foldedRanges,
  foldEffect,
  forceParsing,
  unfoldEffect,
} from '@codemirror/language';
import { ExternalChange } from '@uiw/react-codemirror';
import { ViewPlugin } from '@codemirror/view';

const PREFIX = 'clover:folded-blocks:';

/**
 * Folds are saved as "the nth line that reads like this" instead of a line number,
 * so adding code above a folded block doesn't lose it.
 *
 * @param {Object} state Editor state.
 * @returns {Array<Array>}
 */
export function describeFolds(state) {
  const folded = new Set();
  for (const cursor = foldedRanges(state).iter(); cursor.value; cursor.next()) {
    folded.add(state.doc.lineAt(cursor.from).number);
  }
  const seen = new Map();
  const result = [];
  for (
    let number = 1;
    number <= state.doc.lines && result.length < folded.size;
    number++
  ) {
    const text = state.doc.line(number).text.trim();
    const occurrence = seen.get(text) ?? 0;
    seen.set(text, occurrence + 1);
    if (folded.has(number)) result.push([text, occurrence]);
  }
  return result;
}

/**
 * @param {Object} state Editor state, already parsed.
 * @param {Array<Array>} saved Output of describeFolds.
 * @returns {Array} Fold effects for the blocks that can still be found.
 */
export function restoreFoldEffects(state, saved) {
  const wanted = new Set(
    saved.map(([text, occurrence]) => `${occurrence}:${text}`),
  );
  const seen = new Map();
  const effects = [];
  for (let number = 1; number <= state.doc.lines; number++) {
    const line = state.doc.line(number);
    const text = line.text.trim();
    const occurrence = seen.get(text) ?? 0;
    seen.set(text, occurrence + 1);
    if (!wanted.has(`${occurrence}:${text}`)) continue;
    const range = foldable(state, line.from, line.to);
    if (range) effects.push(foldEffect.of(range));
  }
  return effects;
}

/**
 * @param {string|null} key Identifies one file of one program. Null disables the memory.
 * @returns {Array} CodeMirror extension.
 */
export function editorFoldMemory(key) {
  if (!key) return [];
  const storageKey = PREFIX + key;
  return ViewPlugin.define((view) => {
    let restored = false;
    let timer;
    let saveTimer;
    const save = () => {
      saveTimer = undefined;
      try {
        const folds = describeFolds(view.state);
        if (folds.length)
          localStorage.setItem(storageKey, JSON.stringify(folds));
        else localStorage.removeItem(storageKey);
      } catch {
        // storage may be disabled or full
      }
    };

    const restore = () => {
      // The saved code may not have loaded yet; wait for it.
      if (!view.state.doc.length) return;
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
        if (saved.length) {
          forceParsing(view, view.state.doc.length, 500);
          const effects = restoreFoldEffects(view.state, saved);
          if (effects.length) view.dispatch({ effects });
        }
      } catch {
        // storage may be disabled or hold something unreadable
      }
      restored = true;
    };
    // Plugins can't dispatch while the view is being built or updated.
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(restore);
    };
    schedule();

    return {
      update(update) {
        const replaced = update.transactions.some((tr) =>
          tr.annotation(ExternalChange),
        );
        if (replaced || (!restored && update.docChanged)) {
          restored = false;
          schedule();
          return;
        }
        if (!restored) return;
        const toggled = update.transactions.some((tr) =>
          tr.effects.some(
            (effect) => effect.is(foldEffect) || effect.is(unfoldEffect),
          ),
        );
        if (
          !toggled &&
          !(update.docChanged && foldedRanges(update.startState).size)
        )
          return;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(save, 500);
      },
      destroy() {
        clearTimeout(timer);
        clearTimeout(saveTimer);
        if (saveTimer !== undefined) save();
      },
    };
  });
}
