import { useEffect, useState } from 'react';
import { inWords, odds, percent, signed } from '../../lang/lojprob/decibans';
import { loadLojprob, type Lojprob } from '../../lang/lojprob/load';
import type { Reading } from '../../lang/lojprob/reader';
import { sayClause } from '../../lang/lojprob/say';
import type { Update } from '../../lang/lojprob/update';
import { Rich } from '../study/Rich';

export function useLojprob(): { lp: Lojprob | null; failed: boolean } {
  const [lp, setLp] = useState<Lojprob | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    loadLojprob().then((l) => live && setLp(l), () => live && setFailed(true));
    return () => { live = false; };
  }, []);
  return { lp, failed };
}

const STEP: Record<string, string> = { start: 'Starts at', clue: 'Clue', overlap: 'Overlap', belief: 'You say' };

/** The running total of a change of mind, step by step. */
export function Sum({ update }: { update: Update }) {
  const last = update.steps.at(-1);
  return (
    <div className="lojprob-sum" data-testid="lojprob-sum">
      <h3>The sum, for <code>{update.claim}</code></h3>
      {update.steps.length > 0 && (
        <table>
          <thead><tr><th>Step</th><th className="n">dB</th><th className="n">Total</th></tr></thead>
          <tbody>
            {update.steps.map((s, i) => (
              <tr key={i} className={s.ok === false ? 'off' : ''}>
                <td>{STEP[s.kind]}{s.about && <> <code>{s.about}</code></>}</td>
                <td className="n">{s.says}</td>
                <td className="n">{s.kind === 'belief' ? (s.ok ? '✓' : `✗ it’s ${signed(s.total)}`) : signed(s.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {last && <p className="muted small">{update.addsUp ? 'It adds up: ' : 'The total: '}{inWords(last.total)}.</p>}
      {update.problem && <p className="small">{update.problem}</p>}
      {update.overlapsUnsaid && <p className="notice small"><Rich text="Two clues are added in full here. Do they overlap? If they do, take the overlap off with «ku'a'o»." /></p>}
      {update.signDoubt && <p className="notice small"><Rich text="These clues speak against the claim, yet their overlap is above zero. What such clues share usually has a minus: put «ni'u» before the number. Check what they're worth together." /></p>}
    </div>
  );
}

/** Traps in a text, what it claims, and its sum. */
export function ReadingView({ reading, traps = true }: { reading: Reading; traps?: boolean }) {
  const findings = reading.findings.filter((f) => f.rule !== 'no-parse');
  const said = reading.clauses?.map(sayClause) ?? [];
  const uses = (w: string) => said.some((s) => s.says.includes(`${w} `));
  return (
    <>
      {traps && findings.map((f) => <p key={f.message} className="notice small" data-testid="lojprob-trap"><strong className="plain">Trap?</strong> <Rich text={f.message} /></p>)}
      {reading.clauses && (
        <div className="lojprob-claims" data-testid="lojprob-claims">
          <h2>What it claims</h2>
          <ul>
            {said.map((s, i) => <li key={i}><span className="role">{s.does}</span> <Rich text={s.says} /></li>)}
          </ul>
          {(uses('FUT') || uses('PAST')) && <p className="muted small">{[uses('FUT') && 'FUT: it will be so', uses('PAST') && 'PAST: it was so'].filter(Boolean).join('. ')}.</p>}
        </div>
      )}
      {reading.update && <Sum update={reading.update} />}
    </>
  );
}

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 20, 30];

/** Any number of decibans as odds and a chance, with the table behind it. */
export function Converter() {
  const [db, setDb] = useState(3);
  return (
    <details className="converter">
      <summary>Decibans, odds and chances</summary>
      <label className="logic-input">
        <span>Decibans: {inWords(db)}</span>
        <input type="range" min={-30} max={30} step={1} value={db} aria-label="Decibans" aria-valuetext={inWords(db)} onChange={(e) => setDb(Number(e.target.value))} />
      </label>
      <table>
        <thead><tr><th className="n">dB</th><th>Odds</th><th className="n">Chance</th></tr></thead>
        <tbody>{ROWS.map((n) => <tr key={n}><td className="n">{signed(n)}</td><td>{odds(n)}</td><td className="n">{percent(n)}</td></tr>)}</tbody>
      </table>
      <p className="muted small">The odds are rounded to numbers you can picture. For a minus, turn the odds around: −3 is 1 to 2.</p>
    </details>
  );
}
