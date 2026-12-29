import { useMemo, useState } from 'react';
import { checkAntt } from '../../antt/client';
import { fileOf, judgeAntt } from '../../antt/explain';
import type { AnttCard, HolCard, HolProofCard, LambdaCard, ReduceCard, TypeofCard } from '../../engine/types';
import { envOf, holProblem, judgeHol, judgeLambda, judgeTypeof, mayStep, sayOpen, sayResult, startOf, typeofAnswer } from '../../lambda/cards';
import { parseTerm } from '../../lambda/parse';
import { checkHol } from '../../lambda/proof';
import { redexes, step } from '../../lambda/reduce';
import { print, type Term } from '../../lambda/terms';
import { parseBarProof } from '../../logic/barproof';
import type { ProofLineInput } from '../../logic/proof';
import { AnttCode, AnttPanel } from '../hol/AnttPanel';
import { EnvLine, Names, Steps } from '../hol/Lesson';
import { TermView } from '../hol/TermView';
import { KeyboardProvider, LogicInput } from '../logic/keyboard';
import { ProofEditor } from '../logic/ProofEditor';
import { RIGHT, Verdict, WRONG } from './CardView';
import { ProofView } from './ProofView';
import { Rich } from './Rich';
import { Actions, AFTER_A_MISS, Front, useTries, type CardProps } from './tries';

const Explain = ({ text }: { text?: string }) => (text ? <p><Rich text={text} /></p> : null);

