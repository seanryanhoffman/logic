import type { Tree } from '../automata/grammar';
import type { Expr, Program, Stmt } from './read';

const tidy = (n: string) => n.replace(/ end \d+$/, ' end');
/** The trees of Sprig as pictures: a sign on top, what it joins below. */
export function treeOfExpr(e: Expr): Tree {
  switch (e.k) {
    case 'num': return String(e.n);
    case 'bool': return String(e.v);
    case 'text': return `"${e.s}"`;
    case 'name': return tidy(e.name);
    case 'list': return e.items.length ? { kind: '[ ]', kids: e.items.map(treeOfExpr) } : '[]';
    case 'un': return { kind: e.op, kids: [treeOfExpr(e.a)] };
    case 'bin': return { kind: e.op, kids: [treeOfExpr(e.a), treeOfExpr(e.b)] };
    case 'call': return e.args.length ? { kind: `${e.f}()`, kids: e.args.map(treeOfExpr) } : `${e.f}()`;
    case 'place': return { kind: '[i]', kids: [treeOfExpr(e.a), treeOfExpr(e.i)] };
  }
}
const block = (kind: string, body: readonly Stmt[]): Tree => (body.length ? { kind, kids: body.map(treeOfStmt) } : kind);
export function treeOfStmt(s: Stmt): Tree {
  switch (s.k) {
    case 'let': return { kind: 'let', kids: [tidy(s.name), treeOfExpr(s.e)] };
    case 'set': return { kind: '=', kids: [tidy(s.name), treeOfExpr(s.e)] };
    case 'put': return { kind: '=', kids: [{ kind: '[i]', kids: [treeOfExpr(s.a), treeOfExpr(s.i)] }, treeOfExpr(s.e)] };
    case 'if': return { kind: 'if', kids: [treeOfExpr(s.c), block('then', s.yes), ...(s.no ? [block('else', s.no)] : [])] };
    case 'while': return { kind: 'while', kids: [treeOfExpr(s.c), block('do', s.body)] };
    case 'return': return s.e ? { kind: 'return', kids: [treeOfExpr(s.e)] } : 'return';
    case 'do': return treeOfExpr(s.e);
    case 'block': return block('{ }', s.body);
  }
}
export function treeOf(p: Program): Tree {
  const kids: Tree[] = [...p.fns.map((f): Tree => ({ kind: `fn ${f.name}`, kids: [...(f.params.length ? [f.params.join(', ')] : []), block('body', f.body)] })), ...p.main.map(treeOfStmt)];
  return kids.length === 1 ? kids[0]! : { kind: 'program', kids };
}
