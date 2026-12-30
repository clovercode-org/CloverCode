import { parse } from 'espree';
import { analyze } from 'eslint-scope';
import { preparePjsFunctions } from './pjsFunctionUpdates.js';

const drawingCalls = new Set([
  'background',
  'fill',
  'stroke',
  'strokeWeight',
  'ellipse',
  'circle',
  'rect',
  'square',
  'line',
  'point',
  'triangle',
  'quad',
  'arc',
  'textSize',
  'textLeading',
  'translate',
  'rotate',
  'scale',
  'bezier',
  'vertex',
  'curveVertex',
  'bezierVertex',
  'text',
  'image',
]);

const binaryOperators = new Set([
  '+',
  '-',
  '*',
  '/',
  '%',
  '**',
  '<<',
  '>>',
  '>>>',
  '&',
  '|',
  '^',
]);
const runtimeNumbers = [
  'mouseX',
  'mouseY',
  'pmouseX',
  'pmouseY',
  'width',
  'height',
  'frameCount',
  'PI',
  'TWO_PI',
  'HALF_PI',
  'QUARTER_PI',
];

function expressionValue(node, names) {
  if (
    node.type === 'Literal' &&
    typeof node.value === 'number' &&
    Number.isFinite(node.value)
  )
    return node.value;
  if (
    node.type === 'Literal' &&
    (typeof node.value === 'string' ||
      typeof node.value === 'boolean' ||
      node.value === null)
  )
    return ['literal', node.value];
  if (node.type === 'Identifier' && names.has(node.name))
    return ['variable', node.name];
  if (
    node.type === 'UnaryExpression' &&
    ['+', '-', '~'].includes(node.operator)
  ) {
    const value = expressionValue(node.argument, names);
    if (value !== null) return ['unary', node.operator, value];
  }
  if (node.type === 'BinaryExpression' && binaryOperators.has(node.operator)) {
    const left = expressionValue(node.left, names);
    const right = expressionValue(node.right, names);
    if (left !== null && right !== null)
      return ['binary', node.operator, left, right];
  }
  return null;
}

let cachedPlan = null;

export function prepareLiveValues(source, renderer) {
  if (cachedPlan?.source === source && cachedPlan.renderer === renderer)
    return cachedPlan.plan;
  const plan = buildLiveValues(source, renderer);
  // React development checks and explicit Restart can request the identical plan.
  // Keep just one large source rather than an unbounded cache of project code.
  if (source.length >= 30000) cachedPlan = { source, renderer, plan };
  return plan;
}

