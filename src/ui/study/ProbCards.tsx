import { useEffect, useMemo, useState } from 'react';
import type { ChancesCard, IndependentCard, ModelCard, NetworkCard, NumberCard } from '../../engine/types';
import { chancesProblem, gradeNumber, networkProblem, numberAnswer, runTests, type Fault } from '../../prob/cards';
import { networkProblems, pathsBetween, query, showPath, type Network } from '../../prob/network';
import { evaluate, show } from '../../prob/num';
import { showCondition } from '../../prob/worlds';
import { valuations } from '../../logic/truth';
import { CodeEditor } from '../prolog/CodeEditor';
import { Grid } from '../prob/Grid';
import { ModelCode, RanView, runModel, startModel } from '../prob/Models';
import { NetworkBuilder } from '../prob/NetworkBuilder';
import { NetworkDrawing } from '../prob/NetworkDrawing';
import { NetworkPanel, NetworkTables } from '../prob/NetworkPanel';
import { PyCode } from '../python/PyCode';
import { PyPlayground } from '../python/PyPlayground';
import { Options, RIGHT, Verdict, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

interface Props<C> {
  card: C;
  outcome: Outcome | null;
  onAnswer: (o: Outcome) => void;
}

/** Solved only after a failed try: it counts, but it wasn't easy. */
const AFTER_A_MISS: Outcome = { allowed: [1, 2] };

/** The same number by counting: the program, which can be opened and run. */
function CountIt({ check }: { check: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <details>
      <summary className="small">The same by counting, in Python</summary>
      {open ? <PyPlayground program={check.slice(0, -1).join('\n')} line={check[check.length - 1]} /> : (
        <><PyCode text={check.join('\n')} /><button type="button" className="link small" onClick={() => setOpen(true)}>Try it</button></>
      )}
    </details>
  );
}

export function NumberView({ card, outcome, onAnswer }: Props<NumberCard>) {
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState('');
  const [right, setRight] = useState(false);
  const answer = useMemo(() => numberAnswer(card), [card]);
  const as = card.as ?? 'chance';
  const read = useMemo(() => { try { return typed.trim() ? show(evaluate(typed), as) : ''; } catch { return ''; } }, [typed, as]);
  const check = () => {
    const g = gradeNumber(card, typed);
    if (!g.ok) return setProblem(g.problem);
    setRight(g.right);
    onAnswer(g.right ? RIGHT : WRONG);
  };
  return (
    <>
      <p className="front" data-testid="card-front"><Rich text={card.prompt} /></p>
      {card.grid && <Grid rows={card.grid} />}
      {card.net && (outcome ? <NetworkPanel net={card.net} /> : <><NetworkDrawing net={card.net} /><NetworkTables net={card.net} /></>)}
      {!outcome && (
        <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) check(); }}>
          <label className="logic-input">
            <span>{as === 'chance' ? 'A fraction, a decimal or a percentage; a sum works too' : 'A number; a sum works too'}</span>
            <input type="text" className="number-input" data-testid="number-input" value={typed} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => { setTyped(e.target.value); setProblem(''); }} />
          </label>
          {/[+*×/÷^!C(-]/.test(typed) && read && <p className="muted small">That comes to {read}.</p>}
          {problem && <p className="error small" role="alert">{problem}</p>}
          <div className="actions"><button className="primary" disabled={!typed.trim()}>Check</button></div>
        </form>
      )}
      {outcome && (
        <Verdict right={right}>
          {!right && <p>You wrote <code className="math">{typed}</code>.</p>}
          <p className="answer-number" data-testid="answer-number">{show(answer, as)}</p>
          {!card.net && !/^[\d\s./%,]+$/.test(card.answer) && <p className="muted small">Worked out as <code className="math">{card.answer.replace(/\*/g, '×')}</code></p>}
          {card.explain && <p><Rich text={card.explain} /></p>}
          {card.check && <CountIt check={card.check} />}
        </Verdict>
      )}
    </>
  );
}

