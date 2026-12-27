import { useMemo, useState } from 'react';
import type { LessonBlock } from '../../engine/types';
import { parseBarProof } from '../../logic/barproof';
import { envOf, sayResult } from '../../lambda/cards';
import { definitions, SAID } from '../../lambda/library';
import { readTerm, parseTerm } from '../../lambda/parse';
import { redexes, reduce, unfold } from '../../lambda/reduce';
import { kids, print, printType, type Term, type Type } from '../../lambda/terms';
import { Infer, Mistyped, tidy, type Env } from '../../lambda/types';
import { KeyboardProvider, LogicInput } from '../logic/keyboard';
import { ProofView } from '../study/ProofView';
import { AnttPanel } from './AnttPanel';
import { TermView } from './TermView';

// The live pieces of Course 13: they work in lessons, and the Lab puts them together.

type Block<K extends string> = Extract<LessonBlock, Record<K, unknown>>;
const SHOWN = 12;
const MOST = 400;

export const Names = ({ names }: { names: readonly string[] }) => (
  <details className="change">
    <summary>What {names.join(', ')} {names.length === 1 ? 'is' : 'are'}</summary>
    <dl className="key">{names.map((n) => <div key={n}><dt className="math">{n}</dt><dd className="math">{SAID[n]}</dd></div>)}</dl>
  </details>
);

/** A term worked out, a line for each step. */
export function Steps({ t, order = 'normal', only }: { t: Term; order?: 'normal' | 'value'; only?: number }) {
  const [all, setAll] = useState(false);
  const r = useMemo(() => reduce(t, order, only ?? MOST), [t, order, only]);
  const end = r.steps[r.steps.length - 1];
  const count = r.steps.length - 1;
  const long = r.steps.length > SHOWN + 1 && !all;
  const shown = long ? [...r.steps.slice(0, SHOWN / 2), null, ...r.steps.slice(-SHOWN / 2)] : r.steps;
  const name = r.done ? sayResult(end) : null;
  return (
    <>
      <ol className="steps" aria-label="Steps">
        {shown.map((s, i) => (s ? <li key={i}><span className="then" aria-hidden="true">{i ? '⟶' : ''}</span><TermView t={s} /></li>
          : <li key={i}><span className="then" /><button type="button" className="link" onClick={() => setAll(true)}>{r.steps.length - SHOWN} more</button></li>))}
      </ol>
      <p className="muted small" role="status" data-testid="steps-said">{r.done ? (count ? `Done after ${count} ${count === 1 ? 'step' : 'steps'}${name && name !== print(end) ? `: this is ${name}` : ''}.` : 'There’s nothing to work out.') : only ? 'And so on.' : `Not done after ${count} steps${redexes(end).length ? '; it may go on for ever' : ''}.`}</p>
    </>
  );
}

const orderOf = (o?: 'outer' | 'inner') => (o === 'inner' ? 'value' : 'normal') as 'normal' | 'value';

export function LessonLambda({ lambda, uses, order, only, fixed }: Block<'lambda'>) {
  const [text, setText] = useState(lambda);
  const r = useMemo(() => readTerm(text), [text]);
  const t = useMemo(() => (r.ok ? unfold(r.it, definitions(uses)) : null), [r, uses]);
  return (
    <KeyboardProvider>
      {!fixed && <LogicInput mode="term" label="A term" value={text} onChange={setText} testId="lambda-input" />}
      {t ? <Steps t={t} order={orderOf(order)} only={text === lambda ? only : undefined} /> : <p className="set-said slip" role="status">{!r.ok && r.error}</p>}
      {uses && <Names names={uses} />}
    </KeyboardProvider>
  );
}

/** Each part of a term with its type, the whole first; or why there's no type. */
export function partsWithTypes(t: Term, env: Env): { rows: [string, string][] } | { slip: string } {
  const inf = new Infer();
  const seen: { t: Term; ty: Type; env: Env }[] = [];
  try {
    inf.type(t, env);
    const go = (x: Term, e: Env) => {
      seen.push({ t: x, ty: inf.typeAt(x), env: e });
      for (const [s] of kids(x)) go(s, e);
    };
    go(t, env);
    const names = new Map<number, number>();
    const rows: [string, string][] = [];
    for (const s of seen) { const row: [string, string] = [print(s.t), printType(tidy(inf.full(s.ty), names))]; if (!rows.some((o) => o[0] === row[0] && o[1] === row[1])) rows.push(row); }
    return { rows };
  } catch (e) {
    if (e instanceof Mistyped) return { slip: e.message };
    throw e;
  }
}
export function TypedParts({ t, env }: { t: Term; env: Env }) {
  const said = useMemo(() => partsWithTypes(t, env), [t, env]);
  if ('slip' in said) return <p className="set-said no" role="status" data-testid="typed-said">No type. {said.slip}</p>;
  return (
    <table className="typed" data-testid="typed-said"><caption className="muted small">Each part and its type</caption>
      <tbody>{said.rows.map(([x, ty], i) => <tr key={i} className={i ? '' : 'whole'}><td className="math">{x}</td><td className="math">: {ty}</td></tr>)}</tbody>
    </table>
  );
}
export const EnvLine = ({ env }: { env?: Record<string, string> }) => (env ? <p className="muted small">Given: <span className="math">{Object.entries(env).map(([n, t]) => `${n} : ${t}`).join(', ')}</span></p> : null);

export function LessonTerm({ term, env }: Block<'term'>) {
  const [text, setText] = useState(term);
  const r = useMemo(() => readTerm(text), [text]);
  const given = useMemo(() => envOf(env), [env]);
  return (
    <KeyboardProvider>
      <LogicInput mode="term" label="A term" value={text} onChange={setText} testId="term-input" />
      <EnvLine env={env} />
      {r.ok ? <TypedParts t={r.it} env={given} /> : <p className="set-said slip" role="status">{r.error}</p>}
    </KeyboardProvider>
  );
}

export function LessonHol({ hol, reads, types }: Block<'hol'>) {
  return (
    <div className="display">
      <p className="math formula">{print(parseTerm(hol, true), true)}</p>
      {reads && <p>{reads}</p>}
      <EnvLine env={types} />
    </div>
  );
}
export const LessonHolProof = ({ holproof, types }: Block<'holproof'>) => <div className="display"><EnvLine env={types} /><ProofView lines={parseBarProof(holproof)} /></div>;

export function LessonAntt({ antt, folded }: Block<'antt'>) {
  const [text, setText] = useState(antt.join('\n'));
  return <AnttPanel given={folded} fold value={text} onChange={setText} />;
}
