import { useMemo, useState } from 'react';
import { counterModelProblem, describeModelDef, evaluateAnswer } from '../../engine/cards';
import type { CounterModelCard, EvaluateCard } from '../../engine/types';
import { checkCounterModel, type Interpretation } from '../../logic/models';
import { parse } from '../../logic/parse';
import { print } from '../../logic/print';
import { signatureOf } from '../../logic/syntax';
import { describeModel } from '../logic/TruthTable';
import type { Outcome } from './CardView';
import { RIGHT, WRONG } from './CardView';
import { Rich } from './Rich';

// Cards about models (forall x part VI): say whether a sentence is true in a given model, and build
// a counter-model to an invalid argument. The model checker grades both.

interface Props<C> {
  card: C;
  outcome: Outcome | null;
  onAnswer: (o: Outcome) => void;
}

function Verdict({ right, children }: { right: boolean; children?: React.ReactNode }) {
  return (
    <div className={`feedback ${right ? 'right' : 'wrong'}`} role="status" data-testid="feedback">
      <p className="verdict-line">{right ? 'Right.' : 'Not quite.'}</p>
      {children}
    </div>
  );
}

export function EvaluateView({ card, outcome, onAnswer }: Props<EvaluateCard>) {
  const answer = useMemo(() => evaluateAnswer(card), [card]);
  const [picked, setPicked] = useState<boolean | null>(null);
  return (
    <>
      <p className="front" data-testid="card-front"><Rich text={card.prompt ?? 'Is this sentence true in the model?'} /></p>
      <ul className="model-lines" aria-label="The model">
        {describeModelDef(card.model).map((l, i) => <li key={i}>{l}</li>)}
      </ul>
      <p className="math big">{print(parse(card.sentence))}</p>
      <div className="options" role="group" aria-label="Choices">
        {[true, false].map((v) => {
          const state = picked === null ? '' : v === answer ? ' right' : v === picked ? ' wrong' : ' dim';
          return (
            <button
              key={String(v)}
              type="button"
              className={`option${state}`}
              disabled={picked !== null}
              onClick={() => {
                setPicked(v);
                onAnswer(v === answer ? RIGHT : WRONG);
              }}
            >
              {v ? 'True' : 'False'}
            </button>
          );
        })}
      </div>
      {outcome && picked !== null && <Verdict right={picked === answer}><p>It is {answer ? 'true' : 'false'} in this model.</p></Verdict>}
    </>
  );
}

const MAX_SIZE = 4;
const obj = (i: number) => String(i + 1);

