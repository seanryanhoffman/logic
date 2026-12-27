import { useMemo, useState } from 'react';
import { allowedRules } from '../../engine/cards';
import { tryParse, type Tongue } from '../../logic/parse';
import { print } from '../../logic/print';
import type { ProofLineInput } from '../../logic/proof';
import type { TreeSystem } from '../../modal/tree';
import { counterRow, LOGICS, type Values } from '../../modal/values';
import type { System, WorldsDef } from '../../modal/worlds';
import { LogicInput } from '../logic/keyboard';
import { ProofEditor } from '../logic/ProofEditor';
import { GrownTree, SystemPick, ValuesTable, WorldsPanel } from './Lesson';

type Side = 'worlds' | 'tree' | 'proof' | 'values';
export interface ModalDraft {
  side: Side;
  def: WorldsDef;
  ask: string;
  tongue: Tongue;
  argument: string[];
  system: TreeSystem;
  lines: ProofLineInput[];
  rules: 'K' | 'T' | 'S4' | 'S5' | 'int';
  sentences: string[];
  logic: Values;
}
const START: ModalDraft = {
  side: 'worlds',
  def: { worlds: { 1: '', 2: 'A', 3: 'A B' }, arrows: '1>2 1>3 3>3' },
  ask: '□A',
  tongue: 'modal',
  argument: ['□(A → B)', '□A', '□B'],
  system: 'K',
  lines: [{ depth: 0, formula: '□(A ∧ B)', rule: 'PR' }, { depth: 1, formula: '□', rule: 'AS' }, { depth: 1, formula: 'A ∧ B', rule: '□E 1' }, { depth: 1, formula: 'A', rule: '∧E 3' }, { depth: 0, formula: '□A', rule: '□I 2–4' }],
  rules: 'K',
  sentences: ['A ∨ ¬A', 'A → A'],
  logic: 'K3',
};
const SIDES: [Side, string][] = [['worlds', 'Worlds'], ['tree', 'Trees'], ['proof', 'Proofs'], ['values', 'Values']];
const KINDS: [string, string, Partial<WorldsDef> & { tongue: Tongue }][] = [
  ['K', '□ and ◇, just these arrows', { tongue: 'modal' }],
  ...(['T', 'S4', 'S5'] as System[]).map((s): (typeof KINDS)[number] => [s, `□ and ◇, with the arrows of ${s}`, { tongue: 'modal', closed: s }]),
  ['time', 'time and runs: F G P H, AG EF …', { tongue: 'time' }],
  ['grows', 'intuitionistic logic', { tongue: 'modal', grows: true }],
];

/** The Lab's side for Course 12: models with worlds, trees, proofs with boxes, and more than two values. */
export function ModalLab({ value, onChange }: { value: ModalDraft | null; onChange: (d: ModalDraft) => void }) {
  const d = value ?? START;
  const set = (patch: Partial<ModalDraft>) => onChange({ ...d, ...patch });
  return (
    <section className="panel" aria-label="Worlds">
      <div className="tabs" role="tablist" aria-label="Parts">{SIDES.map(([s, n]) => <button key={s} type="button" role="tab" aria-selected={d.side === s} className={d.side === s ? 'on' : ''} onClick={() => set({ side: s })}>{n}</button>)}</div>
      {d.side === 'worlds' && <Worlds d={d} set={set} />}
      {d.side === 'tree' && <Trees d={d} set={set} />}
      {d.side === 'proof' && (
        <>
          <p className="muted small">A box on its own opens a strict subproof. Lines from outside come in only through □E, R4 and R5.</p>
          <label className="field">Rules <select value={d.rules} onChange={(e) => set({ rules: e.target.value as ModalDraft['rules'] })}>{(['K', 'T', 'S4', 'S5'] as const).map((r) => <option key={r} value={r}>{r}</option>)}<option value="int">intuitionistic logic</option></select></label>
          <ProofEditor key={d.rules} lines={d.lines} onChange={(lines) => set({ lines })} allowed={allowedRules(d.rules)} tongue={d.rules === 'int' ? false : 'modal'} />
        </>
      )}
      {d.side === 'values' && <ManyValues d={d} set={set} />}
    </section>
  );
}
type Part = { d: ModalDraft; set: (p: Partial<ModalDraft>) => void };

