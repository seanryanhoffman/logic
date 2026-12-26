import { useMemo, useState } from 'react';
import { modelToInterpretation } from '../../engine/cards';
import type { BuildCard, ExpressCard, ResolveCard, SetCard, StepsCard } from '../../engine/types';
import type { Interpretation } from '../../logic/models';
import { parse } from '../../logic/parse';
import { print } from '../../logic/print';
import { signatureOf } from '../../logic/syntax';
import { buildSentences, givenSets, judgeBuild, judgeExpress, judgeSet, judgeSteps, refutation, setAnswer, trueIn, type Judged } from '../../meta/cards';
import { factors, readClause, resolvents, showClause, type Clause, type Step } from '../../meta/resolution';
import { sayFact, show } from '../../meta/sets';
import { KeyboardProvider, LogicInput } from '../logic/keyboard';
import { describeModel } from '../logic/TruthTable';
import { AboutNumbers, StepLines, StructureText, StructureView } from '../meta/Lesson';
import { RIGHT, Verdict, WRONG, type Outcome } from './CardView';
import { ModelBuilder } from './ModelCards';
import { Rich } from './Rich';

interface Props<C> { card: C; outcome: Outcome | null; onAnswer: (o: Outcome) => void }
/** Solved only after a failed try: it counts, but it wasn't easy. */
const AFTER_A_MISS: Outcome = { allowed: [1, 2] };
const Front = ({ text }: { text: string }) => <div className="front task-prompt" data-testid="card-front"><Rich text={text} /></div>;

/** What every one of these cards shares: trying, being told what's wrong, a hint, and giving up. */
function useTries(onAnswer: (o: Outcome) => void) {
  const [found, setFound] = useState<Judged | null>(null);
  const [missed, setMissed] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  return {
    gaveUp,
    clear: () => setFound(null),
    miss: () => setMissed(true),
    check: (j: Judged) => {
      setFound(j);
      if (j.ok) onAnswer(missed ? AFTER_A_MISS : RIGHT);
      // What can't be read yet isn't a failed try.
      else if (j.ok === false) setMissed(true);
    },
    giveUp: () => { setGaveUp(true); onAnswer(WRONG); },
    says: found && !found.ok ? found.says : null,
  };
}

function Actions({ t, onCheck, label = 'Check', hint, disabled }: { t: ReturnType<typeof useTries>; onCheck?: () => void; label?: string; hint?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="actions">
        {onCheck && <button type="button" className="primary" disabled={disabled} onClick={onCheck}>{label}</button>}
        {hint && !open && <button type="button" className="link" onClick={() => setOpen(true)}>Hint</button>}
        <button type="button" className="link" onClick={t.giveUp}>Show the answer</button>
      </div>
      {t.says && <p className="hint" role="status" data-testid="test-problem">{t.says}</p>}
      {open && hint && <p className="hint"><Rich text={hint} /></p>}
    </>
  );
}

export function SetView({ card, outcome, onAnswer }: Props<SetCard>) {
  const names = card.find ?? [''];
  const [mine, setMine] = useState<Record<string, string>>({});
  const t = useTries(onAnswer);
  const given = useMemo(() => givenSets(card), [card]);
  const check = () => t.check(judgeSet(card, mine));
  const right = (n: string) => (card.find ? card.solution![n]! : show(setAnswer(card)));
  return (
    <KeyboardProvider>
      <Front text={card.prompt} />
      {card.given && <ul className="model-lines">{Object.keys(card.given).map((n) => <li key={n}>{n} = {show(given[n]!)}</li>)}</ul>}
      {card.facts && <ul className="asked">{card.facts.map((f) => <li key={f}>{sayFact(f)}</li>)}</ul>}
      {!outcome && (
        <>
          {names.map((n) => (
            <div key={n} className="set-field">
              {n && <span className="math">{n} =</span>}
              <LogicInput mode="sets" label={n ? `The set ${n}` : 'The set'} testId={`set-${n || 'answer'}`} value={mine[n] ?? ''} onChange={(v) => { setMine({ ...mine, [n]: v }); t.clear(); }} onEnter={check} />
            </div>
          ))}
          <Actions t={t} onCheck={check} hint={card.hint} disabled={names.some((n) => !(mine[n] ?? '').trim())} />
        </>
      )}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          {names.map((n) => <p key={n} className="math">{n && `${n} = `}{t.gaveUp ? right(n) : mine[n]}</p>)}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </KeyboardProvider>
  );
}