export function ChancesView({ card, outcome, onAnswer }: Props<ChancesCard>) {
  const rows = useMemo(() => valuations(card.letters), [card]);
  const [cells, setCells] = useState<string[]>(() => rows.map(() => ''));
  const [fault, setFault] = useState<Fault | null>(null);
  const [missed, setMissed] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [hint, setHint] = useState(false);
  const check = () => {
    const f = chancesProblem(card, cells);
    setFault(f);
    if (!f) onAnswer(missed ? AFTER_A_MISS : RIGHT);
    else if (!f.slip) setMissed(true);
  };
  const table = (values: (i: number) => React.ReactNode) => (
    <div className="table-wrap">
      <table className="truth chances">
        <thead><tr>{card.letters.map((l) => <th key={l}>{l}</th>)}<th className="main">Chance</th></tr></thead>
        <tbody>{rows.map((v, i) => <tr key={i}>{card.letters.map((l) => <td key={l} className="letter">{v.get(l) ? 'T' : 'F'}</td>)}<td>{values(i)}</td></tr>)}</tbody>
      </table>
    </div>
  );
  return (
    <>
      <p className="front" data-testid="card-front"><Rich text={card.prompt} /></p>
      {card.key && <ul className="key">{Object.entries(card.key).map(([l, t]) => <li key={l}><code className="math">{l}</code>: <Rich text={t} /></li>)}</ul>}
      <ul className="conditions">{card.conditions.map((c) => <li key={c}><code className="math">{showCondition(c)}</code></li>)}</ul>
      {!outcome && (
        <>
          {table((i) => <input type="text" className="chance-input" aria-label={`Chance when ${card.letters.map((l) => `${l} is ${rows[i]!.get(l) ? 'true' : 'false'}`).join(', ')}`} value={cells[i]} autoComplete="off" onChange={(e) => { setCells(cells.map((c, k) => (k === i ? e.target.value : c))); setFault(null); }} />)}
          <div className="actions">
            <button type="button" className="primary" onClick={check}>Check</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {fault && <p className="hint" role="status" data-testid="test-problem"><Rich text={fault.text} /></p>}
          {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here is one way:' : 'Every condition holds.'}</p>
          {table((i) => (gaveUp ? card.solution : cells)[i])}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </div>
      )}
    </>
  );
}

export function NetworkView({ card, outcome, onAnswer }: Props<NetworkCard>) {
  const [net, setNet] = useState<Network>(() => ({ vars: card.answer.vars.map((v) => (card.arrows ? { ...v, p: v.p.map(() => '') } : { id: v.id, label: v.label, parents: [], p: [''] })) }));
  const [fault, setFault] = useState('');
  const [missed, setMissed] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const check = () => {
    const slips = networkProblems(net);
    if (slips.length) return setFault(slips[0]!);
    const f = networkProblem(card, net);
    setFault(f ?? '');
    if (f) setMissed(true);
    else onAnswer(missed ? AFTER_A_MISS : RIGHT);
  };
  return (
    <>
      <p className="front task-prompt" data-testid="card-front"><Rich text={card.prompt} /></p>
      {!outcome && (
        <>
          <NetworkDrawing net={net} />
          <NetworkBuilder net={net} fixedArrows={card.arrows} onChange={(n) => { setNet(n); setFault(''); }} />
          <div className="actions">
            <button type="button" className="primary" onClick={check}>Check</button>
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {fault && <p className="hint" role="status" data-testid="test-problem"><Rich text={fault} /></p>}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here it is:' : 'That’s the network.'}</p>
          <NetworkPanel net={card.answer} />
          {card.explain && <p><Rich text={card.explain} /></p>}
        </div>
      )}
    </>
  );
}

const list = (xs: readonly string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function IndependentView({ card, outcome, onAnswer }: Props<IndependentCard>) {
  const [a, b] = card.about;
  const given = useMemo(() => card.given ?? [], [card]);
  const paths = useMemo(() => pathsBetween(card.net, a, b, new Set(given)), [card, a, b, given]);
  const open = paths.some((p) => !p.blockedBy);
  const [picked, setPicked] = useState<number | null>(null);
  const answer = open ? 0 : 1;
  const known = useMemo(() => new Map(given.map((g) => [g, true])), [given]);
  // Numbers from the network, with what's known taken as true.
  const [before, after] = useMemo(() => [query(card.net, b, given.join(',')), query(card.net, b, [...given, a].join(','))], [card, a, b, given]);
  const tick = (id: string) => `\`${id}\``;
  return (
    <>
      <NetworkDrawing net={card.net} marked={card.about} />
      <p className="front small-front" data-testid="card-front">
        <Rich text={given.length ? `You already know whether ${list(given.map(tick))} ${given.length > 1 ? 'are' : 'is'} true. If you now learn about ${tick(a)}, can that change the chance of ${tick(b)}?` : `Nothing else is known. If you learn about ${tick(a)}, can that change the chance of ${tick(b)}?`} />
      </p>
      <Options options={['Yes, it can', 'No, it can’t']} answer={answer} picked={picked} onPick={(i) => { setPicked(i); onAnswer(i === answer ? RIGHT : WRONG); }} />
      {outcome && (
        <Verdict right={picked === answer}>
          {!paths.length && <p>No path joins them at all.</p>}
          {paths.map((p) => (
            <p key={p.ids.join()}>
              <code className="math">{showPath(p)}</code>{' '}
              {!p.blockedBy ? 'is open.' : <Rich text={p.blockedBy.why === 'known' ? `is blocked: ${tick(p.blockedBy.id)} is already known.` : `is blocked: both arrows go into ${tick(p.blockedBy.id)}, and nothing is known about it.`} />}
            </p>
          ))}
          {before && after && (
            <p><Rich text={open
              ? `For example${given.length ? `, with ${list(given.map(tick))} true` : ''}: the chance of ${tick(b)} goes from ${show(before)} to ${show(after)} once ${tick(a)} is known to be true.`
              : `The chance of ${tick(b)}${given.length ? `, with ${list(given.map(tick))} true,` : ''} is ${show(before)}, whatever you learn about ${tick(a)}.`} /></p>
          )}
          <NetworkDrawing net={card.net} known={known} marked={card.about} />
        </Verdict>
      )}
    </>
  );
}

const NAMES = { problog: 'ProbLog', webppl: 'WebPPL' };

export function ModelView({ card, outcome, onAnswer }: Props<ModelCard>) {
  const [program, setProgram] = useState((card.starter ?? []).join('\n'));
  const [tried, setTried] = useState<Awaited<ReturnType<typeof runTests>> | null>(null);
  const [missed, setMissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => { startModel(card.lang).catch((e: Error) => setProblem(e.message)); }, [card.lang]);
  async function run() {
    setBusy(true);
    setProblem('');
    try {
      const r = await runTests(card, program, runModel(card.lang));
      setTried(r);
      if (r.problem === null) onAnswer(missed ? AFTER_A_MISS : RIGHT);
      else if (r.problem !== 'error') setMissed(true);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  const same = program.replace(/\s/g, '') === card.solution.join('').replace(/\s/g, '');
  const then = card.tests[0]!.then;
  return (
    <>
      <div className="front task-prompt" data-testid="card-front"><Rich text={card.prompt} /></div>
      {card.given && <><p className="label">Comes first</p><ModelCode lang={card.lang} text={card.given.join('\n')} /></>}
      {!outcome && (
        <>
          <CodeEditor lang={card.lang} label={`Your ${NAMES[card.lang]}`} testId="program-input" value={program} onChange={(v) => { setProgram(v); setTried(null); }} />
          {then && <><p className="label">Comes after</p><ModelCode lang={card.lang} text={then.join('\n')} /></>}
          <div className="actions">
            <button type="button" className="primary" disabled={busy || !program.trim()} onClick={() => void run()}>{busy ? 'Running…' : 'Run the tests'}</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {problem && <p className="error small" role="alert">{problem}</p>}
          {tried?.problem === 'error' && <RanView ran={tried.ran} />}
          {tried?.problem && tried.problem !== 'error' && (
            <div className="hint py-problem" role="status" data-testid="test-problem">
              {tried.test !== card.tests[0] && (tried.test.with ?? tried.test.then) && <><p>This was tried too{tried.test.with ? ', in place of what comes first' : ', after your lines'}:</p><ModelCode lang={card.lang} text={(tried.test.with ?? tried.test.then)!.join('\n')} /></>}
              <p><Rich text={tried.problem} /></p>
            </div>
          )}
          {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here is one way:' : 'Every test passes.'}</p>
          <ModelCode lang={card.lang} text={gaveUp ? card.solution.join('\n') : program.trimEnd()} />
          {!gaveUp && tried && <RanView ran={tried.ran} />}
          {!gaveUp && !same && <details><summary className="small">Another way</summary><ModelCode lang={card.lang} text={card.solution.join('\n')} /></details>}
        </div>
      )}
    </>
  );
}