function Worlds({ d, set }: Part) {
  const kind = d.def.grows ? 'grows' : d.tongue === 'time' ? 'time' : d.def.closed ?? 'K';
  return (
    <>
      <p className="muted small">Draw worlds and arrows, and see where a sentence is true. The worlds that light up are the ones.</p>
      <label className="field">Read as <select value={kind} aria-label="Read as" onChange={(e) => { const { tongue, closed, grows } = KINDS.find(([k]) => k === e.target.value)![2]; const { worlds, arrows } = d.def; set({ tongue, def: { worlds, arrows, ...(closed && { closed }), ...(grows && { grows }) } }); }}>{KINDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <WorldsPanel def={d.def} onDef={(def) => set({ def })} ask={d.ask} onAsk={(ask) => set({ ask })} tongue={d.tongue} />
    </>
  );
}

function Trees({ d, set }: Part) {
  const bad = d.argument.map((s) => { const r = tryParse(s, 'modal'); return r.ok ? null : r.error; });
  const last = d.argument.length - 1;
  const put = (i: number, s: string) => set({ argument: d.argument.map((x, k) => (k === i ? s : x)) });
  return (
    <>
      <p className="muted small">Give premises and a conclusion. The tree looks for a world at which the premises are true and the conclusion false.</p>
      <p className="label">Premises</p>
      {d.argument.slice(0, -1).map((s, i) => <div key={i} className="answer-row"><LogicInput mode="modal" label={`Premise ${i + 1}`} feedback value={s} onChange={(v) => put(i, v)} /><button type="button" className="link small" aria-label={`Take premise ${i + 1} away`} onClick={() => set({ argument: d.argument.filter((_, k) => k !== i) })}>×</button></div>)}
      <button type="button" className="small-button" onClick={() => set({ argument: [...d.argument.slice(0, -1), '', d.argument[last]!] })}>Another premise</button>
      <p className="label">Conclusion</p>
      <LogicInput mode="modal" label="Conclusion" feedback value={d.argument[last]!} onChange={(v) => put(last, v)} testId="tree-conclusion" />
      <SystemPick value={d.system} onChange={(system) => set({ system })} />
      {bad.every((b) => b === null) ? <GrownTree key={JSON.stringify([d.argument, d.system])} argument={d.argument} system={d.system} /> : <p className="muted small">The tree grows once every line can be read.</p>}
    </>
  );
}

function ManyValues({ d, set }: Part) {
  const [n, setN] = useState(d.sentences.length);
  const texts = useMemo(() => d.sentences.filter((s) => tryParse(s).ok), [d.sentences]);
  const says = useMemo(() => {
    const fs = d.sentences.map((s) => tryParse(s));
    if (!fs.length || !fs.every((r) => r.ok)) return null;
    try {
      const all = fs.map((r) => (r as { formula: Parameters<typeof print>[0] }).formula);
      const row = counterRow(all.slice(0, -1), all[all.length - 1]!, d.logic);
      const what = all.length > 1 ? `${all.slice(0, -1).map((f) => print(f)).join(', ')} ⊨ ${print(all[all.length - 1]!)}` : print(all[0]!);
      return row ? `${what}: no. ${Object.entries(row).map(([l, v]) => `${l} = ${v}`).join(', ')} shows it.` : all.length > 1 ? `${what}: yes, on every row.` : `${what} counts as true on every row.`;
    } catch (e) { return (e as Error).message; }
  }, [d.sentences, d.logic]);
  return (
    <>
      <label className="field">Values of <select value={d.logic} aria-label="Logic" onChange={(e) => set({ logic: e.target.value as Values })}>{Object.entries(LOGICS).map(([k, l]) => <option key={k} value={k}>{l.name}</option>)}</select></label>
      <p className="muted small">{LOGICS[d.logic].good.join(' and ')} {LOGICS[d.logic].good.length > 1 ? 'count' : 'counts'} as true. Does the last sentence follow from the ones above it?</p>
      {d.sentences.map((s, i) => <LogicInput key={i} label={`Sentence ${i + 1}`} feedback value={s} onChange={(v) => set({ sentences: d.sentences.map((x, k) => (k === i ? v : x)) })} />)}
      <div className="actions">
        <button type="button" className="small-button" disabled={n >= 4} onClick={() => { setN(n + 1); set({ sentences: [...d.sentences, 'A'] }); }}>Another sentence</button>
        {n > 1 && <button type="button" className="link small" onClick={() => { setN(n - 1); set({ sentences: d.sentences.slice(0, -1) }); }}>One less</button>}
      </div>
      {texts.length > 0 && <ValuesTable texts={texts} logic={d.logic} />}
      {says && <p role="status" data-testid="values-said">{says}</p>}
    </>
  );
}
