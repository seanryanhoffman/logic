import { useMemo, useState } from 'react';
import type { LessonBlock } from '../../engine/types';
import { parse, tryParse, type Tongue } from '../../logic/parse';
import { print } from '../../logic/print';
import { kripkeLetters, treeParts, valueTable } from '../../modal/cards';
import { adds, branches, clash, grow, readOff, TREE_SYSTEMS, type Grown, type Tree, type TreeSystem } from '../../modal/tree';
import { LOGICS, valueOf, type Values } from '../../modal/values';
import { trueAt, type WorldsDef } from '../../modal/worlds';
import { KeyboardProvider, LogicInput, modeFor } from '../logic/keyboard';
import { TreeView } from './TreeView';
import { AnyWorlds, WorldsEditor } from './WorldsView';

// The live pieces of Course 12: they work in lessons, and the Lab puts them together.

type Block<K extends string> = Extract<LessonBlock, Record<K, unknown>>;

/** Where a sentence is true, in words; or why that can't be said. */
export function whereTrue(text: string, def: WorldsDef, tongue: Tongue = 'modal'): { at: string[] } | { slip: string } | null {
  if (!text.trim()) return null;
  const r = tryParse(text, tongue);
  if (!r.ok) return { slip: r.error };
  try { return { at: trueAt(r.formula, def) }; } catch (e) { const m = (e as Error).message; return { slip: `${m[0]!.toUpperCase()}${m.slice(1)}.` }; }
}

export function WorldsPanel({ def, onDef, ask, onAsk, tongue = 'modal' }: { def: WorldsDef; onDef?: (d: WorldsDef) => void; ask?: string; onAsk: (s: string) => void; tongue?: Tongue }) {
  const said = useMemo(() => whereTrue(ask ?? '', def, tongue), [ask, def, tongue]);
  const at = said && 'at' in said ? said.at : [];
  const all = Object.keys(def.worlds).length;
  const letters = useMemo(() => {
    const out = new Set(Object.values(def.worlds).flatMap((s) => s.split(/\s+/).filter(Boolean)));
    const r = tryParse(ask ?? '', tongue);
    if (r.ok) for (const l of kripkeLetters({ id: '', kind: 'kripke', truths: [ask!], solution: def, tongue })) out.add(l);
    return [...out].filter((l) => /^[A-Z][0-9]*$/.test(l)).sort();
  }, [def, ask, tongue]);
  const word = tongue === 'time' ? 'moment' : 'world';
  return (
    <>
      <AnyWorlds def={def} on={at} />
      {ask !== undefined && (
        <>
          <LogicInput mode={modeFor(tongue)} label="A sentence" value={ask} onChange={onAsk} testId="worlds-ask" />
          {said && <p className={`set-said${'slip' in said ? ' slip' : ''}`} role="status" data-testid="worlds-said">{'slip' in said ? said.slip : at.length === all ? `True at every ${word}.` : at.length ? `True at ${at.join(', ')}.` : `True at no ${word}.`}</p>}
        </>
      )}
      {onDef && (
        <details className="change">
          <summary>Change the {word}s</summary>
          <WorldsEditor def={def} onChange={onDef} letters={letters.length ? letters : ['A']} most={5} />
        </details>
      )}
    </>
  );
}

export function LessonWorlds({ worlds, ask, tongue, fixed }: Block<'worlds'>) {
  const [def, setDef] = useState(worlds);
  const [text, setText] = useState(ask);
  const editable = !fixed && typeof worlds.arrows !== 'object' && !worlds.near && !worlds.things;
  return <KeyboardProvider><WorldsPanel def={def} onDef={editable ? setDef : undefined} ask={text} onAsk={setText} tongue={tongue} /></KeyboardProvider>;
}

/** Which rows still have something to do on some open branch. */
export function waitingRows(t: Tree, s: TreeSystem): Set<number> {
  const out = new Set<number>();
  for (const b of branches(t)) if (!clash(b.rows)) for (const r of b.rows) if (!out.has(r.id) && adds(r, b.rows, s).length) out.add(r.id);
  return out;
}

/** What a finished tree shows. */
export function TreeOutcome({ grown, system, theorem }: { grown: Pick<Grown, 'closed' | 'open'>; system: TreeSystem; theorem?: boolean }) {
  if (grown.closed) return <p data-testid="tree-outcome">Every branch is closed, so there’s no such world: {theorem ? 'it’s true at every world of every model' : 'the conclusion follows'}{system === 'K' ? '' : `, with the arrows of ${system}`}.</p>;
  return (
    <div data-testid="tree-outcome">
      <p>One branch stays open with nothing left to do on it, and it describes a model. At world 1 {theorem ? 'the sentence is false' : 'the premises are true and the conclusion is false'}:</p>
      <AnyWorlds def={readOff(grown.open!, system)} />
    </div>
  );
}

