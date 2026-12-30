/**
 * Turns Clang's messages into editor underlines.
 * @module lib/cppDiagnostics
 */
const MESSAGE_RE =
  /^(?:\.\/)?(.+?):(\d+):(\d+): (?:fatal )?(error|warning): (.*)$/gm;

/**
 * @param {string} output Compiler messages.
 * @param {string} fileName File shown in the editor.
 * @param {Object} doc CodeMirror document.
 * @returns {Object[]} CodeMirror diagnostics.
 */
export function cppDiagnostics(output, fileName, doc) {
  const encoder = new TextEncoder();
  return [...output.matchAll(MESSAGE_RE)]
    .filter(([, file, line]) => file === fileName && Number(line) <= doc.lines)
    .map(([, , lineNumber, column, severity, message]) => {
      const line = doc.line(Number(lineNumber));
      // Clang counts columns in bytes; the editor counts string positions.
      const before = new TextDecoder().decode(
        encoder.encode(line.text).slice(0, Number(column) - 1),
      );
      const from = Math.min(line.from + before.length, line.to);
      const word = /^\w+/.exec(doc.sliceString(from, line.to))?.[0].length;
      return {
        from,
        to: Math.min(from + (word || 1), line.to),
        severity,
        message,
      };
    });
}
