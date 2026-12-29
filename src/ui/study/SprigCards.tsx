import { useMemo, useState } from 'react';
import type { BracketsCard, HeapCard, LiveCard, ShareCard, SprigCard, StackCard, StemCard } from '../../engine/types';
import { askedStacks, bracketsOf, heapAnswer, judgeBrackets, judgeHeap, judgeLive, judgeShare, judgeSprig, judgeStack, judgeStem, namesOf, neededAfter, shareOf, type JudgedSprig, type JudgedStem } from '../../sprig/cards';
import { parseExpr } from '../../sprig/read';
import { treeOfExpr } from '../../sprig/draw';
import { TreeView } from '../automata/Trees';
import { CodeEditor } from '../prolog/CodeEditor';
import { SprigCode, SprigErrors } from '../sprig/Code';
import { HeapView } from '../sprig/HeapView';
import { Did } from '../sprig/Sprig';
import { StemBoard } from '../sprig/StemBoard';
import { ThreeView } from '../sprig/ThreeView';
import { Verdict } from './CardView';
import { Rich } from './Rich';
import { Actions, Front, useTries, type CardProps } from './tries';

// The cards of Course 16.

const Explain = ({ text }: { text?: string }) => (text ? <p><Rich text={text} /></p> : null);
const same = (a: string, b: readonly string[]) => a.replace(/\s+/g, ' ').trim() === b.join('\n').replace(/\s+/g, ' ').trim();

