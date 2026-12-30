import { StreamLanguage } from '@codemirror/language';
//Lists from the wikis
const keywords = new Set([
  'module',
  'func',
  'param',
  'result',
  'local',
  'global',
  'type',
  'import',
  'export',
  'memory',
  'table',
  'elem',
  'data',
  'tag',
  'mut',
  'start',
  'then',
  'else',
  'block',
  'loop',
  'if',
  'try',
  'catch',
  'catch_all',
  'delegate',
  'throw',
  'rethrow',
  'rec',
  'sub',
  'field',
  'struct',
  'array',
  'shared',
  'declare',
  'item',
]);

const operators = new Set([
  'unreachable',
  'nop',
  'block',
  'loop',
  'if',
  'else',
  'end',
  'br',
  'br_if',
  'br_table',
  'br_on_null',
  'br_on_non_null',
  'br_on_cast',
  'br_on_cast_fail',
  'return',
  'call',
  'call_indirect',
  'call_ref',
  'return_call',
  'return_call_indirect',
  'return_call_ref',
  'drop',
  'select',
  'throw',
  'throw_ref',
  'rethrow',
  'try',
  'try_table',
  'catch',
  'catch_all',
  'delegate',
  'atomic.fence',
]);

const valueTypes = new Set([
  'i8',
  'i16',
  'i32',
  'i64',
  'f16',
  'f32',
  'f64',
  'v128',
  'funcref',
  'externref',
  'exnref',
  'anyref',
  'eqref',
  'i31ref',
  'structref',
  'arrayref',
  'null',
  'nullref',
  'nullfuncref',
  'nullexternref',
  'nullexnref',
  'none',
  'nofunc',
  'noextern',
  'noexn',
  'nocont',
  'any',
  'eq',
  'i31',
  'extern',
  'exn',
  'cont',
]);

const dottedOperatorPrefixes = new Set([
  'i32',
  'i64',
  'f32',
  'f64',
  'v128',
  'i8x16',
  'i16x8',
  'i32x4',
  'i64x2',
  'f32x4',
  'f64x2',
  'i8x32',
  'i16x16',
  'i32x8',
  'i64x4',
  'f32x8',
  'f64x4',
  'local',
  'global',
  'table',
  'memory',
  'elem',
  'data',
  'ref',
  'struct',
  'array',
  'atomic',
  'cont',
]);

//Initialize the special possible chars
const decimalDigits = '[0-9](?:_?[0-9])*';
const hexadecimalDigits = '[0-9a-fA-F](?:_?[0-9a-fA-F])*';
const decimalNumber = `(?:${decimalDigits}(?:\\.(?:${decimalDigits})?)?|\\.${decimalDigits})(?:[eE][+-]?${decimalDigits})?`;
const hexadecimalNumber = `0[xX](?:${hexadecimalDigits}(?:\\.(?:${hexadecimalDigits})?)?|\\.${hexadecimalDigits})(?:[pP][+-]?${decimalDigits})?`;
const numberPattern = new RegExp(
  `[+-]?(?:${hexadecimalNumber}|${decimalNumber}|inf|nan(?::0[xX]${hexadecimalDigits})?)(?=$|[\\s();"])`,
  'i',
);
const attributePattern = /[A-Za-z_][A-Za-z0-9_-]*=/;

//don't break when block comments are encountered though probably somehwat rare.
function scanBlockComment(stream, state) {
  while (!stream.eol()) {
    if (stream.match('(;')) {
      state.blockCommentDepth += 1;
    } else if (stream.match(';)')) {
      state.blockCommentDepth -= 1;
      if (state.blockCommentDepth === 0) break;
    } else {
      stream.next();
    }
  }
  return 'comment';
}

//string search
function scanString(stream) {
  while (!stream.eol()) {
    const char = stream.next();
    if (char === '\\') {
      if (!stream.eol()) stream.next();
    } else if (char === '"') {
      break;
    }
  }
  return 'string';
}

function markListHead(state) {
  const index = state.listHeads.length - 1;
  if (index < 0) return false;
  const isHead = state.listHeads[index];
  state.listHeads[index] = false;
  return isHead;
}

//pick out "atoms" from the stream
function readAtom(stream) {
  while (!stream.eol()) {
    const char = stream.peek();
    if (
      /\s/.test(char) ||
      char === '(' ||
      char === ')' ||
      char === '"' ||
      char === ';'
    )
      break;
    stream.next();
  }
  return stream.current();
}

//detect and assign the style type to each atom
//note there are still possible problems with number literals cause wasm is a beast.
function tokenStyle(atom, isListHead) {
  if (atom.startsWith('$')) return 'variableName';
  if (valueTypes.has(atom)) return 'typeName';
  if (keywords.has(atom) || operators.has(atom)) return 'keyword';

  const dot = atom.indexOf('.');
  if (dot > 0 && dottedOperatorPrefixes.has(atom.slice(0, dot)))
    return 'keyword';
  if (isListHead) return 'keyword';
  return null;
}

//System in general here is a little scuffed, I need to read up on this kind of parser more.  Bearkirb
export const watLanguage = StreamLanguage.define({
  startState() {
    return { blockCommentDepth: 0, listHeads: [] };
  },

  copyState(state) {
    return {
      blockCommentDepth: state.blockCommentDepth,
      listHeads: [...state.listHeads],
    };
  },

  //Main code folding handling logic.  Fun stuff
  //Possible problems: multiline strings?
  //order might be screwed up with some edge cases
  //odd chars might cause the whole thing to bug out
  token(stream, state) {
    if (state.blockCommentDepth) return scanBlockComment(stream, state);
    if (stream.eatSpace()) return null;

    if (stream.match(';;')) {
      stream.skipToEnd();
      return 'comment';
    }
    if (stream.match('(;')) {
      state.blockCommentDepth = 1;
      return scanBlockComment(stream, state);
    }
    if (stream.peek() === '"') {
      markListHead(state);
      stream.next();
      return scanString(stream);
    }
    if (stream.peek() === '(') {
      markListHead(state);
      stream.next();
      state.listHeads.push(true);
      return 'bracket';
    }
    if (stream.peek() === ')') {
      stream.next();
      if (state.listHeads.length) state.listHeads.pop();
      return 'bracket';
    }
    if (stream.match(/@[A-Za-z_][A-Za-z0-9_.-]*/)) {
      markListHead(state);
      return 'meta';
    }
    if (stream.match(attributePattern)) {
      markListHead(state);
      return 'attributeName';
    }
    if (stream.match(numberPattern)) {
      markListHead(state);
      return 'number';
    }

    const atom = readAtom(stream);
    if (!atom) {
      stream.next();
      markListHead(state);
      return null;
    }
    return tokenStyle(atom, markListHead(state));
  },
});
