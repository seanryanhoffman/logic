import { useMemo, useState } from 'react';
import type { AsmCard, BitsCard, ChipCard, TraceCard, WiresCard } from '../../engine/types';
import { make } from '../../chips/hdl';
import { headerOf, judgeAsm, judgeChip, modelOf, placeName, sameText, traceOf, type AsmTrouble, type ChipTrouble } from '../../chips/judge';
import { headOf, LIBRARY } from '../../chips/library';
import { bitsOf } from '../../chips/bits';
import { BitRow, Readings } from '../chips/BitRow';
import { ChipNote, LiveChip, readChip, sizeOf } from '../chips/ChipPlayground';
import { Drawing } from '../chips/Drawing';
import { ChipCode, TwigCode } from '../chips/LessonChips';
import { AsmErrors, Given, Screen, TwigBoard } from '../chips/TwigBoard';
import { CodeEditor } from '../prolog/CodeEditor';
import { DataTable } from '../sql/Table';
import { Options, RIGHT, Verdict, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

interface Props<C> { card: C; outcome: Outcome | null; onAnswer: (o: Outcome) => void }
/** Solved only after a failed try: it counts, but it wasn't easy. */
const AFTER_A_MISS: Outcome = { allowed: [1, 2] };
const Front = ({ text }: { text: string }) => <div className="front task-prompt" data-testid="card-front"><Rich text={text} /></div>;
const flat = (s: string) => s.replace(/#.*$/gm, '').replace(/\s+/g, '').toLowerCase();

/** The chips a card allows, with their inputs and outputs. */
export function Parts({ parts }: { parts: readonly string[] }) {
  return <div className="chip-parts"><p className="label">You can use</p><ul>{parts.map((p) => <li key={p}><code>{headOf(p)}</code></li>)}</ul></div>;
}

function ChipProblem({ t, card, source }: { t: ChipTrouble; card: ChipCard; source: string }) {
  const model = useMemo(() => modelOf(card), [card]);
  if (t.line) return <div data-testid="test-problem"><ChipNote error={t.problem} line={t.line} source={source} /></div>;
  const show = (v: number | undefined, width: number) => (width > 1 && width < 5 ? bitsOf(v ?? 0, width) : (v ?? 0));
  return (
    <div data-testid="test-problem">
      <p className="hint" role="status"><Rich text={t.problem} /></p>
      {t.moments && (
        <DataTable
          label="Where it goes wrong" mark={(i) => (i === t.moments!.length - 1 ? 'wrongly' : '')}
          table={{
            columns: [...(model.remembers ? ['tick'] : []), ...model.ins.map((p) => p.name), ...model.outs.flatMap((p) => [`${p.name}: yours`, 'right'])],
            rows: t.moments.map((m, i) => [...(model.remembers ? [i + 1] : []), ...model.ins.map((p) => show(m.ins[p.name], p.width)), ...model.outs.flatMap((p) => [show(m.got[p.name], p.width), show(m.want[p.name], p.width)])]),
          }}
        />
      )}
    </div>
  );
}

export function ChipView({ card, outcome, onAnswer }: Props<ChipCard>) {
  const first = (card.starter ?? [headerOf(card), '  ']).join('\n');
  const [source, setSource] = useState(first);
  const [trouble, setTrouble] = useState<ChipTrouble | null>(null);
  const [missed, setMissed] = useState(false);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const answer = card.solution.join('\n');
  const now = useMemo(() => (drawn || outcome ? readChip(gaveUp ? answer : source) : null), [drawn, outcome, gaveUp, answer, source]);
  const check = () => {
    const t = judgeChip(card, source);
    setTrouble(t);
    if (!t) onAnswer(missed ? AFTER_A_MISS : RIGHT);
    // A slip in the writing isn't a failed try, and neither is a chip that works but could be smaller.
    else if (t.moments) setMissed(true);
  };
  return (
    <>
      <Front text={card.prompt} />
      {!outcome && (
        <>
          <Parts parts={card.parts} />
          <CodeEditor lang="chip" label="Your chip" testId="chip-input" minRows={3} value={source} keys={[...card.parts.map((p) => `${p}(`), ',', ')', '=', '[', ']', '..']} onChange={(s) => { setSource(s); setTrouble(null); }} />
          <div className="actions">
            <button type="button" className="primary" disabled={!source.trim()} onClick={check}>Check</button>
            <button type="button" className="link" onClick={() => setDrawn(!drawn)}>{drawn ? 'Hide the drawing' : 'Draw it'}</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {trouble && <ChipProblem t={trouble} card={card} source={source} />}
          {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
          {drawn && now && ('error' in now ? !trouble && <ChipNote error={now.error} line={now.line} source={source} /> : <LiveChip key={source} circuit={now.circuit} />)}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here is one way:' : 'Right.'}</p>
          <ChipCode text={gaveUp ? answer : source.trimEnd()} />
          {now && 'circuit' in now && <LiveChip circuit={now.circuit} />}
          {!gaveUp && flat(source) !== flat(answer) && <details><summary className="small">Another way</summary><ChipCode text={answer} /><p className="muted small">{sizeOf(modelOf(card))}</p></details>}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </div>
      )}
    </>
  );
}

export function WiresView({ card, outcome, onAnswer }: Props<WiresCard>) {
  const circuit = useMemo(() => {
    const c = make(card.chip.join('\n'), LIBRARY);
    for (const [n, v] of Object.entries(card.set)) c.set(n, v);
    c.settle();
    return c;
  }, [card]);
  const [on, setOn] = useState<ReadonlySet<number>>(new Set());
  const lit = (i: number) => circuit.read(circuit.parts[i]!.nets[0]!) === 1;
  const right = circuit.parts.every((_, i) => lit(i) === on.has(i));
  return (
    <>
      <Front text={card.prompt ?? 'Tap every gate that gives a 1.'} />
      <Drawing
        circuit={circuit} dark={!outcome} onPart={outcome ? undefined : (i) => setOn((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n; })}
        mark={(i) => (!outcome ? (on.has(i) ? 'picked' : '') : lit(i) !== on.has(i) ? 'missed' : lit(i) ? 'good' : '')}
      />
      {!outcome && <div className="actions"><button type="button" className="primary" onClick={() => onAnswer(right ? RIGHT : WRONG)}>{on.size ? `Check ${on.size} ${on.size === 1 ? 'gate' : 'gates'}` : 'None of them'}</button></div>}
      {outcome && (
        <Verdict right={right}>
          {!right && <p className="muted small">The lit wires carry a 1. The gates marked in orange are the ones you had wrong.</p>}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </>
  );
}

export function BitsView({ card, outcome, onAnswer }: Props<BitsCard>) {
  const [value, setValue] = useState(0);
  const [typed, setTyped] = useState('');
  const reading = card.gives !== undefined;
  const right = reading ? sameText(typed, card.gives!) : value === card.value;
  return (
    <>
      <Front text={card.prompt} />
      {!outcome && (reading ? (
        <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) onAnswer(right ? RIGHT : WRONG); }}>
          <BitRow value={card.value} width={card.width} fields={card.fields} />
          <label className="logic-input"><span>Your answer</span><input className="source" data-testid="bits-input" value={typed} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} /></label>
          <div className="actions"><button className="primary" disabled={!typed.trim()}>Check</button></div>
        </form>
      ) : (
        <>
          <BitRow value={value} width={card.width} fields={card.fields} onChange={setValue} />
          <div className="actions"><button type="button" className="primary" onClick={() => onAnswer(right ? RIGHT : WRONG)}>Check</button></div>
        </>
      ))}
      {outcome && (
        <Verdict right={right}>
          {!reading && !right && <><p className="label">Yours</p><BitRow value={value} width={card.width} fields={card.fields} wrong={value ^ card.value} /><p className="label">Right</p></>}
          <BitRow value={card.value} width={card.width} fields={card.fields} worth={card.width <= 8 && !card.fields} />
          {reading && <p>{!right && <>You typed <code className="source">{typed}</code>. </>}It’s <code className="source">{card.gives}</code>.</p>}
          {card.as && <Readings value={card.value} width={card.width} as={card.as} />}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </>
  );
}

function AsmProblem({ t, text }: { t: AsmTrouble; text: string }) {
  if (t.errors) return <div data-testid="test-problem"><AsmErrors errors={t.errors} text={text} /></div>;
  return (
    <div data-testid="test-problem">
      <p className="hint" role="status"><Rich text={t.problem} /></p>
      {t.given && <Given given={t.given} />}
      {t.looks?.map((l) => (l.place === 'screen' ? (
        <div key={l.place} className="two-tables"><div><p className="label">Yours</p><Screen rows={l.got.split(',').map(Number)} /></div><div><p className="label">It should be</p><Screen rows={l.want.split(',').map(Number)} /></div></div>
      ) : <p key={l.place} className="small"><Rich text={placeName(l.place).replace(/^[mt]/, (c) => c.toUpperCase())} />: {l.got === l.want ? <code className="source">{l.got || 'nothing'}</code> : <>yours is <code className="source">{l.got || 'nothing'}</code>, and it should be <code className="source">{l.want || 'nothing'}</code></>}.</p>))}
    </div>
  );
}

export function AsmView({ card, outcome, onAnswer }: Props<AsmCard>) {
  const [text, setText] = useState((card.starter ?? []).join('\n'));
  const [trouble, setTrouble] = useState<AsmTrouble | null>(null);
  const [missed, setMissed] = useState(false);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [steps, setSteps] = useState(false);
  const answer = card.solution.join('\n');
  const check = () => {
    const t = judgeAsm(card, text);
    setTrouble(t);
    if (!t) onAnswer(missed ? AFTER_A_MISS : RIGHT);
    else if (!t.errors && !t.works) setMissed(true);
  };
  return (
    <>
      <Front text={card.prompt} />
      <Given given={card.given?.[0]} />
      {!outcome && (
        <>
          <CodeEditor lang="twig" label="Your program" testId="twig-input" minRows={4} value={text} onChange={(s) => { setText(s); setTrouble(null); }} />
          <div className="actions">
            <button type="button" className="primary" disabled={!text.trim()} onClick={check}>Check</button>
            <button type="button" className="link" disabled={!text.trim()} onClick={() => setSteps(!steps)}>{steps ? 'Hide the steps' : 'Step through it'}</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {trouble && <AsmProblem t={trouble} text={text} />}
          {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
          {steps && text.trim() && <TwigBoard key={text} text={text} given={trouble?.given ?? card.given?.[0]} show={card.look} />}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here is one way:' : 'Right.'}</p>
          <TwigBoard text={gaveUp ? answer : text.trimEnd()} given={card.given?.[0]} show={card.look} />
          {!gaveUp && flat(text) !== flat(answer) && <details><summary className="small">Another way</summary><TwigCode text={answer} /></details>}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </div>
      )}
    </>
  );
}

export function TraceView({ card, outcome, onAnswer }: Props<TraceCard>) {
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const answer = useMemo(() => traceOf(card), [card]);
  const right = picked === null ? sameText(typed, answer) : card.choices![picked] === card.answer;
  const text = card.program.join('\n');
  return (
    <>
      <Front text={card.prompt ?? `What stands in ${placeName(card.ask)} at the end?`} />
      <TwigCode text={text} />
      <Given given={card.given} />
      {card.choices ? (
        <Options options={card.choices} answer={card.choices.indexOf(card.answer)} picked={picked} onPick={(i) => { setPicked(i); onAnswer(card.choices![i] === card.answer ? RIGHT : WRONG); }} />
      ) : !outcome && (
        <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) onAnswer(right ? RIGHT : WRONG); }}>
          <label className="logic-input"><span>{card.answer.includes(',') ? 'The numbers, with commas between them' : 'Your answer'}</span><input className="source" data-testid="trace-input" value={typed} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} /></label>
          <div className="actions"><button className="primary" disabled={!typed.trim()}>Check</button></div>
        </form>
      )}
      {outcome && (
        <Verdict right={right}>
          {!card.choices && <p>{!right && <>You typed <code className="source">{typed}</code>. </>}It’s <code className="source">{card.answer}</code>.</p>}
          {card.explain && <p><Rich text={card.explain} /></p>}
          <details><summary className="small">Step through it</summary><TwigBoard text={text} given={card.given} show={[card.ask]} /></details>
        </Verdict>
      )}
    </>
  );
}
