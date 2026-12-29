import { useState } from 'react';
import { CodeEditor } from '../prolog/CodeEditor';
import { SprigPlayground, STAGES, type Stage } from './Sprig';
import { StemBoard } from './StemBoard';
import { EXAMPLES, SPATI_EXAMPLES } from './examples';

type Side = 'sprig' | 'spati' | 'stem';
export interface SprigDraft { side: Side; sprig: string; spati: string; stem: string }

const START: SprigDraft = { side: 'sprig', sprig: EXAMPLES[0]![1], spati: SPATI_EXAMPLES[0]![1], stem: 'push 6\npush 7\nmul\nprint\nstop' };

/** The Lab's side for Course 16: a program in Sprig and everything that becomes of it. */
export function SprigLab({ value, onChange }: { value: SprigDraft | null; onChange: (d: SprigDraft) => void }) {
  const d = value ?? START;
  const set = (patch: Partial<SprigDraft>) => onChange({ ...d, ...patch });
  const [n, setN] = useState(0);
  return (
    <section className="panel" aria-label="Compiler">
      <div className="tabs" role="tablist" aria-label="Parts">{([['sprig', 'Sprig'], ['spati', 'Spati'], ['stem', 'Stack machine']] as const).map(([s, name]) => <button key={s} type="button" role="tab" aria-selected={d.side === s} className={d.side === s ? 'on' : ''} onClick={() => set({ side: s })}>{name}</button>)}</div>
      {d.side === 'sprig' ? (
        <>
          <p className="muted small">Run a program and look at each stage on its way to Twig, the computer of Course 8. Examples: {EXAMPLES.map(([name, text], i) => <span key={name}>{i > 0 && ', '}<button type="button" className="link small" onClick={() => { set({ sprig: text }); setN(n + 1); }}>{name}</button></span>)}.</p>
          <SprigPlayground key={n} lab text={d.sprig} onText={(sprig) => set({ sprig })} stages={Object.keys(STAGES) as Stage[]} />
        </>
      ) : d.side === 'spati' ? (
        <>
          <p className="muted small">The same language in Lojban: every program is a Lojban text. Examples: {SPATI_EXAMPLES.map(([name, text], i) => <span key={name}>{i > 0 && ', '}<button type="button" className="link small" onClick={() => { set({ spati: text }); setN(n + 1); }}>{name}</button></span>)}.</p>
          <SprigPlayground key={`spati${n}`} lab tongue="spati" text={d.spati} onText={(spati) => set({ spati })} stages={Object.keys(STAGES) as Stage[]} />
        </>
      ) : (
        <>
          <p className="muted small">One instruction on each line, such as <code>push 5</code>, <code>add</code>, <code>set 0</code>, <code>unless end</code>.</p>
          <CodeEditor lang="stem" label="Instructions" testId="stem-input" value={d.stem} onChange={(stem) => set({ stem })} />
          <StemBoard key={d.stem} text={d.stem} />
        </>
      )}
    </section>
  );
}
