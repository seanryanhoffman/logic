import { useMemo, useState } from 'react';
import { describeModelDef, modelToInterpretation } from '../../engine/cards';
import type { ModelDef } from '../../engine/types';
import { numberOf, textOf, trueOf } from '../../logic/arithmetic';
import { isTrue } from '../../logic/models';
import { parse, tryParse } from '../../logic/parse';
import { print } from '../../logic/print';
import { freeVars } from '../../logic/syntax';
import { argumentClauses, isSetFact, namedSets, refutation } from '../../meta/cards';
import { showClause, type Step } from '../../meta/resolution';
import { evaluate, show, wrong, type Names } from '../../meta/sets';
import { picture } from '../../automata/layout';
import { KeyboardProvider, LogicInput } from '../logic/keyboard';

// The live pieces of the metalogic course: they work in lessons, and the Lab puts them together.

/** One line about sets with what it comes to. */
export function SetLine({ value, onChange, names }: { value: string; onChange: (s: string) => void; names: Names }) {
  const said = useMemo(() => {
    if (!value.trim()) return null;
    try {
      if (!isSetFact(value)) return { says: show(evaluate(value, names)) };
      const why = wrong(value, names);
      return why ? { no: why } : { yes: true };
    } catch (e) { return { slip: (e as Error).message }; }
  }, [value, names]);
  return (
    <div className="set-line">
      <LogicInput mode="sets" label="A set, or something about sets" value={value} onChange={onChange} />
      {said && <p className={`set-said${'yes' in said ? ' yes' : 'no' in said ? ' no' : 'slip' in said ? ' slip' : ''}`} role="status" data-testid="set-said">{'says' in said ? <>= {said.says}</> : 'yes' in said ? 'True.' : 'no' in said ? `False: ${said.no}` : said.slip}</p>}
    </div>
  );
}

export function LessonSets({ sets, given }: { sets: string[]; given?: Record<string, string> }) {
  const [text, setText] = useState(sets);
  const names = useMemo(() => namedSets(given), [given]);
  return (
    <KeyboardProvider>
      {given && <ul className="model-lines">{Object.entries(given).map(([n]) => <li key={n}>{n} = {show(names[n]!)}</li>)}</ul>}
      {text.map((t, i) => <SetLine key={i} value={t} names={names} onChange={(v) => setText(text.map((x, k) => (k === i ? v : x)))} />)}
    </KeyboardProvider>
  );
}

/** The numbers from 0 on, those that the formula is true of lit up. */
export function NumberStrip({ on, upto }: { on: ReadonlySet<number>; upto: number }) {
  return <p className="number-strip" data-testid="number-strip" aria-label={`True of ${[...on].join(', ') || 'none'}, up to ${upto}`}>{Array.from({ length: upto + 1 }, (_, n) => <span key={n} className={on.has(n) ? 'on' : ''}>{n}</span>)}</p>;
}

/** What a formula with x free is true of, or whether a sentence is true, as far as was looked. */
export function AboutNumbers({ text, upto }: { text: string; upto: number }) {
  const said = useMemo(() => {
    const r = tryParse(text, true);
    if (!r.ok) return null;
    try {
      const free = [...freeVars(r.formula)];
      if (free.length > 1) return { slip: `${free.join(', ')} are free in it; leave only one free to see which numbers it’s true of.` };
      const t = trueOf(r.formula, free, upto);
      return { free: free[0], on: new Set(t.tuples.map((x) => x[0]!)), yes: t.tuples.length > 0, sure: t.sure };
    } catch (e) { return { slip: (e as Error).message }; }
  }, [text, upto]);
  if (!said) return null;
  if ('slip' in said) return <p className="hint">{said.slip}</p>;
  return (
    <div data-testid="about">
      {said.free ? <><p className="small muted">It’s true of these {said.free}:</p><NumberStrip on={said.on} upto={upto} /></> : <p className={`says ${said.yes ? 'yes' : 'no'}`}>{said.yes ? 'True' : 'False'}{said.sure ? '.' : ', as far as I looked.'}</p>}
      {said.free && !said.sure && <p className="muted small">Its quantifiers were tried on small numbers only: no program can do better for every formula.</p>}
    </div>
  );
}

/** A formula with its number, two digits a symbol. */
export function CodeStrip({ text }: { text: string }) {
  const r = tryParse(text, true);
  if (!r.ok) return null;
  const written = print(r.formula).replace(/\s/g, '');
  const n = numberOf(written);
  if (!n) return <p className="hint">Only 0, ′, +, ×, =, &lt;, the connectives, the quantifiers, ⊥ and the variables x, y, z, u, v, w have a number here.</p>;
  return (
    <div data-testid="coded">
      <p className="code-strip">{[...written].map((c, i) => <span key={i}><b>{c}</b><i>{n.slice(2 * i, 2 * i + 2)}</i></span>)}</p>
      <p className="small">Its number is <span className="math long">{n}</span>.</p>
    </div>
  );
}

export function LessonAbout({ about, upto = 30, coded }: { about: string; upto?: number; coded?: true }) {
  const [text, setText] = useState(about);
  return (
    <KeyboardProvider>
      <LogicInput mode="numbers" label="A formula about numbers" feedback value={text} onChange={setText} />
      {coded ? <CodeStrip text={text} /> : <AboutNumbers text={text} upto={upto} />}
    </KeyboardProvider>
  );
}

/** From a number back to the formula. */
export function Decode() {
  const [n, setN] = useState('');
  const t = textOf(n.replace(/\s/g, ''));
  const r = t === null ? null : tryParse(t, true);
  return (
    <>
      <label className="label" htmlFor="decode">A number, back into signs</label>
      <div className="logic-input"><input id="decode" inputMode="numeric" autoComplete="off" value={n} onChange={(e) => setN(e.target.value)} placeholder="111511" /></div>
      {n.trim() && <p className="small" role="status">{t === null ? 'No row of signs has this number.' : <><span className="math">{t}</span>{r?.ok ? ', a formula.' : ', which isn’t a formula.'}</>}</p>}
    </>
  );
}

