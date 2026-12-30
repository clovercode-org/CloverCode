/**
 * @module lib/editorIndentGuides
 */

import { getIndentUnit } from '@codemirror/language';
import { countColumn, RangeSetBuilder } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view';

const blankLineSearch = 200;

/**
 *
 * @param {string} text
 * @param {number} tabSize
 * @returns {number} Width of the leading whitespace in columns, -1 for blank lines
 */
function indentWidth(text, tabSize) {
  const end = text.search(/\S/);
  return end < 0 ? -1 : countColumn(text.slice(0, end), tabSize);
}

/**
 *
 * @param {Object} state Editor state
 * @param {number} number Line number
 * @returns {number} Indent width in columns
 */
export function guideWidth(state, number) {
  const { doc, tabSize } = state;
  const own = indentWidth(doc.line(number).text, tabSize);

  if (own >= 0) return own;

  const nearest = (step) => {
    for (let i = 1; i <= blankLineSearch; i++) {
      const next = number + step * i;

      if (next < 1 || next > doc.lines) return 0;

      const width = indentWidth(doc.line(next).text, tabSize);
      if (width >= 0) return width;
    }

    return 0;
  };

  return Math.min(nearest(-1), nearest(1));
}

/**
 * @param {Object} view Editor view.
 * @returns {Object} Decorations for the visible lines.
 */
function buildGuides(view) {
  const { state } = view;
  const unit = getIndentUnit(state);
  const builder = new RangeSetBuilder();
  let previous = 0;

  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to;) {
      const line = state.doc.lineAt(pos);
      const levels = Math.ceil(guideWidth(state, line.number) / unit);

      if (levels > 0 && line.number !== previous) {
        builder.add(
          line.from,
          line.from,
          Decoration.line({
            class: 'cm-indentGuides',
            attributes: {
              style: `--indent-unit: ${unit}ch; --indent-levels: ${levels}`,
            },
          }),
        );
      }

      previous = line.number;
      pos = line.to + 1;
    }
  }
  return builder.finish();
}

const guidePlugin = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = buildGuides(view);
    }

    update(update) {
      const { startState, state } = update;
      if (
        update.docChanged ||
        update.viewportChanged ||
        startState.tabSize !== state.tabSize ||
        getIndentUnit(startState) !== getIndentUnit(state)
      ) {
        this.decorations = buildGuides(update.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

const guideTheme = EditorView.baseTheme({
  '&light': { '--indent-guide': '#00000026' },
  '&dark': { '--indent-guide': '#ffffff26' },
  '.cm-indentGuides': {
    backgroundImage:
      'repeating-linear-gradient(to right, var(--indent-guide) 0 1px, transparent 1px var(--indent-unit))',
    backgroundOrigin: 'content-box',
    backgroundRepeat: 'no-repeat',
    backgroundSize: 'calc(var(--indent-unit) * var(--indent-levels)) 1lh',
  },
});

export const editorIndentGuides = [guidePlugin, guideTheme];
