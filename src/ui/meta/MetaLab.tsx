import { useMemo, useState } from 'react';
import { parse, tryParse } from '../../logic/parse';
import { print } from '../../logic/print';
import type { ProofLineInput } from '../../logic/proof';
import { signatureOf, type Formula } from '../../logic/syntax';
import { clausesOf, Fresh, refute, showClause } from '../../meta/resolution';
import { evaluate, show, type Value } from '../../meta/sets';
import { LogicInput } from '../logic/keyboard';
import { ProofEditor } from '../logic/ProofEditor';
import { AboutNumbers, CodeStrip, Decode, SetLine, StepLines } from './Lesson';

type Side = 'sets' | 'numbers' | 'prover';
export interface MetaDraft { side: Side; sets: string[]; formula: string; argument: string[]; proof?: { goal: string; lines: ProofLineInput[] } }

const FIRST: MetaDraft = {
  side: 'sets',
  sets: ['A = {1, 2}', 'B = {2, {1}}', 'A ∪ B', '𝒫(A)', '{1} ∈ B', '{1} ⊆ B'],
  formula: '1 < x ∧ ∀y∀z(x = y × z → (y = 1 ∨ z = 1))',
  argument: ['∀x (H(x) → M(x))', 'H(a)', 'M(a)'],
};
const SIDES: [Side, string][] = [['sets', 'Sets'], ['numbers', 'Numbers'], ['prover', 'Prover']];

/** The axioms of Q, the small theory of numbers of Unit 9. */
export const Q_AXIOMS: string[] = ['∀x∀y (x′ = y′ → x = y)', '∀x ¬0 = x′', '∀x (x = 0 ∨ ∃y x = y′)', '∀x x + 0 = x', '∀x∀y x + y′ = (x + y)′', '∀x x × 0 = 0', '∀x∀y x × y′ = x × y + x', '∀x∀y (x < y ↔ ∃z z′ + x = y)'];

export function MetaLab({ value, onChange }: { value: MetaDraft | null; onChange: (d: MetaDraft) => void }) {
  const d = value ?? FIRST;
  const set = (p: Partial<MetaDraft>) => onChange({ ...d, ...p });
  return (
    <section className="panel" aria-label="Metalogic">
      <div className="tabs small-tabs" role="tablist" aria-label="What to work with">
        {SIDES.map(([s, name]) => <button key={s} type="button" role="tab" aria-selected={d.side === s} className={d.side === s ? 'on' : ''} onClick={() => set({ side: s })}>{name}</button>)}
      </div>
      {d.side === 'sets' && <Sets lines={d.sets} onChange={(sets) => set({ sets })} />}
      {d.side === 'numbers' && <Numbers d={d} set={set} />}
      {d.side === 'prover' && <Prover argument={d.argument} onChange={(argument) => set({ argument })} />}
    </section>
  );
}

const NAMING = /^\s*([A-Za-z][A-Za-z0-9_]*)\s*=(?!=)(.+)$/;

/** Lines about sets. The first line that says what a name is settles it for the lines below. */
function Sets({ lines, onChange }: { lines: string[]; onChange: (l: string[]) => void }) {
  const names = useMemo(() => {
    const known: Record<string, Value> = {};
    return lines.map((l) => {
      const before = { ...known };
      const m = NAMING.exec(l);
      let settled: string | null = null;
      if (m && !Object.hasOwn(known, m[1]!)) try { known[m[1]!] = evaluate(m[2]!, before); settled = `${m[1]} is ${show(known[m[1]!]!)}`; } catch { /* the line says what's wrong itself */ }
      return { before, settled };
    });
  }, [lines]);
  const put = (i: number, v: string) => onChange(lines.map((x, k) => (k === i ? v : x)));
  return (
    <>
      <p className="muted small">Write a set, something about sets, or a name for one, such as <code>A = {'{1, 2}'}</code>. A pair is ⟨1, 2⟩: type <code>&lt;1, 2&gt;</code>. For all parts of a set, type <code>P(A)</code>.</p>
      {lines.map((l, i) => names[i]!.settled
        ? <div key={i} className="set-line"><LogicInput mode="sets" label="A name for a set" value={l} onChange={(v) => put(i, v)} /><p className="set-said" role="status">{names[i]!.settled}</p></div>
        : <SetLine key={i} value={l} names={names[i]!.before} onChange={(v) => put(i, v)} />)}
      <div className="actions">
        <button type="button" onClick={() => onChange([...lines, ''])}>Another line</button>
        {lines.length > 1 && <button type="button" className="link" onClick={() => onChange(lines.slice(0, -1))}>Take the last away</button>}
      </div>
    </>
  );
}

