import { EditorSelection, Prec } from '@codemirror/state';
import { ensureSyntaxTree } from '@codemirror/language';
import { keymap } from '@codemirror/view';

/** Continue JSDoc lines without changing Enter behavior outside real comments. */
export function continueDocComment(view) {
  const { state } = view;
  if (state.readOnly || state.selection.ranges.some((range) => !range.empty))
    return false;
  const insertions = new Map();
  for (const range of state.selection.ranges) {
    const position = range.head;
    const tree = ensureSyntaxTree(state, position, 50);
    let node = tree?.resolveInner(position, -1);
    while (node && !['BlockComment', 'Comment'].includes(node.name))
      node = node.parent;
    if (!node || state.sliceDoc(node.from, node.from + 3) !== '/**')
      return false;
    const before = state.sliceDoc(node.from, position);
    if (before.includes('*/')) return false;
    const line = state.doc.lineAt(position);
    const prefix = state.sliceDoc(line.from, position);
    const opening = /^(\s*)\/\*\*/.exec(prefix);
    const continuation = /^(\s*)\*(?!\/)/.exec(prefix);
    if (!opening && !continuation) return false;
    const indent = opening ? `${opening[1]} ` : continuation[1];
    const newline = `\n${indent}* `;
    const closing = /^\s*\*\//.exec(state.sliceDoc(position, line.to));
    insertions.set(position, {
      insert: closing ? `${newline}\n${indent}*/` : newline,
      to: closing ? position + closing[0].length : position,
      cursor: position + newline.length,
    });
  }
  view.dispatch(
    state.changeByRange((range) => {
      const change = insertions.get(range.head);
      return {
        changes: { from: range.head, to: change.to, insert: change.insert },
        range: EditorSelection.cursor(change.cursor),
      };
    }),
    { scrollIntoView: true, userEvent: 'input' },
  );
  return true;
}

export const editorDocComments = Prec.highest(
  keymap.of([{ key: 'Enter', run: continueDocComment }]),
);
