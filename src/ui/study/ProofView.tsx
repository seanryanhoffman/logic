import type { ProofLineInput } from '../../logic/proof';

interface Props {
  lines: ProofLineInput[];
  /** Highlight a line (index from 0). */
  mark?: { line: number; tone: 'good' | 'bad' | 'focus' };
  /** Makes each line a button. */
  onPick?: (line: number) => void;
  /** For "name the rule": that line (index from 0) shows "?", and every other justified line shows
   *  only the lines it cites, so another line using the same rule can't give the answer away. */
  hideRule?: number;
}

/** A finished Fitch proof, read-only: numbers, scope bars, formulas and rules. */
export function ProofView({ lines, mark, onPick, hideRule }: Props) {
  const lastPremise = lines.reduce((acc, l, i) => (/^\s*pr\b/i.test(l.rule) ? i : acc), -1);
  return (
    <ol className="proof-view" aria-label="Proof">
      {lines.map((l, i) => {
        const hyp = /^\s*as\b/i.test(l.rule) || i === lastPremise;
        const tone = mark?.line === i ? ` ${mark.tone}` : '';
        const body = (
          <>
            <span className="num">{i + 1}</span>
            <span className="bars" aria-hidden="true">
              {Array.from({ length: l.depth + 1 }, (_, k) => <span key={k} className="bar" />)}
            </span>
            <span className={`f${hyp ? ' hyp' : ''}`}>{l.formula}</span>
            <span className="r">{hideRule === undefined ? l.rule : shownRule(l.rule, i === hideRule)}</span>
          </>
        );
        return (
          <li key={i} className={`pv-line${tone}`}>
            {onPick ? (
              <button type="button" className="pv-pick" onClick={() => onPick(i)} aria-label={`Line ${i + 1}: ${l.formula}, ${l.rule}`}>
                {body}
              </button>
            ) : (
              <div className="pv-row">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function shownRule(rule: string, target: boolean): string {
  const [name, ...rest] = rule.trim().split(/\s+/);
  if (!target && /^(pr|as)$/i.test(name)) return rule;
  const cites = rest.join(' ');
  return target ? (cites ? `? ${cites}` : '?') : cites;
}
