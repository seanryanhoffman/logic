import { useMemo, useState } from 'react';
import type { KripkeCard, TreeCard, ValuesCard, WorldsCard } from '../../engine/types';
import { print } from '../../logic/print';
import { judgeKripke, kripkeLetters, kripkeParts, offers, read, sayLaw, treeParts, valueTable, whyNothing, worldsAnswer, type Offer } from '../../modal/cards';
import { allClosed, apply, finished, startTree, type Fresh, type Tree } from '../../modal/tree';
import { LOGICS, valueOf } from '../../modal/values';
import type { WorldsDef } from '../../modal/worlds';
import { TreeOutcome, waitingRows } from '../modal/Lesson';
import { TreeView } from '../modal/TreeView';
import { AnyWorlds, taken, WorldsEditor, WorldsView } from '../modal/WorldsView';
import { RIGHT, Verdict, WRONG } from './CardView';
import { Actions, AFTER_A_MISS, Front, useTries, type CardProps } from './tries';
import { Rich } from './Rich';

const Explain = ({ text }: { text?: string }) => (text ? <p><Rich text={text} /></p> : null);

export function WorldsCardView({ card, outcome, onAnswer }: CardProps<WorldsCard>) {
  const [picked, setPicked] = useState<string[]>([]);
  const answer = useMemo(() => worldsAnswer(card), [card]);
  const word = card.tongue === 'time' ? 'moment' : 'world';
  const right = picked.length === answer.length && picked.every((w) => answer.includes(w));
  const mark = (w: string) => (outcome ? (answer.includes(w) !== picked.includes(w) ? 'miss' : '') : '');
  return (
    <>
      <Front text={card.prompt ?? `Tap every ${word} at which this is true.`} />
      <p className="math big">{print(read(card.formula, card.tongue))}</p>
      <AnyWorlds def={card.model} on={outcome ? answer : picked} mark={mark} onWorld={outcome ? undefined : (w) => setPicked(picked.includes(w) ? picked.filter((x) => x !== w) : [...picked, w])} />
      {!outcome && (
        <div className="actions">
          <button type="button" className="primary" onClick={() => onAnswer(right ? RIGHT : WRONG)}>{picked.length ? 'Check' : `At no ${word}`}</button>
        </div>
      )}
      {outcome && (
        <Verdict right={right}>
          <p>It’s true at {answer.length === 0 ? `no ${word}` : answer.length === Object.keys(card.model.worlds).length ? `every ${word}` : answer.join(', ')}.{!right && picked.length > 0 && ` You tapped ${[...picked].sort().join(', ')}.`}</p>
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

export function KripkeView({ card, outcome, onAnswer }: CardProps<KripkeCard>) {
  const extra = useMemo(() => ({ ...(card.closed && { closed: card.closed }), ...(card.grows && { grows: true as const }) }), [card]);
  const [def, setDef] = useState<WorldsDef>(() => ({ worlds: { 1: '' }, arrows: '', ...extra }));
  const p = useMemo(() => kripkeParts(card), [card]);
  const letters = useMemo(() => { const l = kripkeLetters(card); return l.length ? l : ['A']; }, [card]);
  const t = useTries(onAnswer);
  const place = card.grows ? 'point' : card.tongue === 'time' ? 'moment' : 'world';
  const asked = [
    ...p.everywhere.map((f) => [print(f), `true at every ${place}`, 'yes'] as const),
    ...p.truths.map((f) => [print(f), `true at ${place} 1`, 'yes'] as const),
    ...p.falses.map((f) => [print(f), `false at ${place} 1`, 'no'] as const),
  ];
  return (
    <>
      <Front text={card.prompt ?? `Build a model in which this holds.`} />
      <ul className="premises" aria-label="What’s asked">
        {asked.map(([f, what, tone]) => <li key={f + what} className="math">{f} <span className={`tag ${tone}`}>{what}</span></li>)}
        {card.laws?.map((l) => <li key={l}>The arrows are {sayLaw(l)}.</li>)}
        {card.linear && <li>Time is a single line: draw each moment’s arrow to the next one only.</li>}
        {card.most && <li>At most {card.most} {card.most === 1 ? place : `${place}s`}.</li>}
      </ul>
      {card.key && <p className="muted small">{Object.entries(card.key).map(([k, v]) => `${k}: ${v}`).join('; ')}</p>}
      <WorldsView def={def} />
      <WorldsEditor def={def} letters={letters} onChange={(d) => { setDef(d); t.clear(); }} disabled={Boolean(outcome)} />
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeKripke(card, def))} hint={card.hint} />}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          {t.gaveUp && <><p>One that works:</p><WorldsView def={{ ...card.solution, ...extra }} /></>}
          <Explain text={card.explain} />
        </Verdict>
      )}
      {!outcome && !taken(def) && <p className="muted small">Only the arrows you draw are there.</p>}
    </>
  );
}

