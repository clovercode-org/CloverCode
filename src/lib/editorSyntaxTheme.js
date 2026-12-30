import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { EditorView } from '@codemirror/view';

// Palette sampled from imagedark.png and imagelight.png in the project root.
function createTheme(dark) {
  const colors = dark
    ? {
        text: '#c5c8c6',
        keyword: '#b294bb',
        number: '#de935f',
        string: '#b5bd68',
        comment: '#969896',
        function: '#81a2be',
        property: '#c5c8c6',
        tag: '#cc6666',
        attribute: '#de935f',
        operator: '#8abeb7',
        punctuation: '#c5c8c6',
        background: '#1d1f21',
        gutter: '#25282c',
        gutterText: '#9f9f9f',
        active: '#282a2e',
        selection: '#373b41',
        border: '#434546',
      }
    : {
        text: '#000000',
        keyword: '#0000ff',
        number: '#0000cd',
        string: '#036a07',
        comment: '#4c886b',
        function: '#000000',
        property: '#002d8c',
        tag: '#002d8c',
        attribute: '#0000ff',
        operator: '#000000',
        punctuation: '#000000',
        background: '#ffffff',
        gutter: '#f0f0f0',
        gutterText: '#8b8b8b',
        active: '#ededed',
        selection: '#b5d5ff',
        border: '#dcdcdc',
      };
  return [
    EditorView.theme(
      {
        '&': { color: colors.text, backgroundColor: colors.background },
        '.cm-content': { caretColor: colors.text },
        '.cm-cursor, .cm-dropCursor': { borderLeftColor: colors.text },
        '.cm-gutters': {
          color: colors.gutterText,
          backgroundColor: colors.gutter,
          borderColor: colors.border,
        },
        // drawSelection paints underneath content; use a translucent active line
        // so a single-line selection isn't hidden by an opaque line background.
        '.cm-activeLine': { backgroundColor: dark ? '#ffffff0d' : '#00000008' },
        '.cm-activeLineGutter': { backgroundColor: colors.active },
        '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':
          { backgroundColor: colors.selection },
        // Underline instead of a filled, outlined box: the box's sides sat right on
        // top of the cursor and hid which side of the bracket it was on.
        // '&.cm-focused' is needed to override CodeMirror's own fill.
        '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
          backgroundColor: 'transparent',
          boxShadow: `inset 0 -2px 0 ${colors.keyword}`,
        },
        '&.cm-focused .cm-content ::selection, &.cm-focused .cm-content::selection':
          { backgroundColor: colors.selection },
      },
      { dark },
    ),
    syntaxHighlighting(
      HighlightStyle.define([
        { tag: tags.keyword, color: colors.keyword },
        { tag: [tags.variableName, tags.name], color: colors.text },
        {
          tag: [
            tags.function(tags.variableName),
            tags.function(tags.propertyName),
          ],
          color: colors.function,
        },
        { tag: tags.propertyName, color: colors.property },
        { tag: tags.attributeValue, color: colors.string },
        {
          tag: [tags.number, tags.bool, tags.null, tags.unit],
          color: colors.number,
        },
        {
          tag: [tags.string, tags.special(tags.string), tags.regexp],
          color: colors.string,
        },
        { tag: [tags.comment, tags.meta], color: colors.comment },
        { tag: tags.operator, color: colors.operator },
        { tag: tags.punctuation, color: colors.punctuation },
        {
          tag: [tags.typeName, tags.className, tags.tagName],
          color: colors.tag,
        },
        { tag: tags.attributeName, color: colors.attribute },
        { tag: tags.angleBracket, color: colors.tag },
        { tag: [tags.color, tags.literal], color: colors.number },
        { tag: tags.modifier, color: colors.keyword },
        {
          tag: tags.invalid,
          color: dark ? '#ff9b95' : '#b42318',
          textDecoration: 'underline wavy',
        },
      ]),
    ),
  ];
}

export const editorSyntaxThemes = {
  light: createTheme(false),
  dark: createTheme(true),
};