export function SprigView({ card, outcome, onAnswer }: CardProps<SprigCard>) {
  const [text, setText] = useState(card.start.join('\n'));
  const [j, setJ] = useState<JudgedSprig | null>(null);
  const t = useTries(onAnswer);
  const check = () => { const found = judgeSprig(card, text); setJ(found); t.check(found.verdict); };
  return (
    <>
      <Front text={card.prompt} />
      {card.given && <><p className="muted small">Above your lines stands:</p><SprigCode tongue={card.tongue} text={card.given.join('\n')} /></>}
      {!outcome && <CodeEditor lang={card.tongue ?? 'sprig'} label="Your lines" testId="sprig-input" value={text} onChange={(v) => { setText(v); setJ(null); t.clear(); }} />}
      {!outcome && <Actions t={t} onCheck={check} label="Run the tests" disabled={!text.trim()} hint={card.hint} />}
      {!outcome && j && j.errors.length > 0 && <SprigErrors errors={j.errors} text={text} />}
      {!outcome && j?.test && (
        <div className="failed-test">
          {j.test.with && <><p className="label">With these lines below yours</p><SprigCode tongue={card.tongue} text={j.test.with.join('\n')} /></>}
          {j.test.key !== undefined && <p className="small">While the key {j.test.key} is held down.</p>}
          <p className="label">Yours</p><Did ran={{ ...j.got!, error: j.got!.error ? { message: j.got!.error } : null }} />
          <p className="label">It should give</p><Did ran={{ ...j.want!, error: j.want!.error ? { message: j.want!.error } : null }} />
        </div>
      )}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          <SprigCode tongue={card.tongue} text={t.gaveUp ? card.solution.join('\n') : text.trimEnd()} />
          {!t.gaveUp && !same(text, card.solution) && <details><summary className="small">Another way</summary><SprigCode tongue={card.tongue} text={card.solution.join('\n')} /></details>}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

const Slots = ({ names, slots }: { names?: readonly string[]; slots?: readonly number[] }) => (names || slots?.length ? <p className="muted small">{(names ?? slots!).map((_, i) => `${names?.[i] ? `Slot ${i} is ${names[i]}` : `Slot ${i}`}${slots ? `${names?.[i] ? ', at first' : ' holds'} ${slots[i] ?? 0}` : ''}`).join('. ')}.</p> : null);

export function StemView({ card, outcome, onAnswer }: CardProps<StemCard>) {
  const [text, setText] = useState(card.start.join('\n'));
  const [j, setJ] = useState<JudgedStem | null>(null);
  const t = useTries(onAnswer);
  const check = () => { const found = judgeStem(card, text); setJ(found); t.check(found.verdict); };
  const slots = j?.test?.slots;
  return (
    <>
      <Front text={card.prompt} />
      <Slots names={card.names} />
      {!outcome && <CodeEditor lang="stem" label="Your instructions" testId="stem-input" value={text} onChange={(v) => { setText(v); setJ(null); t.clear(); }} />}
      {!outcome && <Actions t={t} onCheck={check} disabled={!text.trim()} hint={card.hint} />}
      {!outcome && j && j.errors.length > 0 && <SprigErrors errors={j.errors} text={text} />}
      {!outcome && j?.test && <><p className="label">Watch it{slots?.length ? `, with ${slots.map((v, i) => `${card.names?.[i] ?? `slot ${i}`} = ${v}`).join(', ')}` : ''}</p><StemBoard key={text} text={text} slots={slots} names={card.names} /></>}
      {outcome && <Verdict right={!t.gaveUp}><StemBoard text={t.gaveUp ? card.solution.join('\n') : text} slots={card.tests[0]?.slots} names={card.names} />{!t.gaveUp && !same(text, card.solution) && <details><summary className="small">Another way</summary><pre className="commands source">{card.solution.join('\n')}</pre></details>}<Explain text={card.explain} /></Verdict>}
    </>
  );
}

export function StackView({ card, outcome, onAnswer }: CardProps<StackCard>) {
  const [answer, setAnswer] = useState<string[]>(card.ask.map(() => ''));
  const t = useTries(onAnswer);
  const want = useMemo(() => askedStacks(card), [card]);
  return (
    <>
      <Front text={card.prompt ?? 'What’s on the stack after the marked lines? The top stands last.'} />
      <Slots names={card.names} slots={card.slots} />
      <form onSubmit={(e) => { e.preventDefault(); if (!outcome) t.check(judgeStack(card, answer)); }}>
        <ol className="twig-program fill">
          {card.code.map((l, i) => {
            const k = card.ask.indexOf(i + 1);
            const ok = outcome && !t.gaveUp;
            return <li key={i} className={k >= 0 ? 'asked' : ''}><span className="pc">{i + 1}</span><code>{l}</code>{k >= 0 && (outcome ? <span className={`needs ${ok ? 'ok' : ''}`}>{want[k]!.join(' ') || 'empty'}</span> : <input className="source" data-testid={`stack-${i + 1}`} aria-label={`The stack after line ${i + 1}`} inputMode="text" value={answer[k]} onChange={(e) => { setAnswer(answer.map((x, n) => (n === k ? e.target.value : x))); t.clear(); }} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />)}</li>;
          })}
        </ol>
        {!outcome && <p className="muted small">Leave a box empty if the stack is empty.</p>}
        <button className="hidden-submit" tabIndex={-1} aria-hidden="true" />
      </form>
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeStack(card, answer))} />}
      {outcome && <Verdict right={!t.gaveUp}><details><summary className="small">Go through it</summary><StemBoard text={card.code.join('\n')} slots={card.slots} names={card.names} /></details><Explain text={card.explain} /></Verdict>}
    </>
  );
}

export function BracketsView({ card, outcome, onAnswer }: CardProps<BracketsCard>) {
  const [text, setText] = useState(card.expr);
  const t = useTries(onAnswer);
  return (
    <>
      <Front text={card.prompt ?? 'Put in all the brackets, so that they show what belongs together.'} />
      {!outcome && <CodeEditor lang="sprig" keys={['(', ')']} onEnter={() => t.check(judgeBrackets(card, text))} label="With brackets" testId="brackets-input" value={text} onChange={(v) => { setText(v); t.clear(); }} />}
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeBrackets(card, text))} />}
      {outcome && <Verdict right={!t.gaveUp}><pre className="commands source">{bracketsOf(card.expr)}</pre><TreeView tree={treeOfExpr(parseExpr(card.expr))} /><Explain text={card.explain} /></Verdict>}
    </>
  );
}

