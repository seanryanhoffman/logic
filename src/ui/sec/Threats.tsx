import { useMemo, useState } from 'react';
import { sayCost } from '../../sec/cards';
import { cheapest, priceOf, readTree, spent, type Measure, type Node } from '../../sec/tree';
import { CodeEditor } from '../prolog/CodeEditor';
import { Rich } from '../study/Rich';

export function TreeView({ tree, taken, mark = true }: { tree: Node; taken: readonly Measure[]; mark?: boolean }) {
  const way = cheapest(tree, taken), on = new Set(mark ? way.steps : []);
  const show = (n: Node) => (
    <li key={n.line}>
      <span className={on.has(n) ? 'cheap' : ''}>{n.name}{' '}{n.kind === 'leaf' ? <b>{priceOf(n, taken) !== n.cost && <s className="muted">{n.cost}</s>} {sayCost(priceOf(n, taken))}</b> : <small className="muted">{n.kind === 'any' ? 'one of these' : 'all of these'}{mark && `, ${sayCost(cheapest(n, taken).cost)}`}</small>}</span>
      {n.parts.length > 0 && <ul>{n.parts.map(show)}</ul>}
    </li>
  );
  return <ul className="threats" data-testid="threats">{show(tree)}</ul>;
}
export function Measures({ measures, taken, onChange }: { measures: readonly Measure[]; taken: readonly Measure[]; onChange?: (m: Measure[]) => void }) {
  return (
    <>
      <p className="label">What can be done</p>
      {measures.map((m) => <label key={m.name} className="check-row"><input type="checkbox" disabled={!onChange} checked={taken.includes(m)} onChange={(e) => onChange?.(measures.filter((x) => (x === m ? e.target.checked : taken.includes(x))))} /><span>{m.name} <b>{m.cost}</b> <small className="muted">{Object.entries(m.makes).map(([k, c]) => `“${k}” ${c === null ? 'becomes impossible' : `then costs ${c}`}`).join('; ')}</small></span></label>)}
      <p className="small">Together: <b>{spent(taken)}</b></p>
    </>
  );
}
export function LessonThreats({ text: first, measures = [], lab, onText }: { text: string; measures?: Measure[]; lab?: boolean; onText?: (t: string) => void }) {
  const [text, setText] = useState(first);
  const [taken, setTaken] = useState<Measure[]>([]);
  const { tree, errors } = useMemo(() => readTree(text), [text]);
  const way = tree && !errors.length ? cheapest(tree, taken) : null;
  return (
    <>
      {lab && <CodeEditor lang="plain" label="The tree: lines further in belong to the one above" testId="threats-input" value={text} minRows={7} onChange={(v) => { setText(v); onText?.(v); }} />}
      {errors.length > 0 && <ul className="hint" role="status">{errors.slice(0, 3).map((e, i) => <li key={i}>Line {e.line}: <Rich text={e.message} /></li>)}</ul>}
      {way && <TreeView tree={tree!} taken={taken} />}
      {measures.length > 0 && <Measures measures={measures} taken={taken} onChange={setTaken} />}
      {way && <p role="status" data-testid="cheapest">{way.cost === Infinity ? <b className="good">No way is left.</b> : <>The cheapest way costs the attacker <b>{sayCost(way.cost)}</b>: {way.steps.map((s) => s.name).join(', then ')}.</>}</p>}
    </>
  );
}