const Way = ({ rows }: { rows: Fresh[] }) => <span className="way">{rows.map((r, i) => <span key={i} className="row"><span className="w">{r.w}</span><b className={r.sign ? 'yes' : 'no'}>{r.sign ? 'T' : 'F'}</b><span className="math">{print(r.f)}</span></span>)}</span>;

export function TreeCardView({ card, outcome, onAnswer }: CardProps<TreeCard>) {
  const system = card.system ?? 'K';
  const { premises, conclusion } = useMemo(() => treeParts(card), [card]);
  const [tree, setTree] = useState<Tree>(() => startTree(premises, conclusion));
  const [at, setAt] = useState<number | null>(null);
  const [says, setSays] = useState<string | null>(null);
  const [slips, setSlips] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const waiting = useMemo(() => waitingRows(tree, system), [tree, system]);
  const choice = useMemo(() => (at === null ? null : offers(tree, at, system)), [tree, at, system]);
  const go = (id: number, missed: number) => {
    const next = apply(tree, id, system);
    if (!next) return;
    const old = new Set(idsOf(tree));
    setFresh(new Set(idsOf(next).filter((i) => !old.has(i))));
    setTree(next);
    setAt(null);
    setSays(null);
    if (allClosed(next) || finished(next, system)) onAnswer(missed ? AFTER_A_MISS : RIGHT);
  };
  const tap = (id: number) => {
    if (outcome) return;
    setSays(null);
    if (!waiting.has(id)) { setAt(null); setSays(whyNothing(tree, id)); return; }
    const row = rowOf(tree, id)!;
    if (card.ask === 'all' || row.f.k === 'mod') setAt(at === id ? null : id);
    else go(id, slips);
  };
  const pick = (o: Offer) => {
    if (o.right) return go(at!, slips);
    setSlips(slips + 1);
    setSays('That isn’t what the line gives. Think of what it says, and about which world.');
  };
  const open = allClosed(tree) ? null : finished(tree, system);
  const theorem = !premises.length;
  return (
    <>
      <Front text={card.prompt ?? (theorem ? 'Is this true at every world of every model? Grow the tree to find out.' : 'Does the conclusion follow? Grow the tree to find out.')} />
      <p className="math big">{theorem ? print(conclusion) : `${premises.map((f) => print(f)).join(', ')} ⊢ ${print(conclusion)}`}</p>
      {system !== 'K' && <p className="muted small">With the arrows of {system}.</p>}
      {!outcome && <p className="muted small">Tap a line to take it apart. {card.ask === 'all' ? 'Then say what it gives.' : 'With □ or ◇ in front, say what it gives.'}</p>}
      <div className="chip-scroll"><TreeView tree={tree} onRow={outcome ? undefined : tap} at={at} waiting={waiting} fresh={fresh} /></div>
      {!outcome && choice && (
        <div className="offers" role="group" aria-label={`What line ${at! + 1} gives`} data-testid="offers">
          <p className="label">Line {at! + 1} gives</p>
          {choice.map((o, i) => <button key={i} type="button" className="option" onClick={() => pick(o)}>{o.ways.map((w, k) => <span key={k}>{k > 0 && <span className="muted small or">or, on a branch of its own</span>}<Way rows={w} /></span>)}</button>)}
        </div>
      )}
      {says && !outcome && <p className="hint" role="status" data-testid="test-problem">{says}</p>}
      {!outcome && <div className="actions"><button type="button" className="link" onClick={() => { let t = tree; for (let n = 0; n < 60 && !allClosed(t) && !finished(t, system); n++) { const id = [...waitingRows(t, system)][0]!; t = apply(t, id, system)!; } setTree(t); setGaveUp(true); setAt(null); onAnswer(WRONG); }}>Show the rest</button></div>}
      {outcome && (
        <Verdict right={!gaveUp && slips === 0}>
          {!gaveUp && slips > 0 && <p>Done, after {slips} {slips === 1 ? 'wrong pick' : 'wrong picks'}.</p>}
          <TreeOutcome grown={{ closed: !open, open: open?.rows ?? null }} system={system} theorem={theorem} />
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}
const idsOf = (t: Tree): number[] => [...t.rows.map((r) => r.id), ...t.kids.flatMap(idsOf)];
const rowOf = (t: Tree, id: number): Tree['rows'][number] | undefined => t.rows.find((r) => r.id === id) ?? t.kids.map((k) => rowOf(k, id)).find(Boolean);

export function ValuesView({ card, outcome, onAnswer }: CardProps<ValuesCard>) {
  const t = useMemo(() => valueTable(card), [card]);
  const L = LOGICS[card.logic];
  const [cells, setCells] = useState<(string | null)[][]>(() => t.rows.map(() => t.formulas.map(() => null)));
  const truth = (r: number, k: number) => valueOf(t.formulas[k]!, t.rows[r]!, card.logic);
  const wrong = outcome ? cells.map((row, r) => row.map((c, k) => c !== truth(r, k))) : null;
  const n = wrong ? wrong.flat().filter(Boolean).length : 0;
  const tap = (r: number, k: number) => { if (outcome) return; setCells(cells.map((row, i) => (i !== r ? row : row.map((c, j) => (j !== k ? c : c === null ? t.values[0]! : t.values[t.values.indexOf(c) + 1] ?? null))))); };
  return (
    <>
      <Front text={card.prompt ?? `Fill in the table${t.formulas.length > 1 ? 's' : ''}, with the values of ${L.name}.`} />
      <p className="muted small">Tap a cell to go through {t.values.join(', ')} and blank.</p>
      <div className="table-wrap">
        <table className="truth fill" data-testid="values-fill">
          <thead><tr>{t.letters.map((l) => <th key={l}>{l}</th>)}{t.formulas.map((f, k) => <th key={k} className="main">{print(f)}</th>)}</tr></thead>
          <tbody>
            {t.rows.map((row, r) => (
              <tr key={r}>
                {t.letters.map((l) => <td key={l} className="letter">{row[l]}</td>)}
                {t.formulas.map((_, k) => (
                  <td key={k} className={wrong?.[r]![k] ? 'cell-wrong' : outcome ? 'cell-right' : ''}>
                    <button type="button" className="cell" aria-label={`Row ${r + 1}, column ${k + 1}`} onClick={() => tap(r, k)}>{outcome && wrong?.[r]![k] ? truth(r, k) : cells[r]![k] ?? ''}</button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!outcome && <div className="actions"><button type="button" className="primary" disabled={cells.some((r) => r.includes(null))} onClick={() => onAnswer(cells.every((row, r) => row.every((c, k) => c === truth(r, k))) ? RIGHT : WRONG)}>Check table</button></div>}
      {outcome && <Verdict right={n === 0}>{n > 0 && <p>{n === 1 ? '1 cell was wrong; it now shows the right value, marked.' : `${n} cells were wrong; they now show the right values, marked.`}</p>}<Explain text={card.explain} /></Verdict>}
    </>
  );
}