export function LiveView({ card, outcome, onAnswer }: CardProps<LiveCard>) {
  const names = useMemo(() => namesOf(card.code), [card]);
  const [picked, setPicked] = useState<string[][]>(card.after.map(() => []));
  const t = useTries(onAnswer);
  const flip = (k: number, n: string) => { t.clear(); setPicked(picked.map((p, i) => (i !== k ? p : p.includes(n) ? p.filter((x) => x !== n) : [...p, n]))); };
  return (
    <>
      <Front text={card.prompt ?? (card.after.length > 1 ? 'Whose values are still needed right after each marked line?' : 'Whose values are still needed right after the marked line?')} />
      {outcome ? <ThreeView code={card.code} show="needed" /> : (
        <ol className="twig-program three">{card.code.map((l, i) => <li key={i} className={card.after.includes(i + 1) ? 'asked' : ''}><span className="pc">{i + 1}</span><code>{l}</code></li>)}</ol>
      )}
      {!outcome && card.after.map((l, k) => (
        <div key={l} className="row-taps"><span className="muted small">After line {l}</span>
          <div className="taps" role="group" aria-label={`Still needed after line ${l}`}>{names.map((n) => <button key={n} type="button" data-live={`${l}.${n}`} aria-pressed={picked[k]!.includes(n)} className={picked[k]!.includes(n) ? 'on' : ''} onClick={() => flip(k, n)}>{n}</button>)}</div>
        </div>
      ))}
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeLive(card, picked))} hint={card.hint} />}
      {outcome && <Verdict right={!t.gaveUp}>{card.after.map((l) => <p key={l} className="small">After line {l}: <code className="source">{neededAfter(card.code, l).join(', ') || 'none'}</code></p>)}<Explain text={card.explain} /></Verdict>}
    </>
  );
}

export function ShareView({ card, outcome, onAnswer }: CardProps<ShareCard>) {
  const names = useMemo(() => namesOf(card.code), [card]);
  const [got, setGot] = useState<Record<string, number | undefined>>({});
  const t = useTries(onAnswer);
  const places = [...Array.from({ length: card.registers }, (_, i) => i), ...(card.memory ? [-1] : [])];
  const word = (p: number) => (p < 0 ? 'memory' : `r${p + 1}`);
  const own = outcome && !t.gaveUp ? got : shareOf(card);
  return (
    <>
      <Front text={card.prompt ?? `Share out ${card.registers} registers so that nothing gets overwritten while it’s still needed.${card.memory ? ` ${card.memory === 1 ? 'One name has' : `${card.memory} names have`} to go to memory.` : ''}`} />
      <ThreeView code={card.code} show={outcome ? 'needed' : undefined} />
      {!outcome && names.map((n) => (
        <div key={n} className="row-taps"><code className="source name">{n}</code>
          <div className="taps" role="group" aria-label={`Where ${n} goes`}>{places.map((p) => <button key={p} type="button" data-share={`${n}.${word(p)}`} aria-pressed={got[n] === p} className={got[n] === p ? 'on' : ''} onClick={() => { t.clear(); setGot({ ...got, [n]: got[n] === p ? undefined : p }); }}>{word(p)}</button>)}</div>
        </div>
      ))}
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeShare(card, got))} hint={card.hint} />}
      {outcome && <Verdict right={!t.gaveUp}>{t.gaveUp && <p>One way:</p>}<div className="twig-regs">{names.map((n) => <div key={n}><span>{word(own[n]!)}</span><b>{n}</b></div>)}</div><Explain text={card.explain} /></Verdict>}
    </>
  );
}

export function HeapCardView({ card, outcome, onAnswer }: CardProps<HeapCard>) {
  const [picked, setPicked] = useState<string[]>([]);
  const t = useTries(onAnswer);
  const right = useMemo(() => heapAnswer(card), [card]);
  const pick = (id: string) => { t.clear(); setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]); };
  return (
    <>
      <Front text={card.prompt} />
      <HeapView heap={card.heap} picked={picked} onPick={pick} right={outcome ? right : undefined} order={card.ask === 'moved'} count={card.ask === 'freed' && outcome !== null} />
      {!outcome && <Actions t={t} disabled={!picked.length} onCheck={() => t.check(judgeHeap(card, picked))} />}
      {outcome && <Verdict right={!t.gaveUp}><p>{card.ask === 'moved' ? 'In this order' : 'These go'}: <code className="source">{right.join(', ')}</code></p><Explain text={card.explain} /></Verdict>}
    </>
  );
}