// ---------- resolution ----------

export function StepLines({ steps, upto = steps.length }: { steps: readonly Step[]; upto?: number }) {
  return (
    <ol className="refutation" data-testid="refutation">
      {steps.slice(0, upto).map((s, i) => (
        <li key={i} className={s.clause.length ? '' : 'done'}>
          <span className="num">{i + 1}</span>
          <span className="math">{showClause(s.clause)}</span>
          <span className="muted small">{s.from.length ? <>from {s.from.map((j) => j + 1).join(' and ')}{s.puts?.length ? `: ${s.puts.join(', ')}` : ''}</> : 'given'}</span>
        </li>
      ))}
    </ol>
  );
}

export function LessonRefute({ argument }: { argument: string[] }) {
  const { steps, given } = useMemo(() => {
    const r = refutation(argumentClauses(argument));
    const all = r.found ? r.steps : [];
    // The clauses that were given come first, as they'd be written down.
    const order = [...all.keys()].sort((a, b) => Number(all[a]!.from.length > 0) - Number(all[b]!.from.length > 0) || a - b);
    return { steps: order.map((i) => ({ ...all[i]!, from: all[i]!.from.map((j) => order.indexOf(j)) })), given: all.filter((s) => !s.from.length).length };
  }, [argument]);
  const [upto, setUpto] = useState(given);
  return (
    <div className="refute-block">
      <p className="label">The argument</p>
      <ul className="premises">{argument.map((s, i) => <li key={i} className={`math${i === argument.length - 1 ? ' conclusion' : ''}`}>{i === argument.length - 1 ? '∴ ' : ''}{print(parse(s))}</li>)}</ul>
      <p className="label">Its clauses, with the conclusion denied</p>
      <StepLines steps={steps} upto={upto} />
      <div className="actions">
        <button type="button" disabled={upto >= steps.length} onClick={() => setUpto(upto + 1)}>Next step</button>
        {upto > given && <button type="button" className="link" onClick={() => setUpto(given)}>From the start</button>}
      </div>
    </div>
  );
}

// ---------- structures ----------

/** A model with pairs in it, as dots and arrows. Things that a one-place predicate is true of get its letter. */
export function StructureView({ model: m }: { model: ModelDef }) {
  const p = useMemo(() => {
    const two = Object.entries(m.preds).filter((e): e is [string, string[][]] => Array.isArray(e[1]) && e[1].some((t) => Array.isArray(t)));
    if (!two.length) return null;
    const arrows = two.flatMap(([name, ext]) => ext.map(([from, to]) => ({ from: from!, to: to!, read: two.length > 1 ? name : '', line: 0 })));
    return picture({ states: [...m.domain], start: m.domain[0]!, accept: new Set(), arrows }, (i) => arrows[i]!.read);
  }, [m]);
  if (!p) return null;
  const marks = (d: string) => Object.entries(m.preds).filter(([, ext]) => Array.isArray(ext) && (ext as unknown[]).includes(d)).map(([n]) => n).join('');
  return (
    <div className="chip-scroll">
      <svg className="machine-svg structure" style={{ width: p.width, minWidth: Math.round(p.width * 0.78) }} viewBox={`0 0 ${p.width} ${p.height + 14}`} role="img" aria-label="The model, drawn" data-testid="structure">
        <defs><marker id="tip-s" className="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 Z" /></marker></defs>
        {p.lines.map((l, i) => <path key={i} className="arrow" d={l.d} markerEnd="url(#tip-s)" />)}
        {p.lines.map((l, i) => <text key={i} x={l.x} y={l.y + 4.5}>{l.labels.join(', ')}</text>)}
        {p.spots.map((s) => <g key={s.name} className="state" transform={`translate(${s.x} ${s.y})`}><circle r={s.r} /><text y={5}>{s.name}</text>{marks(s.name) && <text className="mark" x={s.r - 2} y={s.r + 9}>{marks(s.name)}</text>}</g>)}
      </svg>
    </div>
  );
}

export function StructureText({ model }: { model: ModelDef }) {
  return <ul className="model-lines" aria-label="The model">{describeModelDef(model).map((l, i) => <li key={i}>{l}</li>)}</ul>;
}

export function LessonStructure({ model, asks = [] }: { model: ModelDef; asks?: string[] }) {
  const [text, setText] = useState('');
  const says = (s: string) => {
    const r = tryParse(s);
    if (!r.ok) return null;
    try {
      const free = [...freeVars(r.formula)];
      if (free.length) return `${free.join(', ')} ${free.length === 1 ? 'is' : 'are'} free, so it isn’t true or false`;
      return isTrue(r.formula, modelToInterpretation(model, [r.formula])) ? 'true' : 'false';
    } catch (e) { return (e as Error).message; }
  };
  return (
    <KeyboardProvider>
      <StructureView model={model} />
      <StructureText model={model} />
      {asks.length > 0 && <ul className="asks-in">{asks.map((s) => <li key={s}><span className="math">{print(parse(s))}</span> <span className={says(s) === 'true' ? 'yes' : 'no'}>{says(s)}</span></li>)}</ul>}
      <LogicInput label="Try a sentence in it" placeholder="Try a sentence of your own" value={text} onChange={setText} feedback />
      {text.trim() && tryParse(text).ok && <p className="small" role="status" data-testid="asked">In this model: {says(text)}.</p>}
    </KeyboardProvider>
  );
}
