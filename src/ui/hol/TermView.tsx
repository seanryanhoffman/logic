import { Fragment, useMemo } from 'react';
import { pieces, type Piece, type Term } from '../../lambda/terms';

interface Props {
  t: Term;
  hol?: boolean;
  /** Makes every λ, `.0` and `elim` a button, and says which step it would be: the path of what is worked out. */
  onTap?: (path: number[], there: boolean) => void;
  /** The paths where something can be worked out. */
  redexes?: readonly (readonly number[])[];
  /** Marks this part. */
  mark?: readonly number[] | null;
}

/** A λ-term, coloured, with the parts that can be tapped. */
export function TermView({ t, hol, onTap, redexes = [], mark }: Props) {
  const all = useMemo(() => pieces(t, hol), [t, hol]);
  const can = new Set(redexes.map((p) => p.join()));
  const marked = mark?.join();
  // A λ takes what stands after it only where it is the function (part 0) of its surroundings, not when it's what goes in.
  const sign = (text: string, path: number[], key: string, takes = true) => {
    if (!onTap) return <span key={key} className="lam">{text}</span>;
    return <button key={key} type="button" className="lam tap" aria-label={text} onClick={() => onTap(path, takes && can.has(path.join()))}>{text}</button>;
  };
  const draw = (p: Piece, key: string): React.ReactNode => (
    <span key={key} className={marked !== undefined && marked === p.path.join() ? 'marked' : undefined}>
      {p.parts.map((x, i) => {
        const k = `${key}-${i}`;
        if (typeof x !== 'string') return draw(x, k);
        if (x.startsWith('λ')) return <Fragment key={k}>{sign('λ', p.path.slice(0, -1), k, p.path.at(-1) === 0)}<span>{x.slice(1)}</span></Fragment>;
        if (/^\.[01]$/.test(x) || x === 'elim ') return sign(x.trim(), p.path, k);
        return <Fragment key={k}>{x}</Fragment>;
      })}
    </span>
  );
  return <span className="term math">{draw(all, 'r')}</span>;
}