function Numbers({ d, set }: { d: MetaDraft; set: (p: Partial<MetaDraft>) => void }) {
  const goal = d.proof ? tryParse(d.proof.goal, true) : null;
  return (
    <>
      <p className="muted small">A formula in the language of arithmetic: 0, ′ (the next number), +, × and &lt;. Digits are short for strokes. Leave x free to see which numbers it’s true of.</p>
      <LogicInput mode="numbers" label="A formula about numbers" feedback value={d.formula} onChange={(formula) => set({ formula })} />
      <AboutNumbers text={d.formula} upto={40} />
      <CodeStrip text={d.formula} />
      <Decode />
      <p className="label">Prove something in Q</p>
      {!d.proof
        ? <div className="actions"><button type="button" onClick={() => set({ proof: { goal: '1 + 1 = 2', lines: [...Q_AXIOMS.map((formula) => ({ depth: 0, formula, rule: 'PR' })), { depth: 0, formula: '', rule: '' }] } })}>Start with the axioms of Q</button></div>
        : (
          <>
            <LogicInput mode="numbers" label="What to prove" feedback value={d.proof.goal} onChange={(g) => set({ proof: { ...d.proof!, goal: g } })} />
            <ProofEditor numbers lines={d.proof.lines} onChange={(lines) => set({ proof: { ...d.proof!, lines } })} problem={goal?.ok ? { premises: Q_AXIOMS.map((s) => parse(s, true)), conclusion: goal.formula } : undefined} />
            <button type="button" className="link small" onClick={() => set({ proof: undefined })}>Put the proof away</button>
          </>
        )}
    </>
  );
}

function Prover({ argument, onChange }: { argument: string[]; onChange: (a: string[]) => void }) {
  const [shown, setShown] = useState<{ of: string[]; way: { from: string; steps: string[]; clauses: string[] }[]; result: ReturnType<typeof refute> } | { of: string[]; error: string } | null>(null);
  const now = shown && shown.of === argument ? shown : null;
  const put = (i: number, v: string) => onChange(argument.map((x, k) => (k === i ? v : x)));
  const last = argument.length - 1;
  const run = () => {
    try {
      const fs = argument.filter((s, i) => s.trim() || i === last).map((s) => { const r = tryParse(s); if (!r.ok) throw new Error(`${s || 'The conclusion'}: ${r.error}`); return r.formula; });
      const all: Formula[] = fs.map((f, i) => (i === fs.length - 1 ? { k: 'not', a: f } : f));
      const fresh = new Fresh(signatureOf(all).names);
      const way = all.map((f) => { const c = clausesOf(f, fresh); return { from: print(f), steps: [...new Set([c.inward, c.apart, c.skolem])].filter((s) => s !== print(f)), clauses: c.clauses.map(showClause), raw: c.clauses }; });
      setShown({ of: argument, way, result: refute(way.flatMap((w) => w.raw)) });
    } catch (e) { setShown({ of: argument, error: (e as Error).message }); }
  };
  return (
    <>
      <p className="muted small">Give premises and a conclusion. The prover denies the conclusion, turns everything into clauses and looks for the empty one. It doesn’t know what = means.</p>
      {argument.map((s, i) => <div key={i}>{i === last && <p className="label">Conclusion</p>}{i === 0 && last > 0 && <p className="label">Premises</p>}<LogicInput label={i === last ? 'Conclusion' : `Premise ${i + 1}`} feedback value={s} onChange={(v) => put(i, v)} /></div>)}
      <div className="actions">
        <button type="button" className="primary" onClick={run}>Look for a proof</button>
        <button type="button" onClick={() => onChange([...argument.slice(0, last), '', argument[last]!])}>Another premise</button>
        {last > 0 && <button type="button" className="link" onClick={() => onChange([...argument.slice(0, last - 1), argument[last]!])}>One less</button>}
      </div>
      {now && ('error' in now ? <p className="error small" role="alert">{now.error}</p> : (
        <div data-testid="prover">
          <details><summary>From sentences to clauses</summary>{now.way.map((w, i) => <div key={i} className="clausing"><p className="math">{w.from}</p>{w.steps.map((s, k) => <p key={k} className="math muted">{s}</p>)}<ul>{w.clauses.map((c, k) => <li key={k} className="math">{c}</li>)}{!w.clauses.length && <li className="muted">always true: no clause</li>}</ul></div>)}</details>
          {now.result.found
            ? <><p className="says yes">It follows. The denial leads to the empty clause, after {now.result.tried} tries:</p><StepLines steps={now.result.steps} /></>
            : now.result.closed ? <p className="says no">It doesn’t follow: after {now.result.tried} tries nothing new can be made, and the empty clause isn’t there.</p>
              : <p className="says">I stopped after {now.result.tried} tries without an answer. It may follow or not: no program can always tell.</p>}
        </div>
      ))}
    </>
  );
}
