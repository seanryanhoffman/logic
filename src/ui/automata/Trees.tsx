import { useMemo } from 'react';
import type { Tree } from '../../automata/grammar';

interface Put { label: string; x: number; y: number; leaf: boolean; from?: [number, number] }

/** A tree with its root on top and the word along the bottom of its branches. */
export function TreeView({ tree }: { tree: Tree }) {
  const { put, width, height } = useMemo(() => {
    const out: Put[] = [];
    let at = 0;
    let deep = 0;
    const wide = (s: string) => [...s].length * 8 + 14;
    const place = (t: Tree, depth: number): Put => {
      deep = Math.max(deep, depth);
      const label = typeof t === 'string' ? t : t.kind;
      const y = 14 + depth * 42;
      const kids = typeof t === 'string' ? [] : t.kids.length ? t.kids : ['ε'];
      let me: Put;
      if (!kids.length) { const w = Math.max(24, wide(label)); me = { label, x: at + w / 2, y, leaf: true }; at += w; out.push(me); return me; }
      const begin = at;
      const below = kids.map((k) => place(k, depth + 1));
      if (at - begin < wide(label)) { const add = wide(label) - (at - begin); at += add; }
      me = { label, x: (below[0]!.x + below.at(-1)!.x) / 2, y, leaf: false };
      below.forEach((k) => { k.from = [me.x, me.y]; });
      out.push(me);
      return me;
    };
    place(tree, 0);
    const left = Math.min(...out.map((p) => p.x - wide(p.label) / 2));
    return { put: out.map((p) => ({ ...p, x: p.x - left, ...(p.from && { from: [p.from[0] - left, p.from[1]] as [number, number] }) })), width: Math.max(...out.map((p) => p.x + wide(p.label) / 2)) - left, height: 28 + deep * 42 };
  }, [tree]);
  return (
    <div className="chip-scroll">
      <svg className="tree-svg" style={{ width, minWidth: Math.round(width * 0.8) }} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Its tree" data-testid="tree">
        {put.map((p, i) => p.from && <line key={i} x1={p.from[0]} y1={p.from[1] + 9} x2={p.x} y2={p.y - 11} />)}
        {put.map((p, i) => <text key={i} className={p.leaf ? 'leaf' : ''} x={p.x} y={p.y + 5}>{p.label}</text>)}
      </svg>
    </div>
  );
}