function buildLiveValues(source, renderer) {
  try {
    // Canvas 2D runs in a worker, not the window receiving live-value messages.
    if (
      renderer === 'ctx2d' ||
      (!renderer && /^\/\/\/renderer:ctx2d\s*$/m.test(source))
    )
      return null;
    const tree = parse(source, {
      ecmaVersion: 'latest',
      sourceType: 'script',
      range: true,
    });
    const scopes = analyze(tree, {
      ecmaVersion: 2022,
      sourceType: 'script',
    }).scopes;
    let name = '__cloverLiveValues';
    while (source.includes(name)) name += '_';
    const slots = [];
    const runtimeRanges = [];
    const callbacks = new Set([
      'draw',
      'mouseClicked',
      'mousePressed',
      'mouseReleased',
      'mouseMoved',
      'mouseDragged',
      'mouseOver',
      'mouseOut',
      'mouseScrolled',
      'mouseWheel',
      'keyPressed',
      'keyReleased',
      'keyTyped',
      'touchStart',
      'touchEnd',
      'touchMove',
      'touchCancel',
      'touchStarted',
      'touchMoved',
      'touchEnded',
    ]);
    function findFunctions(node, parent) {
      if (!node || typeof node !== 'object' || !node.type) return;
      if (/Function/.test(node.type)) {
        const callback =
          node.id?.name ||
          (parent?.type === 'VariableDeclarator' ? parent.id.name : null) ||
          (parent?.type === 'AssignmentExpression' &&
          parent.left.type === 'Identifier'
            ? parent.left.name
            : null);
        if (callbacks.has(callback)) runtimeRanges.push([node.start, node.end]);
      }
      for (const value of Object.values(node)) {
        if (Array.isArray(value))
          value.forEach((child) => findFunctions(child, node));
        else if (value && typeof value === 'object') findFunctions(value, node);
      }
    }
    findFunctions(tree);
    const insideRuntime = (node) =>
      runtimeRanges.some(([from, to]) => node.start >= from && node.end <= to);
    const mutableInitializers = new Map();
    const hasStartupExecution = tree.body.some((statement) => {
      if (['FunctionDeclaration', 'EmptyStatement'].includes(statement.type))
        return false;
      if (statement.type === 'VariableDeclaration')
        return statement.declarations.some(
          (item) =>
            item.init &&
            !/FunctionExpression$/.test(item.init.type) &&
            expressionValue(item.init, new Set()) === null,
        );
      if (statement.type === 'ExpressionStatement') {
        const expression = statement.expression;
        return !(
          expression.type === 'AssignmentExpression' &&
          /FunctionExpression$/.test(expression.right.type)
        );
      }
      return true;
    });
    for (const statement of tree.body) {
      if (hasStartupExecution) break;
      if (
        statement.type !== 'VariableDeclaration' ||
        statement.kind === 'const'
      )
        continue;
      for (const declaration of statement.declarations) {
        if (declaration.id.type !== 'Identifier' || !declaration.init) continue;
        const variable = scopes
          .flatMap((scope) => scope.variables)
          .find((item) => item.identifiers.includes(declaration.id));
        // Startup reads/writes may initialize dependent state. Do not silently leave it stale.
        const startupUse = variable?.references.some(
          (reference) =>
            !reference.init && !insideRuntime(reference.identifier),
        );
        if (!variable || variable.defs.length !== 1 || startupUse) continue;
        if (expressionValue(declaration.init, new Set()) !== null)
          mutableInitializers.set(declaration.init, declaration.id.name);
      }
    }
    const replayCalls = new Set([
      ...drawingCalls,
      'noStroke',
      'noFill',
      'smooth',
    ]);
    const replayStatements = tree.body.filter((statement) => {
      const call =
        statement.type === 'ExpressionStatement' ? statement.expression : null;
      return (
        call?.type === 'CallExpression' &&
        call.callee.type === 'Identifier' &&
        replayCalls.has(call.callee.name) &&
        !['translate', 'rotate', 'scale'].includes(call.callee.name) &&
        call.arguments.every(
          (arg) =>
            arg.type === 'Literal' ||
            (arg.type === 'UnaryExpression' &&
              ['-', '+'].includes(arg.operator) &&
              arg.argument.type === 'Literal'),
        )
      );
    });
    const replayNodes = new Set(
      replayStatements.map((statement) => statement.expression),
    );
    let dynamic = false;
    function addSlot(arg, replay, binding) {
      const names = new Set(binding ? [] : runtimeNumbers);
      for (const scope of scopes) {
        if (
          !binding &&
          scope.block.start <= arg.start &&
          scope.block.end >= arg.end
        ) {
          scope.variables.forEach((variable) => {
            if (variable.name !== 'arguments') names.add(variable.name);
          });
        }
      }
      const value = expressionValue(arg, names);
      if (value !== null)
        slots.push({
          from: arg.start,
          to: arg.end,
          value,
          names: [...names].sort(),
          replay,
          binding,
        });
    }
    function visit(node, inFunction = false) {
      if (!node || typeof node !== 'object' || !node.type) return;
      if (
        node.type === 'WithStatement' ||
        (node.type === 'CallExpression' && node.callee.name === 'eval')
      )
        dynamic = true;
      const nested = inFunction || /Function/.test(node.type);
      if (
        (inFunction || replayNodes.has(node)) &&
        node.type === 'CallExpression' &&
        node.callee.type === 'Identifier' &&
        drawingCalls.has(node.callee.name)
      ) {
        const args =
          node.callee.name === 'image'
            ? node.arguments.slice(1)
            : node.arguments;
        args.forEach((arg) => addSlot(arg, replayNodes.has(node)));
      }
      if (inFunction && node.type === 'AssignmentExpression' && node.right)
        addSlot(node.right, false);
      if (inFunction && node.type === 'VariableDeclarator' && node.init)
        addSlot(node.init, false);
      if (
        !inFunction &&
        node.type === 'VariableDeclarator' &&
        mutableInitializers.has(node.init)
      )
        addSlot(node.init, false, mutableInitializers.get(node.init));
      for (const value of Object.values(node)) {
        if (Array.isArray(value))
          value.forEach((child) => visit(child, nested));
        else if (value && typeof value === 'object') visit(value, nested);
      }
    }
    visit(tree);
    const hotFunctions = dynamic ? null : preparePjsFunctions(source, renderer);
    if (dynamic || (!slots.length && !hotFunctions)) return null;
    slots.sort((a, b) => a.from - b.from);
    let instrumented = '',
      offset = 0;
    const parts = [];
    const resolvers = new Map();
    const insertions = new Map();
    const scopeBody = (scope) => {
      const block = scope?.block;
      return block?.type === 'Program' || block?.type === 'BlockStatement'
        ? block
        : /Function/.test(block?.type ?? '') &&
            block.body?.type === 'BlockStatement'
          ? block.body
          : null;
    };
    function sharedResolver(scope) {
      if (resolvers.has(scope)) return resolvers.get(scope);
      const body = scopeBody(scope);
      if (!body) return null;
      let parent = scope.upper;
      while (parent && (!scopeBody(parent) || scopeBody(parent) === body))
        parent = parent.upper;
      const inherited = parent ? sharedResolver(parent) : null;
      const names = new Set(inherited?.names ?? runtimeNumbers);
      const visible = new Set(runtimeNumbers);
      for (let current = scope; current; current = current.upper) {
        current.variables.forEach((variable) => {
          if (variable.name !== 'arguments') visible.add(variable.name);
        });
      }
      const declaredHere = new Set();
      for (
        let current = scope;
        current && current !== parent;
        current = current.upper
      ) {
        current.variables.forEach((variable) =>
          declaredHere.add(variable.name),
        );
      }
      const own = [...visible]
        .filter(
          (identifier) =>
            declaredHere.has(identifier) || !inherited?.names.has(identifier),
        )
        .sort();
      own.forEach((identifier) => names.add(identifier));
      const resolver = { name: `${name}Scope${resolvers.size}`, names };
      resolvers.set(scope, resolver);
      const cases = own
        .map(
          (identifier) =>
            `case ${JSON.stringify(identifier)}:return ${identifier};`,
        )
        .join('');
      const fallback = inherited ? `return ${inherited.name}(${name}Key);` : '';
      const at = body.type === 'Program' ? body.end : body.end - 1;
      const declaration = `\nfunction ${resolver.name}(${name}Key){switch(${name}Key){${cases}}${fallback}}\n`;
      insertions.set(at, (insertions.get(at) ?? '') + declaration);
      return resolver;
    }
    const readSlot = (slot, index) => {
      const scope = scopes
        .filter(
          (item) => item.block.start <= slot.from && item.block.end >= slot.to,
        )
        .sort(
          (a, b) => a.block.end - a.block.start - (b.block.end - b.block.start),
        )[0];
      const body = scopeBody(scope);
      // Share lexical readers once per scope, instead of duplicating every visible
      // variable thousands of times. Loop/default-parameter scopes retain inline readers.
      if (
        body &&
        ['Program', 'BlockStatement'].includes(body.type) &&
        slot.from >= body.start &&
        slot.to <= body.end
      ) {
        return `${name}Read(${index},${sharedResolver(scope).name})`;
      }
      let parent = scope?.upper;
      while (parent && !scopeBody(parent)) parent = parent.upper;
      const inherited = parent ? sharedResolver(parent) : null;
      const declaredHere = new Set();
      for (
        let current = scope;
        current && current !== parent;
        current = current.upper
      ) {
        current.variables.forEach((variable) =>
          declaredHere.add(variable.name),
        );
      }
      const inlineCases = slot.names
        .filter(
          (identifier) =>
            declaredHere.has(identifier) || !inherited?.names.has(identifier),
        )
        .map(
          (identifier) =>
            `case ${JSON.stringify(identifier)}:return ${identifier};`,
        )
        .join('');
      const fallback = inherited ? `return ${inherited.name}(${name}Key);` : '';
      return `${name}Read(${index},function(${name}Key){switch(${name}Key){${inlineCases}}${fallback}})`;
    };
    const replacements = slots.map(readSlot);
    const declarations = [];
    slots.forEach((slot, index) => {
      const part = source.slice(offset, slot.from);
      parts.push(part);
      declarations.push({
        from: slot.from,
        to: slot.to,
        text: replacements[index],
      });
      offset = slot.to;
    });
    parts.push(source.slice(offset));
    insertions.forEach((text, at) =>
      declarations.push({ from: at, to: at, text }),
    );
    offset = 0;
    const chunks = [];
    for (const edit of declarations.sort((a, b) => a.from - b.from)) {
      chunks.push(source.slice(offset, edit.from), edit.text);
      offset = edit.to;
    }
    chunks.push(source.slice(offset));
    instrumented = chunks.join('');
    const setters = slots.flatMap((slot, index) =>
      slot.binding ? [`${index}:function(value){${slot.binding}=value;}`] : [],
    );
    if (setters.length)
      instrumented += `\nwindow[${JSON.stringify(name + 'Setters')}] = {${setters.join(',')}};`;
    if (slots.some((slot) => slot.replay)) {
      const replay = replayStatements
        .map((statement) => {
          let text = source.slice(statement.start, statement.end);
          for (let index = slots.length - 1; index >= 0; index--) {
            const slot = slots[index];
            if (slot.from < statement.start || slot.to > statement.end)
              continue;
            text =
              text.slice(0, slot.from - statement.start) +
              replacements[index] +
              text.slice(slot.to - statement.start);
          }
          return text;
        })
        .join('\n');
      instrumented += `\nwindow[${JSON.stringify(name + 'Replay')}] = function() {\n${replay}\n};`;
    }
    if (hotFunctions) instrumented += hotFunctions.bootstrap;
    return {
      source: instrumented,
      name,
      parts,
      values: slots.map((slot) => slot.value),
      replaySlots: slots.map((slot) => slot.replay),
      bindings: slots.map((slot) => slot.binding ?? null),
      hotFunctions,
    };
  } catch {
    return null;
  }
}

