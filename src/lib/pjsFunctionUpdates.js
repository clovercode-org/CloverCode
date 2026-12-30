import { parse } from 'espree';
import { analyze } from 'eslint-scope';
import { compilePjs } from './compilePjs.js';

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
  'keyPressed',
  'keyReleased',
  'keyTyped',
  'touchStart',
  'touchEnd',
  'touchMove',
  'touchCancel',
]);

/** Existing top-level PJS functions can be swapped without rerunning the sketch. */
export function preparePjsFunctions(source, renderer) {
  if (
    renderer
      ? renderer !== 'pjs'
      : !/^\/\/\/renderer:(pjs|legacy)\s*$/m.test(source)
  )
    return null;
  try {
    const tree = parse(source, {
      ecmaVersion: 2022,
      sourceType: 'script',
      range: true,
    });
    const scope = analyze(tree, {
      ecmaVersion: 2022,
      sourceType: 'script',
    }).globalScope;
    const functions = [];
    const add = (name, node) => {
      if (
        node.async ||
        node.generator ||
        functions.some((item) => item.name === name)
      )
        return;
      functions.push({ name, node });
    };
    for (const statement of tree.body) {
      if (statement.type === 'FunctionDeclaration')
        add(statement.id.name, statement);
      if (
        statement.type === 'VariableDeclaration' &&
        statement.kind !== 'const'
      ) {
        for (const item of statement.declarations) {
          if (
            item.id.type === 'Identifier' &&
            item.init?.type === 'FunctionExpression'
          )
            add(item.id.name, item.init);
        }
      }
      const expression =
        statement.type === 'ExpressionStatement' ? statement.expression : null;
      if (
        expression?.type === 'AssignmentExpression' &&
        expression.operator === '=' &&
        expression.left.type === 'Identifier' &&
        callbacks.has(expression.left.name) &&
        expression.right.type === 'FunctionExpression'
      )
        add(expression.left.name, expression.right);
    }
    const candidates = functions.filter((item) => {
      const variable = scope.set.get(item.name);
      return (
        !variable ||
        (variable.defs.length === 1 &&
          variable.references.every(
            (reference) =>
              reference.init ||
              (!reference.isWrite() &&
                functions.some(
                  (fn) =>
                    reference.identifier.start >= fn.node.start &&
                    reference.identifier.end <= fn.node.end,
                )),
          ))
      );
    });
    if (!candidates.length || scope.set.has('window')) return null;
    let name = '__cloverHotFunctions';
    while (source.includes(name)) name += '_';
    const localNames = [
      ...scope.variables.map((variable) => variable.name),
      ...candidates.map((item) => item.name),
    ];
    const getters = [...new Set(localNames)]
      .map((id) => `case ${JSON.stringify(id)}:return ${id};`)
      .join('');
    const writable = new Set(
      scope.variables
        .filter((variable) =>
          variable.defs.every(
            (def) => def.kind !== 'const' && def.type !== 'ClassName',
          ),
        )
        .map((variable) => variable.name),
    );
    candidates.forEach((item) => writable.add(item.name));
    const setters = [...writable]
      .map((id) => `case ${JSON.stringify(id)}:${id}=${name}Value;return true;`)
      .join('');
    const originals = candidates
      .map((item) => `${JSON.stringify(item.name)}:${item.name}`)
      .join(',');
    const wrappers = candidates
      .map(
        (item) => `${item.name}=function(...args){
      const target=${name}.targets[${JSON.stringify(item.name)}];
      return new.target ? Reflect.construct(target,args,new.target) : target.apply(this,args);
    };`,
      )
      .join('\n');
    const bootstrap = `\n(function(${name},read,write){
      const locals=new Set(${JSON.stringify([...new Set(localNames)])});
      const processing=this;
      window.addEventListener('message',event=>{
        if(event.source!==parent || event.data?.type!=='clover:pjs-functions' || event.data.name!==${JSON.stringify(name)})return;
        let applied=false;
        try {
          const patches=event.data.functions;
          if(!Array.isArray(patches) || patches.length!==Object.keys(${name}.targets).length)throw Error('Invalid functions');
          const replacements={};
          for(const patch of patches){
            if(!Object.hasOwn(${name}.targets,patch.name) || typeof patch.compiled!=='string')throw Error('Invalid function');
            let replacement;
            const globals=new Proxy(window,{
              get(target,key){return locals.has(key)?read(key):Reflect.get(target,key);},
              set(target,key,value){if(key===${JSON.stringify(name + 'Candidate')}){replacement=value;return true;}
                if(locals.has(key)){if(!write(key,value))throw TypeError('Read-only binding');return true;}
                return Reflect.set(target,key,value);}
            });
            new Function('return ('+patch.compiled+')')()(processing,globals);
            if(typeof replacement!=='function')throw Error('Missing function');
            replacements[patch.name]=replacement;
          }
          Object.assign(${name}.targets,replacements);
          applied=true;
        }catch(error){console.warn('Function edit requires restart',error);}
        parent.postMessage({type:'clover:pjs-functions-applied',requestId:event.data.requestId,applied},'*');
      });
    }).call(this,window[${JSON.stringify(name)}]={targets:{${originals}}},
      function(${name}Key){switch(${name}Key){${getters}}},
      function(${name}Key,${name}Value){switch(${name}Key){${setters}}return false;});
    (function(${name}){${wrappers}})(window[${JSON.stringify(name)}]);`;
    let shape = '',
      offset = 0;
    const patches = [];
    for (const item of candidates.sort((a, b) => a.node.start - b.node.start)) {
      shape +=
        source.slice(offset, item.node.start) + `function ${item.name}(){}`;
      offset = item.node.end;
      const expression = source.slice(item.node.start, item.node.end);
      const compiled = compilePjs(`${name}Candidate=(${expression});`, {
        localNames,
      });
      if (!compiled) return null;
      patches.push({ name: item.name, compiled });
    }
    shape += source.slice(offset);
    return { name, shape, functions: patches, bootstrap };
  } catch {
    return null;
  }
}