export function ReduceView({ card, outcome, onAnswer }: CardProps<ReduceCard>) {
  const [steps, setSteps] = useState<Term[]>(() => [startOf(card)]);
  const [says, setSays] = useState<string | null>(null);
  const [slips, setSlips] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  const t = steps[steps.length - 1];
  const can = useMemo(() => redexes(t), [t]);
  const tap = (path: number[], there: boolean) => {
    if (outcome) return;
    const no = there ? mayStep(t, path, card.order) : 'Nothing is waiting to go in there.';
    if (no) { setSays(no); setSlips(slips + 1); return; }
    setSays(null);
    const next = step(t, path);
    setSteps([...steps, next]);
    if (!redexes(next).length) onAnswer(slips ? AFTER_A_MISS : RIGHT);
  };
  const name = outcome ? sayResult(t) : null;
  return (
    <>
      <Front text={card.prompt ?? `Work it out. Tap the \`λ\` that can take what stands after it${card.order === 'outer' ? ', always the leftmost, outermost one' : card.order === 'inner' ? ', but work out what goes in before it goes in' : ''}.`} />
      <ol className="steps" aria-label="Steps">
        {steps.map((s, i) => <li key={i}><span className="then" aria-hidden="true">{i ? '⟶' : ''}</span>{i === steps.length - 1 && !outcome ? <TermView t={s} onTap={tap} redexes={can} /> : <TermView t={s} />}</li>)}
      </ol>
      {says && !outcome && <p className="hint" role="status" data-testid="test-problem">{says}</p>}
      {!outcome && <div className="actions"><button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the steps</button></div>}
      {outcome && (
        <Verdict right={!gaveUp}>
          {gaveUp ? <Steps t={t} order={card.order === 'inner' ? 'value' : 'normal'} /> : <p>Nothing is left to work out{name !== print(t) && <>: this is <span className="math">{name}</span></>}.</p>}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

export function LambdaView({ card, outcome, onAnswer }: CardProps<LambdaCard>) {
  const [text, setText] = useState('');
  const t = useTries(onAnswer);
  return (
    <KeyboardProvider>
      <Front text={card.prompt} />
      {card.type && <p className="math big">{print({ k: 'var', s: 'M' })} : {card.type}</p>}
      <EnvLine env={card.env} />
      {card.uses && <Names names={card.uses} />}
      <LogicInput mode="term" label="Your term" value={text} onChange={(v) => { setText(v); t.clear(); }} testId="lambda-input" />
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeLambda(card, text))} disabled={!text.trim()} hint={card.hint} />}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          {(t.gaveUp || print(parseTerm(card.solution)) !== shown(text)) && <p>{t.gaveUp ? 'One that works' : 'Another one'}: <span className="math">{print(parseTerm(card.solution))}</span></p>}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </KeyboardProvider>
  );
}
const shown = (text: string) => { try { return print(parseTerm(text)); } catch { return ''; } };

export function TypeofView({ card, outcome, onAnswer }: CardProps<TypeofCard>) {
  const [text, setText] = useState('');
  const t = useTries(onAnswer);
  const answer = useMemo(() => typeofAnswer(card), [card]);
  return (
    <KeyboardProvider>
      <Front text={card.prompt ?? 'What type does this have? Use letters such as A and B for parts that may be of any type.'} />
      <p className="math big"><TermView t={parseTerm(card.term)} /></p>
      <EnvLine env={card.env} />
      <LogicInput mode="type" label="Its type" value={text} onChange={(v) => { setText(v); t.clear(); }} testId="type-input" />
      {!outcome && (
        <>
          <Actions t={t} onCheck={() => t.check(judgeTypeof(card, text))} disabled={!text.trim()} />
          <div className="actions"><button type="button" onClick={() => t.check(judgeTypeof(card, null))}>It has no type</button></div>
        </>
      )}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          {answer.ok ? <p>Its type: <span className="math">{sayOpen(answer.type, card.env)}</span></p> : <p>It has no type. {answer.error}</p>}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </KeyboardProvider>
  );
}

export function HolView({ card, outcome, onAnswer }: CardProps<HolCard>) {
  const [text, setText] = useState('');
  const [model, setModel] = useState<string[] | undefined>();
  const t = useTries(onAnswer);
  const answer = print(parseTerm(card.answer, true), true);
  return (
    <KeyboardProvider>
      <Front text={card.prompt} />
      <dl className="key">{Object.entries(card.key).map(([k, v]) => <div key={k}><dt className="math">{k}</dt><dd><Rich text={v} /></dd></div>)}</dl>
      <EnvLine env={card.types} />
      <LogicInput mode="hol" label="Your sentence" value={text} onChange={(v) => { setText(v); t.clear(); setModel(undefined); }} testId="hol-input" />
      {!outcome && <Actions t={t} onCheck={() => { const j = judgeHol(card, text); setModel(j.model); t.check(j); }} disabled={!text.trim()} hint={card.hint} />}
      {!outcome && model && <ul className="premises" aria-label="A case in which they differ">{model.map((m) => <li key={m} className="math">{m}</li>)}</ul>}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          {(t.gaveUp || answer !== shownHol(text)) && <p>{t.gaveUp ? 'A right answer' : 'Another way to write it'}: <span className="math">{answer}</span></p>}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </KeyboardProvider>
  );
}
const shownHol = (text: string) => { try { return print(parseTerm(text, true), true); } catch { return ''; } };

export function HolProofView({ card, outcome, onAnswer }: CardProps<HolProofCard>) {
  const problem = useMemo(() => holProblem(card), [card]);
  const given = useMemo(() => envOf(card.types), [card]);
  const [lines, setLines] = useState<ProofLineInput[]>(() => (card.premises.length ? problem.premises.map((p) => ({ depth: 0, formula: print(p, true), rule: 'PR' })) : [{ depth: 0, formula: '', rule: '' }]));
  const [failed, setFailed] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  const [hint, setHint] = useState(false);
  const goal = print(problem.conclusion, true);
  return (
    <KeyboardProvider>
      <Front text={card.prompt ?? 'Write a proof.'} />
      <p className="math big">{problem.premises.map((p) => print(p, true)).join(', ')} ⊢ {goal}</p>
      <EnvLine env={card.types} />
      {!gaveUp && <ProofEditor lines={lines} onChange={setLines} speech={{ check: (l) => checkHol(l, problem, undefined, given), formula: 'hol', rule: 'holrule', goal }} locked={outcome !== null} onCheck={(r) => { if (outcome) return; if (r.complete) onAnswer(failed ? AFTER_A_MISS : RIGHT); else setFailed(failed + 1); }} />}
      {!outcome && (
        <div className="actions">
          {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
          <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show a solution</button>
        </div>
      )}
      {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
      {outcome && <Verdict right={!gaveUp}>{gaveUp ? <><p>One that works:</p><ProofView lines={parseBarProof(card.solution)} /></> : <p>Proof complete.</p>}</Verdict>}
    </KeyboardProvider>
  );
}

export function AnttView({ card, outcome, onAnswer }: CardProps<AnttCard>) {
  const [text, setText] = useState(card.start.join('\n'));
  const [says, setSays] = useState<string | null>(null);
  const [missed, setMissed] = useState(false);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const run = async () => {
    setSays(null);
    const j = await judgeAntt(card, text, checkAntt);
    // Asking AnTT what a hole needs is how one works, so only a file it refuses counts as a failed try.
    if (!j.says) onAnswer(missed ? AFTER_A_MISS : RIGHT);
    else { if (!j.run || j.run.ok) setSays(j.says); if (j.run?.errors.some((e) => e.kind !== 'Parse' && e.kind !== 'Scope')) setMissed(true); }
    return j.run;
  };
  return (
    <>
      <Front text={card.prompt} />
      {!gaveUp && <AnttPanel given={card.given} skip={fileOf(card, '').split('\n').length - 1} value={text} onChange={(v) => { setText(v); setSays(null); }} onRun={run} locked={outcome !== null} />}
      {says && !outcome && <p className="hint" role="status" data-testid="test-problem"><Rich text={says} /></p>}
      {!outcome && (
        <div className="actions">
          {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
          <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
        </div>
      )}
      {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
      {outcome && (
        <Verdict right={!gaveUp}>
          {gaveUp ? <p>One that works:</p> : <p>AnTT accepts it. The app’s own answer:</p>}
          <AnttCode text={card.solution.join('\n')} />
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}
