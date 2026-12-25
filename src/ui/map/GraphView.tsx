import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface GraphNode {
  id: string;
  title: string;
  status: 'new' | 'learning' | 'known' | 'planned';
  needs: string[];
  here?: boolean;
}

export const STATUS_TEXT: Record<GraphNode['status'], string> = {
  new: 'not started',
  learning: 'learning',
  known: 'known',
  planned: 'not built yet',
};

interface Line { from: string; to: string; d: string }

/** Rows of nodes with a line from each node up to what it needs. Choosing one lights up its links. */
export function GraphView({ rows, selected, onSelect }: { rows: { label?: string; nodes: GraphNode[] }[]; selected: string | null; onSelect: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<Line[]>([]);

  const measure = useCallback(() => {
    const root = box.current;
    if (!root) return;
    const o = root.getBoundingClientRect();
    const at = new Map<string, DOMRect>();
    root.querySelectorAll<HTMLElement>('[data-node]').forEach((el) => at.set(el.dataset.node!, el.getBoundingClientRect()));
    const out: Line[] = [];
    for (const n of rows.flatMap((r) => r.nodes)) {
      const b = at.get(n.id);
      for (const need of n.needs) {
        const a = at.get(need);
        if (!a || !b) continue;
        const x1 = a.left + a.width / 2 - o.left;
        const x2 = b.left + b.width / 2 - o.left;
        if (Math.abs(a.top - b.top) < 4) {
          // Same line of the page: an arc under both.
          const y = a.bottom - o.top;
          out.push({ from: need, to: n.id, d: `M${x1} ${y} C${x1} ${y + 9} ${x2} ${y + 9} ${x2} ${y}` });
        } else {
          const y1 = a.bottom - o.top;
          const y2 = b.top - o.top;
          const bend = Math.max(12, (y2 - y1) / 2);
          out.push({ from: need, to: n.id, d: `M${x1} ${y1} C${x1} ${y1 + bend} ${x2} ${y2 - bend} ${x2} ${y2}` });
        }
      }
    }
    setLines(out);
  }, [rows]);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    // The labels change width when the font arrives.
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure]);

  // Keep the chosen node clear of the top bar and of the panel that opens at the bottom.
  useEffect(() => {
    if (selected) box.current?.querySelector(`[data-node="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected, rows.length]);

  const near = new Set<string>();
  if (selected) for (const l of lines) if (l.from === selected || l.to === selected) near.add(l.from).add(l.to);

  return (
    <div className={`graph${selected ? ' has-selected' : ''}`} ref={box}>
      <svg aria-hidden="true" className="graph-lines">
        {lines.map((l) => {
          const on = selected !== null && (l.from === selected || l.to === selected);
          return <path key={`${l.from}>${l.to}`} d={l.d} className={on ? (l.to === selected ? 'needs' : 'used') : ''} />;
        })}
      </svg>
      {rows.map((r, i) => (
        <section key={i} className="graph-row" aria-label={r.label}>
          {r.label && <p className="label">{r.label}</p>}
          <div className="graph-nodes">
            {r.nodes.map((n) => (
              <button
                key={n.id}
                type="button"
                data-node={n.id}
                className={`gnode ${n.status}${n.id === selected ? ' on' : ''}${selected && n.id !== selected && !near.has(n.id) ? ' far' : ''}`}
                aria-pressed={n.id === selected}
                aria-label={`${n.title}, ${STATUS_TEXT[n.status]}${n.here ? ', you are here' : ''}`}
                onClick={() => onSelect(n.id)}
              >
                {n.title}
                {n.here && <span className="here">you are here</span>}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
