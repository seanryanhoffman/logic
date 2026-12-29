import { useEffect, useState, type ReactNode } from 'react';
import { checkAntt, startAntt } from '../../antt/client';
import type { AnttRun, AnttSays } from '../../antt/engine';
import { fileOf, kindSays } from '../../antt/explain';
import { CodeEditor } from '../prolog/CodeEditor';

// An AnTT file: a part that's given, a part that can be changed, and what AnTT says about it.

/** AnTT is fetched while the page is being read. */
export function useAntt(): string {
  const [problem, setProblem] = useState('');
  useEffect(() => { startAntt().catch((e: Error) => setProblem(e.message)); }, []);
  return problem;
}

const PIECES = /(--.*$|(?<![^\s(){}[\],;|])(?:data|where|elim|from|use|using|pub|let|in|unfolding|instance|class|record|constructor|proof|axiom|Type)(?![^\s(){}[\],;|])|[λ→×≡↦]|(?<![^\s(){}[\],;|])\?(?![^\s(){}[\],;|]))/gm;
export const AnttCode = ({ text }: { text: string }) => (
  <pre className="commands source antt">{text.split(PIECES).map((p, i) => (i % 2 === 0 ? p : <span key={i} className={p.startsWith('--') ? 'c-note' : p === '?' ? 'c-text' : /^[λ→×≡↦]$/.test(p) ? 'c-if' : 'c-var'}>{p}</span>))}</pre>
);

/** What AnTT found. `skip`: how many lines stand above the learner's part, so that lines are counted from there. */
export function AnttOutput({ run, skip = 0 }: { run: AnttRun; skip?: number }) {
  const where = (s: AnttSays) => (s.at ? (s.at.line > skip ? `Line ${s.at.line - skip}` : 'Above your part') : '');
  return (
    <div className="antt-out" role="status" data-testid="antt-out">
      {run.stopped && <p className="set-said no">{run.stopped}</p>}
      {run.errors.map((e, i) => (
        <div key={i} className="set-said no">
          <p><b>{where(e)}</b> {kindSays(e.kind) ?? 'AnTT doesn’t accept this.'}</p>
          <pre className="says">{e.text}</pre>
        </div>
      ))}
      {run.holes.map((h, i) => (
        <div key={i} className="set-said">
          <p><b>{where(h)}</b> A hole{h.text.split('\n')[0] && <> in <code>{h.text.split('\n')[0]}</code></>}. Above the ⊢ is what you have, after it what’s needed:</p>
          <pre className="says">{h.text.split('\n').slice(1).join('\n')}</pre>
        </div>
      ))}
      {run.holes.some((h) => h.text.includes('(not in scope)')) && <p className="muted small">“Not in scope” marks inputs that your line doesn’t name, mostly the ones in braces. You seldom need them.</p>}
      {run.waiting.length > 0 && <p className="set-said">{[...new Set(run.waiting.map(where))].join(', ')}: this can’t be judged before the holes are filled.</p>}
      {run.warnings.map((w, i) => (
        <div key={i} className="set-said">
          <p><b>{where(w)}</b> This is allowed, but maybe not what you meant.</p>
          <pre className="says">{w.text}</pre>
        </div>
      ))}
      {run.ok && <p className="set-said yes">AnTT accepts all of it{run.axioms.length > 0 && <>, but it rests on something that nothing proves: {run.axioms.map((a) => <code key={a}>{a}</code>)}</>}.</p>}
    </div>
  );
}

interface Props {
  given?: readonly string[];
  /** How many lines stand above the learner's part, if more than the given ones. */
  skip?: number;
  /** The given part is folded away. */
  fold?: boolean;
  value: string;
  onChange: (v: string) => void;
  /** Instead of just checking the file. */
  onRun?: () => Promise<AnttRun | null>;
  locked?: boolean;
  more?: ReactNode;
}
export function AnttPanel({ given, skip, fold, value, onChange, onRun, locked, more }: Props) {
  const [run, setRun] = useState<AnttRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const starting = useAntt();
  async function go() {
    setBusy(true);
    setProblem('');
    try { setRun(await (onRun ? onRun() : checkAntt(fileOf({ given: given && [...given] }, value)))); } catch (e) { setProblem(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  }
  return (
    <>
      {given && (fold ? <details className="change"><summary>What stands above it</summary><AnttCode text={given.join('\n')} /></details> : <AnttCode text={given.join('\n')} />)}
      <CodeEditor lang="antt" label="Your AnTT" testId="antt-input" value={value} onChange={(v) => { onChange(v); setRun(null); }} minRows={2} />
      {!locked && <div className="actions"><button type="button" className="primary" disabled={busy} onClick={go}>{busy ? 'Checking…' : 'Check'}</button>{more}</div>}
      {busy && <p className="muted small">AnTT reads the parts of its library that you use, so the first check takes longest.</p>}
      {(problem || starting) && <p className="error small" role="alert">{problem || starting}</p>}
      {run && !busy && <AnttOutput run={run} skip={skip ?? given?.length} />}
    </>
  );
}
