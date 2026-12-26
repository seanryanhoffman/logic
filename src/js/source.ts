import { parse, type AnyNode, type Program } from 'acorn';

// What has to be known about a program before it runs: which names it uses, its imports and exports,
// and where its loops are.

const OPTIONS = { ecmaVersion: 2025, sourceType: 'module', locations: true, allowAwaitOutsideFunction: true } as const;

/** The program as a tree; null when it isn't JavaScript (the engine then says what's wrong). */
export function treeOf(source: string): Program | null {
  try {
    return parse(source, OPTIONS);
  } catch {
    return null;
  }
}

export interface SyntaxProblem { text: string; line: number; col: number }
/** What stops a page's script from being JavaScript, or null. */
export function syntaxProblem(source: string): SyntaxProblem | null {
  try {
    parse(source, OPTIONS);
    return null;
  } catch (e) {
    const x = e as Error & { loc?: { line: number; column: number } };
    return { text: x.message.replace(/ \(\d+:\d+\)$/, ''), line: x.loc?.line ?? 0, col: (x.loc?.column ?? 0) + 1 };
  }
}

export const isExpression = (source: string): boolean => {
  const t = treeOf(`(${source}\n)`);
  return t !== null && t.body.length === 1 && t.body[0]!.type === 'ExpressionStatement';
};

/** Every node of the tree, the outer ones first. */
function* nodes(n: AnyNode): Generator<AnyNode> {
  yield n;
  for (const v of Object.values(n) as unknown[]) {
    for (const x of Array.isArray(v) ? v : [v]) if (x && typeof x === 'object' && typeof (x as AnyNode).type === 'string') yield* nodes(x as AnyNode);
  }
}

const WORD: Partial<Record<AnyNode['type'], string>> = {
  ForStatement: 'for', ForOfStatement: 'for', ForInStatement: 'for', WhileStatement: 'while', DoWhileStatement: 'while',
  IfStatement: 'if', ConditionalExpression: '?', ClassDeclaration: 'class', SwitchStatement: 'switch', SpreadElement: '...',
};

/** The first of `names` the program uses: a name, a property, a kind of statement, an operator, `let` or `var`. */
export function uses(source: string, names: readonly string[]): { name: string; line: number } | null {
  const t = treeOf(source);
  if (!t || !names.length) return null;
  for (const n of nodes(t)) {
    const word = n.type === 'Identifier' ? n.name
      : n.type === 'VariableDeclaration' ? n.kind
      : n.type === 'BinaryExpression' || n.type === 'LogicalExpression' || n.type === 'AssignmentExpression' ? n.operator
      : WORD[n.type];
    if (word && names.includes(word)) return { name: word, line: n.loc!.start.line };
  }
  return null;
}

function replace(source: string, changes: { from: number; to: number; text: string }[]): string {
  let out = source;
  for (const c of [...changes].sort((a, b) => b.from - a.from)) {
    // As many lines as before, so the line numbers in errors stay right.
    const lost = out.slice(c.from, c.to).split('\n').length - c.text.split('\n').length;
    out = out.slice(0, c.from) + c.text + '\n'.repeat(Math.max(0, lost)) + out.slice(c.to);
  }
  return out;
}

/** A module's text made ready to run as the main program, so that its names can be asked about afterwards. */
export function asMain(source: string): string {
  if (!/\b(import|export)\b/.test(source)) return source;
  const t = treeOf(source);
  if (!t) return source;
  return replace(source, t.body.flatMap((n) => {
    if (n.type === 'ImportDeclaration') {
      const from = `await import(${JSON.stringify(n.source.value)})`;
      const all = n.specifiers.find((s) => s.type === 'ImportNamespaceSpecifier');
      const name = (x: { type: string; name?: string; value?: unknown }) => (x.type === 'Identifier' ? x.name! : JSON.stringify(x.value));
      const some = n.specifiers.flatMap((s) => (s.type === 'ImportDefaultSpecifier' ? [`default: ${s.local.name}`] : s.type === 'ImportSpecifier' ? [`${name(s.imported)}: ${s.local.name}`] : []));
      return [{ from: n.start, to: n.end, text: all ? `const ${all.local.name} = ${from};` : some.length ? `const {${some.join(', ')}} = ${from};` : `${from};` }];
    }
    if (n.type === 'ExportNamedDeclaration') return [{ from: n.start, to: n.declaration ? n.declaration.start : n.end, text: n.declaration ? '' : ';' }];
    if (n.type === 'ExportDefaultDeclaration') {
      const d = n.declaration;
      const named = (d.type === 'FunctionDeclaration' || d.type === 'ClassDeclaration') && d.id;
      return [{ from: n.start, to: d.start, text: named ? '' : 'void ' }];
    }
    return [];
  }));
}

/** Puts a call at the start of every loop's body, so that a page's script that never ends can be stopped. */
export function guarded(source: string, call: string): string {
  const t = treeOf(source);
  if (!t) return source;
  const changes: { from: number; to: number; text: string }[] = [];
  for (const n of nodes(t)) {
    if (n.type !== 'ForStatement' && n.type !== 'ForOfStatement' && n.type !== 'ForInStatement' && n.type !== 'WhileStatement' && n.type !== 'DoWhileStatement') continue;
    const b = n.body;
    if (b.type === 'BlockStatement') changes.push({ from: b.start + 1, to: b.start + 1, text: `${call};` });
    else changes.push({ from: b.start, to: b.start, text: `{${call};` }, { from: b.end, to: b.end, text: '}' });
  }
  // From the back; at the same place, a closing bracket before the next opening one.
  let out = source;
  for (const c of changes.sort((a, b) => b.from - a.from || (a.text === '}' ? 1 : -1))) out = out.slice(0, c.from) + c.text + out.slice(c.from);
  return out;
}

/** What stands before the place of an error: what was called there, or what a property was read from. */
export function before(source: string, line: number, col: number): string | null {
  const t = treeOf(source);
  if (!t) return null;
  const at = source.split('\n').slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0) + col - 1;
  let best: { start: number; end: number } | null = null;
  for (const n of nodes(t)) {
    const part = n.type === 'CallExpression' || n.type === 'NewExpression' ? n.callee : n.type === 'MemberExpression' ? n.object : null;
    if (part && at >= part.end && at <= part.end + 1 && at < n.end && (!best || part.end > best.end || (part.end === best.end && part.start < best.start))) best = part;
  }
  const text = best && source.slice(best.start, best.end);
  return text && text.length <= 40 && !text.includes('\n') ? text : null;
}