export function BuildView({ card, outcome, onAnswer }: Props<BuildCard>) {
  const { truths, falses, sig } = useMemo(() => { const s = buildSentences(card); return { ...s, sig: signatureOf([...s.truths, ...s.falses]) }; }, [card]);
  const names = [...sig.names].sort();
  const [model, setModel] = useState<Interpretation>(() => ({ size: 2, names: Object.fromEntries(names.map((n) => [n, 0])), preds: {} }));
  const t = useTries(onAnswer);
  return (
    <>
      <Front text={card.prompt ?? (falses.length ? 'Build a model in which these are true and false as it says.' : 'Build a model in which all of these are true.')} />
      <ul className="premises" aria-label="What’s asked">
        {truths.map((f, i) => <li key={i} className="math">{print(f)} <span className="tag yes">true</span></li>)}
        {falses.map((f, i) => <li key={`f${i}`} className="math">{print(f)} <span className="tag no">false</span></li>)}
      </ul>
      {card.key && <p className="muted small">{Object.entries(card.key).map(([k, v]) => `${k}: ${v}`).join('; ')}</p>}
      <ModelBuilder arities={[...sig.preds.entries()].sort()} names={names} model={model} onChange={(m) => { setModel(m); t.clear(); }} disabled={Boolean(outcome)} />
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeBuild(card, model))} hint={card.hint} />}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          {t.gaveUp && <><p>One model that works:</p><ul className="model-lines">{describeModel(modelToInterpretation(card.solution, [...truths, ...falses]), sig.preds).map((l, i) => <li key={i}>{l}</li>)}</ul></>}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </>
  );
}

export function ExpressView({ card, outcome, onAnswer }: Props<ExpressCard>) {
  const [text, setText] = useState('');
  const t = useTries(onAnswer);
  const numbers = card.numbers !== undefined;
  const mode = numbers ? 'numbers' : 'formula';
  const check = () => t.check(judgeExpress(card, text));
  const answer = useMemo(() => parse(card.answer, numbers), [card, numbers]);
  return (
    <KeyboardProvider>
      <Front text={card.prompt} />
      {card.models?.map((m, i) => (
        <div key={i} className="shown-lang">
          {card.models!.length > 1 && <p className="label">Model {i + 1}{!card.free.length && `: make it ${trueIn(answer, m, []).length ? 'true' : 'false'} here`}</p>}
          <StructureView model={m} />
          <StructureText model={m} />
        </div>
      ))}
      {!outcome && (
        <>
          <p className="muted small">{card.free.length ? `Leave ${card.free.join(' and ')} free.` : 'Write a sentence: nothing may be free in it.'}{card.without ? ` Do without ${card.without.join(' and ')}.` : ''}</p>
          <LogicInput mode={mode} label="Your formula" testId="express-input" feedback value={text} onChange={(v) => { setText(v); t.clear(); }} onEnter={check} />
          <Actions t={t} onCheck={check} hint={card.hint} disabled={!text.trim()} />
        </>
      )}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          {!t.gaveUp && <p className="math">{print(parse(text, numbers))}</p>}
          {(t.gaveUp || print(parse(text, numbers)) !== print(answer)) && <p>{t.gaveUp ? 'One that works: ' : 'Another way: '}<span className="math">{print(answer)}</span></p>}
          {numbers && card.free.length === 1 && <AboutNumbers text={card.answer} upto={card.numbers!} />}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </KeyboardProvider>
  );
}

