import { useMemo } from 'react';
import { readTalk, sayFlags, type Segment } from '../../net/talk';
import { Rich } from '../study/Rich';

/** Both sides and what goes between them, from top to bottom. A number that's asked for shows as a question mark. */
export function TalkView({ script, hide = [], says }: { script: readonly string[]; hide?: readonly string[]; says?: Record<string, string> }) {
  const talk = useMemo(() => readTalk(script), [script]);
  const [W, L, R, row, top] = [340, 34, 306, 46, 34];
  const H = top + talk.segments.length * row + 10;
  const n = (i: number, what: 'seq' | 'ack' | 'size', v: number | null) => (hide.includes(`${i + 1}.${what}`) ? '?' : String(v));
  const text = (s: Segment, i: number) => `${sayFlags(s)}   seq ${n(i, 'seq', s.seq)}${s.ack !== null ? `   ack ${n(i, 'ack', s.ack)}` : ''}${s.size || hide.includes(`${i + 1}.size`) ? `   ${n(i, 'size', s.size)} bytes` : ''}`;
  return (
    <>
      <svg className="talk" viewBox={`0 0 ${W} ${H}`} role="img" data-testid="talk" aria-label={talk.segments.map((s, i) => `${i + 1}: ${s.from} to ${s.to}, ${text(s, i)}${s.lost ? ', lost' : ''}`).join('; ')}>
        <defs><marker id="talk-end" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" /></marker></defs>
        {[L, R].map((x, i) => <g key={x}><text x={x} y={16} className="side">{talk.sides[i]}</text><line className="life" x1={x} x2={x} y1={24} y2={H - 4} /></g>)}
        {talk.segments.map((s, i) => {
          const y = top + i * row + 16, right = s.from === talk.sides[0];
          const [a, b] = right ? [L, R] : [R, L];
          const end = s.lost ? a + (b - a) * 0.6 : b;
          const drop = s.lost ? 7 : 12;
          return (
            <g key={i} className={s.lost ? 'lost' : ''}>
              <text className="no" x={right ? 12 : W - 12} y={y + 4}>{i + 1}</text>
              <line className="way" x1={a} y1={y} x2={end} y2={y + drop} markerEnd={s.lost ? undefined : 'url(#talk-end)'} />
              {s.lost && <text className="gone" x={end + (right ? 8 : -8)} y={y + drop + 5}>×</text>}
              <text className="what" x={(L + R) / 2} y={y - 2}>{text(s, i)}</text>
            </g>
          );
        })}
      </svg>
      {says && <ol className="talk-says small">{Object.entries(says).map(([k, t]) => <li key={k} value={Number(k)}><Rich text={t} /></li>)}</ol>}
    </>
  );
}