export function GrownTree({ argument, system }: { argument: readonly string[]; system: TreeSystem }) {
  const g = useMemo(() => { try { const { premises, conclusion } = treeParts({ argument }); return grow(premises, conclusion, system, 60); } catch (e) { return (e as Error).message; } }, [argument, system]);
  const [step, setStep] = useState(0);
  if (typeof g === 'string') return <p className="error small">{g}</p>;
  const at = Math.min(step, g.steps.length - 1);
  const t = g.steps[at]!;
  const before = at ? new Set(ids(g.steps[at - 1]!)) : null;
  const done = at === g.steps.length - 1;
  return (
    <>
      <div className="chip-scroll"><TreeView tree={t} fresh={before ? new Set(ids(t).filter((i) => !before.has(i))) : undefined} at={done ? null : undefined} /></div>
      <div className="actions stepper">
        <button type="button" disabled={!at} onClick={() => setStep(at - 1)}>Back</button>
        <button type="button" className="primary" disabled={done} onClick={() => setStep(at + 1)}>Next step</button>
        <button type="button" className="link" disabled={done} onClick={() => setStep(g.steps.length - 1)}>To the end</button>
      </div>
      <p className="muted small" role="status">{at === 0 ? 'The start: the premises are true at world 1, and the conclusion false.' : `Step ${at} of ${g.steps.length - 1}: from line ${g.order[at - 1]! + 1}.`}</p>
      {done && <TreeOutcome grown={g} system={system} theorem={argument.length === 1} />}
    </>
  );
}
const ids = (t: Tree): number[] => [...t.rows.map((r) => r.id), ...t.kids.flatMap(ids)];

export function LessonTree({ tree, system = 'K' }: Block<'tree'>) {
  const line = tree.length > 1 ? `${tree.slice(0, -1).map((s) => print(parse(s, 'modal'))).join(', ')} ⊢ ${print(parse(tree[tree.length - 1]!, 'modal'))}` : print(parse(tree[0]!, 'modal'));
  return <><p className="math">{line}{system !== 'K' && <span className="muted small"> with the arrows of {system}</span>}</p><GrownTree argument={tree} system={system} /></>;
}
export const SystemPick = ({ value, onChange }: { value: TreeSystem; onChange: (s: TreeSystem) => void }) => (
  <label className="field">Arrows <select value={value} aria-label="System" onChange={(e) => onChange(e.target.value as TreeSystem)}>{TREE_SYSTEMS.map((s) => <option key={s}>{s}</option>)}</select></label>
);

/** A table with more than two values. Values that count as true are marked. */
export function ValuesTable({ texts, logic, only }: { texts: readonly string[]; logic: Values; only?: string[] }) {
  const t = useMemo(() => { try { const v = valueTable({ logic, formulas: [...texts], only }); return v.rows.length > 27 ? 'Three letters are the most that fit here.' : v; } catch (e) { return (e as Error).message; } }, [texts, logic, only]);
  if (typeof t === 'string') return <p className="muted small">{t}</p>;
  const good = LOGICS[logic].good;
  return (
    <div className="table-wrap">
      <table className="truth" data-testid="values-table">
        <thead><tr>{t.letters.map((l) => <th key={l}>{l}</th>)}{t.formulas.map((f, i) => <th key={i} className="main">{print(f)}</th>)}</tr></thead>
        <tbody>{t.rows.map((r, i) => <tr key={i}>{t.letters.map((l) => <td key={l} className="letter">{r[l]}</td>)}{t.formulas.map((f, k) => { const v = valueOf(f, r, logic); return <td key={k} className={good.includes(v) ? 'good' : ''}>{v}</td>; })}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function LessonValues({ values, logic, only }: Block<'values'>) {
  const [texts, setTexts] = useState(values);
  return (
    <KeyboardProvider>
      <p className="muted small">{LOGICS[logic].name}{LOGICS[logic].good.length > 1 ? `; ${LOGICS[logic].good.join(' and ')} count as true` : ''}</p>
      {texts.map((s, i) => <LogicInput key={i} label={`Sentence ${i + 1}`} feedback={!tryParse(s).ok} value={s} onChange={(v) => setTexts(texts.map((x, k) => (k === i ? v : x)))} />)}
      <ValuesTable texts={texts} logic={logic} only={only} />
    </KeyboardProvider>
  );
}
