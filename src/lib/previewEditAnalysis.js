import { parse } from 'espree';
import { prepareLiveValues } from './livePreviewValues.js';

// ASTs retain automatic-semicolon-insertion, strings, regexes and template text.
// Renderer/font directives are comments, but still affect the runtime environment.
function signature(source) {
  const tree = parse(source, { ecmaVersion: 'latest', sourceType: 'script' });
  const directives = source
    .split('\n')
    .filter((line) => /^\s*\/\/\//.test(line));
  const syntax = JSON.stringify(tree, function (key, value) {
    if (
      ['start', 'end', 'range', 'loc'].includes(key) ||
      (key === 'raw' && this.type === 'Literal')
    )
      return undefined;
    if (typeof value === 'bigint') return { bigint: String(value) };
    return value;
  });
  return JSON.stringify([directives, syntax]);
}

export function analyzePreviewEdit(source, baseline, previousPlan, renderer) {
  let current;
  try {
    current = signature(source);
  } catch {
    // Keep the last working program while the user is part-way through an edit.
    return { unchanged: false, valid: false, plan: null };
  }
  try {
    // The initial render and metadata-only updates must not rebuild a large plan.
    if (source === baseline || current === signature(baseline)) {
      return {
        unchanged: true,
        valid: true,
        plan: null,
        functions: previousPlan?.hotFunctions ?? null,
      };
    }
  } catch {
    // A valid edit can replace an invalid baseline below.
  }
  const plan = prepareLiveValues(source, renderer);
  try {
    const functions =
      plan?.hotFunctions &&
      previousPlan?.hotFunctions &&
      plan.hotFunctions.name === previousPlan.hotFunctions.name &&
      signature(plan.hotFunctions.shape) ===
        signature(previousPlan.hotFunctions.shape)
        ? plan.hotFunctions
        : null;
    if (current === signature(baseline))
      return { unchanged: true, valid: true, plan: null, functions };
    const compatible = Boolean(
      plan &&
      previousPlan &&
      plan.name === previousPlan.name &&
      signature(plan.source) === signature(previousPlan.source),
    );
    return { unchanged: false, valid: true, compatible, plan, functions };
  } catch {
    // A broken baseline must not prevent the next valid edit from recovering it.
    return { unchanged: false, valid: true, compatible: false, plan };
  }
}