export function ResolveView({ card, outcome, onAnswer }: Props<ResolveCard>) {
  const start = useMemo((): Step[] => card.clauses.map((c) => ({ clause: readClause(c), from: [] })), [card]);
  const [steps, setSteps] = useState<Step[]>(start);
  const [picked, setPicked] = useState<number[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const t = useTries(onAnswer);
  const [a, b] = picked;
  const ways = useMemo(() => (a === undefined || b === undefined ? [] : resolvents(steps[a]!.clause, steps[b]!.clause)), [a, b, steps]);
  const joins = a !== undefined && b === undefined ? factors(steps[a]!.clause) : [];
  const add = (clause: Clause, from: number[], puts?: string[]) => {
    const old = steps.findIndex((s) => showClause(s.clause) === showClause(clause));
    setPicked([]);
    if (old >= 0) return setNote(`That gives ${showClause(clause)}, which is already there as number ${old + 1}.`);
    setNote(null);
    setSteps([...steps, { clause, from, puts }]);
    if (!clause.length) t.check({ ok: true });
  };
  const tap = (i: number) => {
    setNote(null);
    if (picked.includes(i)) return setPicked(picked.filter((x) => x !== i));
    if (picked.length !== 1) return setPicked([i]);
    const first = picked[0]!;
    const found = resolvents(steps[first]!.clause, steps[i]!.clause);
    if (!found.length) { setNote('Nothing in one cancels something in the other: they need the same predicate, once with ¬ and once without, that can be made to match.'); return setPicked([]); }
    if (found.length === 1) return add(found[0]!.clause, [first, i], found[0]!.puts);
    setPicked([first, i]);
  };
  const answer = useMemo(() => refutation(card.clauses), [card]);
  return (
    <>
      <Front text={card.prompt ?? 'Get to the empty clause.'} />
      {card.key && <p className="muted small">{Object.entries(card.key).map(([k, v]) => `${k}: ${v}`).join('; ')}</p>}
      {!outcome && (
        <>
          <p className="muted small">Tap two clauses to combine them. A new one is added below. You’re done when you reach □.</p>
          <ol className="refutation pick" data-testid="clauses">
            {steps.map((s, i) => (
              <li key={i}>
                <button type="button" className={picked.includes(i) ? 'on' : ''} aria-pressed={picked.includes(i)} onClick={() => tap(i)}>
                  <span className="num">{i + 1}</span><span className="math">{showClause(s.clause)}</span>
                  {s.from.length > 0 && <span className="muted small">from {s.from.map((j) => j + 1).join(' and ')}{s.puts?.length ? `: ${s.puts.join(', ')}` : ''}</span>}
                </button>
              </li>
            ))}
          </ol>
          {ways.length > 1 && <><p className="small">These two can be combined in more than one way. Which do you want?</p><div className="actions">{ways.map((w, k) => <button key={k} type="button" className="math" onClick={() => add(w.clause, [a!, b!], w.puts)}>{showClause(w.clause)}</button>)}</div></>}
          {joins.length > 0 && <div className="actions">{joins.map((c, k) => <button key={k} type="button" className="math" onClick={() => add(c, [a!])}>Make two parts the same: {showClause(c)}</button>)}</div>}
          {note && <p className="hint" role="status" data-testid="test-problem">{note}</p>}
          {steps.length > start.length && <div className="actions"><button type="button" className="link" onClick={() => { setSteps(steps.slice(0, -1)); setPicked([]); setNote(null); }}>Take the last one back</button></div>}
          <Actions t={t} hint={card.hint} />
        </>
      )}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          <StepLines steps={t.gaveUp && answer.found ? answer.steps : steps} />
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </>
  );
}

function shuffle(n: number): number[] {
  const xs = Array.from({ length: n }, (_, i) => i);
  for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [xs[i], xs[j]] = [xs[j]!, xs[i]!]; }
  return xs;
}

export function StepsView({ card, outcome, onAnswer }: Props<StepsCard>) {
  const all = useMemo(() => [...card.steps, ...(card.decoys ?? [])].map((s) => s.say), [card]);
  const pool = useMemo(() => shuffle(all.length), [all]);
  const [order, setOrder] = useState<number[]>([]);
  const t = useTries(onAnswer);
  const move = (next: number[]) => { setOrder(next); t.clear(); };
  return (
    <>
      <Front text={card.prompt} />
      {!outcome && (
        <>
          <p className="muted small">Tap the steps in the order they should come; tap one in the proof to take it out.{card.decoys?.length ? ' Not every step belongs.' : ''}</p>
          <p className="label">Your proof</p>
          <ol className="lines prose" data-testid="arranged">{order.map((i, k) => <li key={i}><button type="button" onClick={() => move(order.filter((x) => x !== i))}><span className="num">{k + 1}</span><span><Rich text={all[i]!} /></span></button></li>)}</ol>
          <p className="label">Steps left</p>
          <ul className="lines pool prose" data-testid="pool">{pool.map((i) => !order.includes(i) && <li key={i}><button type="button" onClick={() => move([...order, i])}><span><Rich text={all[i]!} /></span></button></li>)}</ul>
          <Actions t={t} onCheck={() => t.check(judgeSteps(card, order))} disabled={!order.length} />
        </>
      )}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          <ol className="proof-steps">{(t.gaveUp ? card.steps.map((_, i) => i) : order).map((i) => <li key={i}><Rich text={all[i]!} /></li>)}</ol>
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </>
  );
}
