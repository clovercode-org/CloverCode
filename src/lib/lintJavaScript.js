import { parse } from 'espree';
import jshint from 'jshint/dist/jshint.js';

/** Check modern syntax first; JSHint cannot parse class fields or static blocks. */
export function lintJavaScript(source) {
  const sourceType = /^\s*(import|export)\b/m.test(source)
    ? 'module'
    : 'script';
  let tree;
  try {
    tree = parse(source, { ecmaVersion: 'latest', sourceType });
  } catch (error) {
    return {
      errors: [
        {
          code: 'E001',
          reason: error.message,
          line: error.lineNumber,
          character: error.column,
        },
      ],
    };
  }
  const pending = [tree];
  while (pending.length) {
    const node = pending.pop();
    if (
      ['PropertyDefinition', 'StaticBlock', 'PrivateIdentifier'].includes(
        node.type,
      )
    ) {
      return { errors: [], syntaxOnly: true };
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const child of value) if (child?.type) pending.push(child);
      } else if (value?.type) pending.push(value);
    }
  }
  const JSHINT = jshint.JSHINT;
  JSHINT(source, {
    esversion: 11,
    module: sourceType === 'module',
    browser: true,
    devel: true,
    sub: true,
    undef: false,
  });
  return { errors: (JSHINT.data().errors ?? []).filter(Boolean) };
}
