/**
 * Keeps the view in place when a folded block is expanded.
 * @module lib/editorUnfoldScroll
 */
import { unfoldEffect } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

/**
 * CodeMirror sticks to the bottom of the document if you are scrolled there, so
 * expanding a block near the end jumped to the end of that block. Asking for the
 * block's first line turns that off; 'nearest' doesn't move if it's already visible.
 */
export const editorUnfoldScroll = EditorState.transactionExtender.of(
  (transaction) => {
    // Leave typing, searching and cursor jumps to scroll the way they already do.
    if (
      transaction.docChanged ||
      transaction.selection ||
      transaction.scrollIntoView
    )
      return null;
    const unfolded = transaction.effects.find((effect) =>
      effect.is(unfoldEffect),
    );
    if (!unfolded) return null;
    const line = transaction.startState.doc.lineAt(unfolded.value.from);
    return { effects: EditorView.scrollIntoView(line.from, { y: 'nearest' }) };
  },
);
