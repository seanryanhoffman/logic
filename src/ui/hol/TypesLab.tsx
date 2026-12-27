import { useMemo } from 'react';
import { definitions, SAID } from '../../lambda/library';
import { sayModel, search, TooBig } from '../../lambda/models';
import { readTerm } from '../../lambda/parse';
import { checkHol } from '../../lambda/proof';
import { unfold } from '../../lambda/reduce';
import { free, isConstant, print, printType, type Term } from '../../lambda/terms';
import { Mistyped } from '../../lambda/types';
import type { ProofLineInput } from '../../logic/proof';
import { LogicInput } from '../logic/keyboard';
import { ProofEditor } from '../logic/ProofEditor';
import { AnttPanel } from './AnttPanel';
import { Steps, TypedParts } from './Lesson';

type Side = 'terms' | 'sentences' | 'proof' | 'antt';
export interface TypesDraft { side: Side; term: string; order: 'normal' | 'value'; sentence: string; lines: ProofLineInput[]; antt: string }
const START: TypesDraft = {
  side: 'terms',
  term: 'plus 2 3',
  order: 'normal',
  sentence: '∀X ∃x X(x)',
  lines: [{ depth: 0, formula: '∀X (X(a) → X(b))', rule: 'PR' }, { depth: 0, formula: '(λx. a = x)(a) → (λx. a = x)(b)', rule: '∀E 1: λx. a = x' }, { depth: 0, formula: 'a = a → a = b', rule: 'β 2' }, { depth: 0, formula: 'a = a', rule: '=I' }, { depth: 0, formula: 'a = b', rule: '→E 3, 4' }],
  antt: 'swap : {A B : Type 0} → A × B → B × A\nswap p = ?',
};
const SIDES: [Side, string][] = [['terms', 'Terms'], ['sentences', 'Sentences'], ['proof', 'Proofs'], ['antt', 'AnTT']];

/** The Lab's side for Course 13: λ-terms and their types, higher-order sentences and proofs, and AnTT. */
export function TypesLab({ value, onChange }: { value: TypesDraft | null; onChange: (d: TypesDraft) => void }) {
  const d = value ?? START;
  const set = (patch: Partial<TypesDraft>) => onChange({ ...d, ...patch });
  return (
    <section className="panel" aria-label="Types">
      <div className="tabs" role="tablist" aria-label="Parts">{SIDES.map(([s, n]) => <button key={s} type="button" role="tab" aria-selected={d.side === s} className={d.side === s ? 'on' : ''} onClick={() => set({ side: s })}>{n}</button>)}</div>
      {d.side === 'terms' && <Terms d={d} set={set} />}
      {d.side === 'sentences' && <Sentences d={d} set={set} />}
      {d.side === 'proof' && (
        <>
          <p className="muted small">Letters from s to z, and X, Y, Z, are variables; the app works out their types. After ∀E, ∃I and =E you can name the term after a colon, as in <span className="math">∀E 1: λx. ¬F(x)</span>.</p>
          <ProofEditor lines={d.lines} onChange={(lines) => set({ lines })} speech={{ check: (l) => checkHol(l), formula: 'hol', rule: 'holrule' }} />
        </>
      )}
      {d.side === 'antt' && (
        <>
          <p className="muted small">AnTT is the proof assistant inside Rattle, and it runs here, on your device. A <code>?</code> is a hole: AnTT says what’s needed there. Its library comes in with lines such as <code>from std.Nat use ℕ, zero, suc</code>.</p>
          <AnttPanel value={d.antt} onChange={(antt) => set({ antt })} />
        </>
      )}
    </section>
  );
}

type PartProps = { d: TypesDraft; set: (p: Partial<TypesDraft>) => void };

function Terms({ d, set }: PartProps) {
  const r = useMemo(() => (d.term.trim() ? readTerm(d.term) : null), [d.term]);
  const used = r?.ok ? Object.keys(SAID).filter((n) => free(r.it).has(n)) : [];
  const t = useMemo(() => (r?.ok ? unfold(r.it, definitions(used)) : null), [r]);
  const plain = r?.ok && !used.length && [...free(r.it)].every(isConstant);
  return (
    <>
      <LogicInput mode="term" label="A term" value={d.term} onChange={(term) => set({ term })} testId="lab-term" />
      <label className="field">Work out first <select value={d.order} onChange={(e) => set({ order: e.target.value as TypesDraft['order'] })}><option value="normal">the outermost part, from the left</option><option value="value">what goes in, before it goes in</option></select></label>
      {r && !r.ok && <p className="set-said slip" role="status">{r.error}</p>}
      {t && <Steps key={`${d.term}${d.order}`} t={t} order={d.order} />}
      {plain && t && <TypedParts t={t} env={{}} />}
      <details className="change"><summary>Names you can use</summary><dl className="key">{Object.entries(SAID).map(([n, x]) => <div key={n}><dt className="math">{n}</dt><dd className="math">{x}</dd></div>)}<div><dt className="math">0, 1, 2 …</dt><dd>Church’s numbers</dd></div></dl></details>
    </>
  );
}

interface Said { slip?: string; types?: string[]; verdict?: string; model?: string[] }
function about(text: string): Said | null {
  if (!text.trim()) return null;
  const r = readTerm(text, true);
  if (!r.ok) return { slip: r.error };
  try {
    const no = search([r.it], ([x]) => !x);
    const yes = search([r.it], ([x]) => x);
    const types = Object.entries(no.types).map(([n, t]) => `${n} : ${printType(t)}`);
    const upTo = Math.min(no.allUpTo, yes.allUpTo);
    const size = upTo ? `with up to ${upTo} ${upTo === 1 ? 'thing' : 'things'}` : 'the app tried';
    if (!no.found) return { types, verdict: `True in every model ${size}.` };
    if (!yes.found) return { types, verdict: `False in every model ${size}.` };
    return { types, verdict: 'True in some models and false in others. Here it’s false:', model: sayModel(no.found, no.types) };
  } catch (e) {
    if (e instanceof Mistyped || e instanceof TooBig) return { slip: e.message };
    throw e;
  }
}
function Sentences({ d, set }: PartProps) {
  const said = useMemo(() => about(d.sentence), [d.sentence]);
  const r = useMemo(() => readTerm(d.sentence, true), [d.sentence]);
  return (
    <>
      <LogicInput mode="hol" label="A sentence of higher-order logic" value={d.sentence} onChange={(sentence) => set({ sentence })} testId="lab-hol" />
      {r.ok && <p className="muted small">Reads as <span className="math">{print(r.it as Term, true)}</span></p>}
      {said?.slip && <p className="set-said slip" role="status">{said.slip}</p>}
      {said?.types?.length ? <p className="muted small">The app takes <span className="math">{said.types.join(', ')}</span>.</p> : null}
      {said?.verdict && <p className="set-said" role="status" data-testid="lab-hol-said">{said.verdict}</p>}
      {said?.model && <ul className="premises">{said.model.map((m) => <li key={m} className="math">{m}</li>)}</ul>}
      <p className="muted small">e is the type of things, t the type of sentences. A capital letter that ∀ or ∃ binds stands for a property, unless you give it another type: <span className="math">∀(R : e → e → t). …</span></p>
    </>
  );
}
