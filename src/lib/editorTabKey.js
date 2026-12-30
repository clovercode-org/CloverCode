/**
 * Tab inserts spaces at the cursor and only indents whole lines when they're selected.
 * @module lib/editorTabKey
 */
import { indentLess, indentMore } from '@codemirror/commands';
import { getIndentUnit } from '@codemirror/language';
import { countColumn, EditorSelection, Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';

/**
 * @param {Object} state Editor state.
 * @param {Object} range Selection range.
 * @returns {boolean} True if it covers a whole line or runs across lines.
 */
function selectsLines(state, range) {
  if (range.empty) return false;
  const first = state.doc.lineAt(range.from);
  if (range.to > first.to) return true;
  const textStart =
    first.from + first.text.length - first.text.trimStart().length;
  return range.from <= textStart && range.to === first.to;
}

/**
 * CodeMirror command for the Tab key.
 *
 * @param {Object} view Editor view, or anything with `state` and `dispatch`.
 * @returns {boolean} False if the editor is read only.
 */
export function insertTab(view) {
  const { state } = view;
  if (state.readOnly) return false;
  if (state.selection.ranges.some((range) => selectsLines(state, range)))
    return indentMore(view);

  const unit = getIndentUnit(state);
  view.dispatch(
    state.update(
      state.changeByRange((range) => {
        const line = state.doc.lineAt(range.from);
        const column = countColumn(
          line.text.slice(0, range.from - line.from),
          state.tabSize,
        );
        // Go to the next tab stop, like other editors.
        const spaces = ' '.repeat(unit - (column % unit));
        return {
          changes: { from: range.from, to: range.to, insert: spaces },
          range: EditorSelection.cursor(range.from + spaces.length),
        };
      }),
      { scrollIntoView: true, userEvent: 'input' },
    ),
  );
  return true;
}

export const editorTabKey = Prec.high(
  keymap.of([{ key: 'Tab', run: insertTab, shift: indentLess }]),
);