// match only existing numeric slots; all surrounding code must stay identical
export function matchLiveValues(plan, source) {
  if (!plan?.parts) return null;
  // Expression slots need scope-aware analysis rather than the literal fast path.
  if (plan.values.some(Array.isArray)) return null;
  const number = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
  const values = [];
  let offset = 0;
  for (let index = 0; index < plan.parts.length; index++) {
    const part = plan.parts[index];
    if (!source.startsWith(part, offset)) return null;
    offset += part.length;
    if (index === plan.parts.length - 1) break;
    number.lastIndex = offset;
    const match = number.exec(source);
    if (!match || !Number.isFinite(Number(match[0]))) return null;
    values.push(Number(match[0]));
    offset = number.lastIndex;
  }
  return offset === source.length ? { ...plan, values } : null;
}

export function liveValuesScript(plan) {
  if (!plan) return '';
  return `<script>(() => {
    const name = ${JSON.stringify(plan.name)};
    const values = window[name] = ${JSON.stringify(plan.values).replace(/</g, '\\u003c')};
    const unary = { '+': a => +a, '-': a => -a, '~': a => ~a };
    const binary = {
      '+': (a, b) => a + b, '-': (a, b) => a - b,
      '*': (a, b) => a * b, '/': (a, b) => a / b,
      '%': (a, b) => a % b, '**': (a, b) => a ** b,
      '<<': (a, b) => a << b, '>>': (a, b) => a >> b,
      '>>>': (a, b) => a >>> b, '&': (a, b) => a & b,
      '|': (a, b) => a | b, '^': (a, b) => a ^ b,
    };
    function valid(value, depth = 0) {
      if (depth > 32) return false;
      if (typeof value === 'number') return Number.isFinite(value);
      if (!Array.isArray(value)) return false;
      if (value[0] === 'literal') return value.length === 2 && (typeof value[1] === 'string' || typeof value[1] === 'boolean' || value[1] === null);
      if (value[0] === 'variable') return value.length === 2 && typeof value[1] === 'string';
      if (value[0] === 'unary') return value.length === 3 && Object.hasOwn(unary, value[1]) && valid(value[2], depth + 1);
      return value[0] === 'binary' && value.length === 4 && Object.hasOwn(binary, value[1]) && valid(value[2], depth + 1) && valid(value[3], depth + 1);
    }
    function evaluate(value, read) {
      if (typeof value === 'number') return value;
      if (value[0] === 'literal') return value[1];
      if (value[0] === 'variable') return read(value[1]);
      if (value[0] === 'unary') return unary[value[1]](evaluate(value[2], read));
      return binary[value[1]](evaluate(value[2], read), evaluate(value[3], read));
    }
    window[name + 'Read'] = (index, read) => evaluate(values[index], read);
    window.addEventListener('message', event => {
      if (event.source !== parent || event.data?.type !== 'clover:live-values' || event.data.name !== name) return;
      const next = event.data.values;
      if (!Array.isArray(next) || next.length !== values.length || !next.every(value => valid(value))) return;
      const replaySlots = ${JSON.stringify(plan.replaySlots ?? [])};
      const changed = next.map((value, index) => JSON.stringify(value) !== JSON.stringify(values[index]));
      const bindings = ${JSON.stringify(plan.bindings ?? [])};
      const setters = window[name + 'Setters'];
      if (changed.some((change, index) => change && bindings[index] && typeof setters?.[index] !== 'function')) return;
      const replay = changed.some((change, index) => change && replaySlots[index]);
      // Update only edited initializers, never reset the rest of the live game state.
      next.forEach((value, index) => {
        if (changed[index] && bindings[index]) setters[index](evaluate(value, () => undefined));
      });
      next.forEach((value, index) => { values[index] = value; });
      if (replay && typeof window[name + 'Replay'] === 'function') window[name + 'Replay']();
      parent.postMessage({ type: 'clover:live-values-applied', requestId: event.data.requestId }, '*');
    });
  })();</script>`;
}