/** Pick a domain size, what each name refers to, and each predicate's extension. */
export function ModelBuilder({ arities, names, model, onChange, disabled }: {
  arities: [string, number][];
  names: string[];
  model: Interpretation;
  onChange: (m: Interpretation) => void;
  disabled: boolean;
}) {
  const has = (p: string, t: number[]) => (model.preds[p] ?? []).some((u) => u.join(',') === t.join(','));
  const toggle = (p: string, t: number[]) => {
    const ext = model.preds[p] ?? [];
    const next = has(p, t) ? ext.filter((u) => u.join(',') !== t.join(',')) : [...ext, t];
    onChange({ ...model, preds: { ...model.preds, [p]: next } });
  };
  const resize = (size: number) => {
    const fit = (t: number[]) => t.every((x) => x < size);
    const preds = Object.fromEntries(Object.entries(model.preds).map(([p, ext]) => [p, ext.filter(fit)]));
    const nm = Object.fromEntries(Object.entries(model.names).map(([n, v]) => [n, Math.min(v, size - 1)]));
    onChange({ size, names: nm, preds });
  };
  const range = Array.from({ length: model.size }, (_, i) => i);
  return (
    <fieldset className="model-builder" disabled={disabled}>
      <div className="mb-row">
        <span className="mb-label">Objects</span>
        <div className="chips" role="group" aria-label="How many objects">
          {Array.from({ length: MAX_SIZE }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" className={`chip${model.size === n ? ' on' : ''}`} aria-pressed={model.size === n} onClick={() => resize(n)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      {names.map((n) => (
        <div className="mb-row" key={n}>
          <span className="mb-label math">{n} refers to</span>
          <div className="chips" role="group" aria-label={`What ${n} refers to`}>
            {range.map((d) => (
              <button key={d} type="button" className={`chip${model.names[n] === d ? ' on' : ''}`} aria-pressed={model.names[n] === d} onClick={() => onChange({ ...model, names: { ...model.names, [n]: d } })}>
                {obj(d)}
              </button>
            ))}
          </div>
        </div>
      ))}
      {arities.map(([p, a]) => (
        <div className="mb-row" key={p}>
          {a === 0 && (
            <>
              <span className="mb-label math">{p} is</span>
              <div className="chips" role="group" aria-label={`Whether ${p} is true`}>
                <button type="button" className={`chip${has(p, []) ? ' on' : ''}`} aria-pressed={has(p, [])} onClick={() => toggle(p, [])}>true</button>
              </div>
            </>
          )}
          {a === 1 && (
            <>
              <span className="mb-label"><span className="math">{p}</span> holds of</span>
              <div className="chips" role="group" aria-label={`What ${p} holds of`}>
                {range.map((d) => (
                  <button key={d} type="button" className={`chip${has(p, [d]) ? ' on' : ''}`} aria-pressed={has(p, [d])} onClick={() => toggle(p, [d])}>
                    {obj(d)}
                  </button>
                ))}
              </div>
            </>
          )}
          {a === 2 && (
            <>
              <span className="mb-label"><span className="math">{p}</span> holds of the pairs ticked (row first)</span>
              <table className="mb-grid" aria-label={`Pairs ${p} holds of`}>
                <thead>
                  <tr><th />{range.map((y) => <th key={y} scope="col">{obj(y)}</th>)}</tr>
                </thead>
                <tbody>
                  {range.map((x) => (
                    <tr key={x}>
                      <th scope="row">{obj(x)}</th>
                      {range.map((y) => (
                        <td key={y}>
                          <button type="button" className={`cell${has(p, [x, y]) ? ' on' : ''}`} aria-pressed={has(p, [x, y])} aria-label={`${p}(${obj(x)}, ${obj(y)})`} onClick={() => toggle(p, [x, y])}>
                            {has(p, [x, y]) ? '✓' : ''}
                          </button>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      ))}
    </fieldset>
  );
}

export function CounterModelView({ card, outcome, onAnswer }: Props<CounterModelCard>) {
  const problem = useMemo(() => counterModelProblem(card), [card]);
  const sig = useMemo(() => signatureOf([...problem.premises, problem.conclusion]), [problem]);
  const arities = useMemo(() => [...sig.preds.entries()].sort(), [sig]);
  const names = useMemo(() => [...sig.names].sort(), [sig]);
  const [model, setModel] = useState<Interpretation>(() => ({ size: 2, names: Object.fromEntries(names.map((n) => [n, 0])), preds: {} }));
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);

  function check() {
    const v = checkCounterModel(problem.premises, problem.conclusion, model);
    if (v.ok) {
      setMessage(null);
      onAnswer(failed ? { allowed: [1, 2] } : RIGHT);
      return;
    }
    setFailed(true);
    if ('problems' in v) setMessage(v.problems.join(' '));
    else {
      const parts = v.falsePremises.map((i) => `premise ${i + 1} (${print(problem.premises[i])}) is false`);
      if (v.conclusionTrue) parts.push(`the conclusion (${print(problem.conclusion)}) is true`);
      setMessage(`In your model ${parts.join(', and ')}.`);
    }
  }

  return (
    <>
      <p className="front" data-testid="card-front"><Rich text={card.prompt ?? 'Build a model that makes every premise true and the conclusion false.'} /></p>
      <ul className="premises" aria-label="The argument">
        {problem.premises.map((p, i) => <li key={i} className="math">{print(p)}</li>)}
        <li className="math conclusion">∴ {print(problem.conclusion)}</li>
      </ul>
      <ModelBuilder arities={arities} names={names} model={model} onChange={(m) => { setModel(m); setMessage(null); }} disabled={Boolean(outcome)} />
      {!outcome && (
        <div className="actions">
          <button type="button" className="primary" onClick={check}>Check</button>
          {card.hint && <details className="hint-toggle"><summary>Hint</summary><p className="hint"><Rich text={card.hint} /></p></details>}
          <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show a model</button>
        </div>
      )}
      {!outcome && message && <p className="hint" role="status" data-testid="model-message">{message}</p>}
      {outcome && (
        <Verdict right={!gaveUp}>
          {gaveUp ? (
            <>
              <p>One model that works:</p>
              <ul className="model-lines">{describeModel(problem.example, sig.preds).map((l, i) => <li key={i}>{l}</li>)}</ul>
            </>
          ) : (
            <p>Every premise is true in your model and the conclusion is false, so the argument is invalid.</p>
          )}
        </Verdict>
      )}
    </>
  );
}
