import { useMemo, useState } from 'react';
import type { BelongsCard, DeriveCard, ExampleCard, LanguageCard, PumpCard, WalkCard } from '../../engine/types';
import { EMPTY, Slip, readMachine, walk } from '../../automata/machine';
import { derive, isKind, readGrammar, rulesOf, showWord, splitWord, trees, type Rule } from '../../automata/grammar';
import { COUNTS, alphabet, cut, judge, ready, splits, unmet, worst, type Finding, type Lang, type Split } from '../../automata/langs';
import { LangCode, LangEditor } from '../automata/LangEditor';
import { SlipNote, TryWord, readLang } from '../automata/LiveLang';
import { MachineView } from '../automata/MachineView';
import { TreeView } from '../automata/Trees';
import { RIGHT, Verdict, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

interface Props<C> { card: C; outcome: Outcome | null; onAnswer: (o: Outcome) => void }
/** Solved only after a failed try: it counts, but it wasn't easy. */
const AFTER_A_MISS: Outcome = { allowed: [1, 2] };
const Front = ({ text }: { text: string }) => <div className="front task-prompt" data-testid="card-front"><Rich text={text} /></div>;
const flat = (s: string) => s.replace(/#.*$/gm, '').replace(/[ \t]+/g, ' ').trim();
const plain = (s: string) => (s === EMPTY ? '' : s);

/** A language as it's written, with its drawing if it has one. */
function Shown({ lang }: { lang: Lang }) {
  const text = lang.text.join('\n');
  const read = useMemo(() => readLang(lang.form, text), [lang.form, text]);
  return <div className="shown-lang">{'machine' in read && read.form !== 'expression' ? <MachineView machine={read.machine} /> : <LangCode text={text} />}</div>;
}

function Problem({ f }: { f: Extract<Finding, { ok: false }> }) {
  return (
    <p className="hint" role="status" data-testid="test-problem">
      {'says' in f ? <Rich text={f.says} /> : <>Not yet. <code className="math">{f.word}</code> {f.takes ? 'is taken by yours, but it shouldn’t be.' : f.endless ? 'should be taken, but yours goes on without end.' : 'should be taken, but yours doesn’t take it.'}</>}
    </p>
  );
}

export function LanguageView({ card, outcome, onAnswer }: Props<LanguageCard>) {
  const [text, setText] = useState((card.starter ?? []).join('\n'));
  const [found, setFound] = useState<Finding | { slip: Slip } | null>(null);
  const [missed, setMissed] = useState(false);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [trying, setTrying] = useState(false);
  const [word, setWord] = useState('');
  const answer = card.solution.join('\n');
  const now = gaveUp ? answer : text;
  const read = useMemo(() => readLang(card.form, now), [card.form, now]);
  const drawn = 'machine' in read && read.form !== 'expression';
  const check = () => {
    try {
      const f = judge(card, text);
      setFound(f);
      if (f.ok) onAnswer(missed ? AFTER_A_MISS : RIGHT); else setMissed(true);
    } catch (e) {
      // A slip in the writing isn't a failed try.
      setFound({ slip: e instanceof Slip ? e : new Slip(String(e)) });
    }
  };
  return (
    <>
      <Front text={card.prompt} />
      {card.show?.map((l, i) => <Shown key={i} lang={l} />)}
      {!outcome && (
        <>
          <p className="muted small">Letters: {alphabet(card.letters).map((l, i) => <span key={l}>{i > 0 && ', '}<code className="math">{l}</code></span>)}</p>
          <LangEditor form={card.form} letters={card.letters} value={text} onEnter={check} onChange={(v) => { setText(v); setFound(null); }} />
          {drawn && !trying && <MachineView machine={read.machine} />}
          {trying && !('slip' in read) && <TryWord read={read} word={word} onWord={setWord} />}
          <div className="actions">
            <button type="button" className="primary" disabled={!text.trim()} onClick={check}>Check</button>
            <button type="button" className="link" disabled={!text.trim()} onClick={() => { if (!trying && 'slip' in read) setFound({ slip: read.slip }); else setTrying(!trying); }}>{trying ? 'Stop trying words' : 'Try a word'}</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {found && ('slip' in found ? <SlipNote slip={found.slip} text={text} /> : !found.ok && <Problem f={found} />)}
          {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'Here is one way:' : 'Right.'}</p>
          <LangCode text={now.trimEnd()} />
          {drawn && <MachineView machine={read.machine} />}
          {!gaveUp && flat(text) !== flat(answer) && <details><summary className="small">Another way</summary><Shown lang={{ form: card.form, text: card.solution }} />{drawn && <LangCode text={answer} />}</details>}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </div>
      )}
    </>
  );
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
const say = (s: readonly string[]) => (s.length ? s.join(', ') : 'nowhere');

export function WalkView({ card, outcome, onAnswer }: Props<WalkCard>) {
  const m = useMemo(() => readMachine(card.machine.join('\n'), card.form), [card]);
  const word = [...card.word];
  const path = useMemo(() => walk(m, word), [m, card.word]);
  const [mine, setMine] = useState<string[][]>([path[0]!]);
  const [now, setNow] = useState<string[]>([]);
  const [said, setSaid] = useState<boolean | null>(null);
  const many = card.form === 'nfa';
  const taken = path.at(-1)!.some((s) => m.accept.has(s));
  const at = mine.length - 1;
  const done = at === word.length;
  const right = done && mine.every((s, i) => same(s, path[i]!)) && said === taken;
  const tap = (s: string) => (many ? setNow((n) => (n.includes(s) ? n.filter((x) => x !== s) : [...n, s])) : setMine([...mine, [s]]));
  const answer = (yes: boolean) => { setSaid(yes); onAnswer(mine.every((s, i) => same(s, path[i]!)) && yes === taken ? RIGHT : WRONG); };
  return (
    <>
      <Front text={card.prompt ?? (many ? 'After each letter, tap every state it can be in.' : 'After each letter, tap the state it’s in.')} />
      <MachineView machine={m} on={outcome ? path.at(-1)! : many && now.length ? [] : mine[at]!} mark={(s) => (!outcome && many && now.includes(s) ? 'picked' : '')} onState={outcome || done ? undefined : tap} />
      <p className="tape" aria-label={`Letter ${at + 1} of ${word.length}`}>{word.map((l, i) => <span key={i} className={i < at ? 'read' : i === at && !outcome ? 'now' : ''}>{l}</span>)}</p>
      <ol className="way" data-testid="way">{mine.map((s, i) => <li key={i} className={outcome ? (same(s, path[i]!) ? 'good' : 'missed') : ''}><span className="muted small">{i ? word[i - 1] : 'start'}</span><b>{say(s)}</b>{outcome && !same(s, path[i]!) && <span className="small">should be {say(path[i]!)}</span>}</li>)}</ol>
      {!outcome && !done && (
        <div className="actions">
          {many && <button type="button" className="primary" onClick={() => { setMine([...mine, m.states.filter((s) => now.includes(s))]); setNow([]); }}>{now.length ? `After \`${word[at]}\`: ${now.length}`.replaceAll('`', '') : `Nowhere after ${word[at]}`}</button>}
          <button type="button" className="link" disabled={!at && !now.length} onClick={() => { if (now.length) setNow([]); else setMine(mine.slice(0, -1)); }}>Undo</button>
          {!many && <span className="muted small">Where does <code className="math">{word[at]}</code> lead?</span>}
        </div>
      )}
      {!outcome && done && (
        <div className="actions">
          <button type="button" className="primary" onClick={() => answer(true)}>Taken</button>
          <button type="button" className="primary" onClick={() => answer(false)}>Not taken</button>
          <button type="button" className="link" onClick={() => setMine(mine.slice(0, -1))}>Undo</button>
        </div>
      )}
      {outcome && (
        <Verdict right={right}>
          <p>The word is {taken ? 'taken' : 'not taken'}: {taken ? 'at the end it can be in a state that accepts.' : 'at the end it isn’t in any state that accepts.'}</p>
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </>
  );
}

export function BelongsView({ card, outcome, onAnswer }: Props<BelongsCard>) {
  const r = useMemo(() => ready(card.lang), [card]);
  const inside = (w: string) => r.has(splitWord({ words: r.spaced }, plain(w)));
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const right = card.words.every((w) => inside(w) === picked.has(w));
  return (
    <>
      <Front text={card.prompt ?? 'Tap every word that belongs.'} />
      {!card.hidden && <Shown lang={card.lang} />}
      <div className="word-picks" role="group" aria-label="Words">
        {card.words.map((w) => (
          <button key={w} type="button" aria-pressed={picked.has(w)} disabled={!!outcome} className={outcome ? (inside(w) !== picked.has(w) ? 'missed' : inside(w) ? 'good' : '') : picked.has(w) ? 'on' : ''}
            onClick={() => setPicked((s) => { const n = new Set(s); if (!n.delete(w)) n.add(w); return n; })}>{w}</button>
        ))}
      </div>
      {!outcome && <div className="actions"><button type="button" className="primary" onClick={() => onAnswer(right ? RIGHT : WRONG)}>{picked.size ? `Check ${picked.size} ${picked.size === 1 ? 'word' : 'words'}` : 'None of them'}</button></div>}
      {outcome && (
        <Verdict right={right}>
          {!right && <p>These belong: {card.words.filter(inside).map((w, i) => <span key={w}>{i > 0 && ', '}<code className="math">{w}</code></span>)}. The ones marked in orange you had wrong.</p>}
          {card.hidden && <Shown lang={card.lang} />}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </>
  );
}

export function DeriveView({ card, outcome, onAnswer }: Props<DeriveCard>) {
  const g = useMemo(() => readGrammar(card.grammar.join('\n'), card.sentences), [card]);
  const goal = splitWord(g, plain(card.word));
  const all = useMemo(() => trees(g, goal, 2).trees, [g, card.word]);
  const [used, setUsed] = useState<Rule[]>([]);
  const [first, setFirst] = useState<Rule[] | null>(null);
  const [note, setNote] = useState('');
  const [missed, setMissed] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const now = used.reduce<string[]>((s, r) => derive(g, s, r)!, [g.start]);
  const next = now.findIndex((s) => isKind(g, s));
  const take = (r: Rule) => {
    const all = [...used, r];
    const made = derive(g, now, r)!;
    setNote('');
    if (made.some((s) => isKind(g, s))) { setUsed(all); if (made.filter((s) => !isKind(g, s)).length > goal.length) setNote(`That’s already longer than ${showWord(g, goal)}. Take a step back.`); return; }
    if (showWord(g, made) !== showWord(g, goal)) { setUsed(all); setMissed(true); setNote(`That gives ${showWord(g, made)}, not ${showWord(g, goal)}.`); return; }
    if (card.trees === 2 && !first) { setFirst(all); setUsed([]); setNote('That’s one tree. Now find another.'); return; }
    if (first && first.length === all.length && first.every((x, i) => x === all[i])) { setUsed(all); setMissed(true); setNote('That’s the same tree again.'); return; }
    setUsed(all);
    onAnswer(missed ? AFTER_A_MISS : RIGHT);
  };
  const back = () => { setUsed(used.slice(0, -1)); setNote(''); };
  return (
    <>
      <Front text={card.prompt ?? (card.trees === 2 ? `Derive \`${card.word}\` in two ways with different trees.` : `Derive \`${card.word}\`.`)} />
      <p className="form-now" data-testid="form-now" aria-label="What you have now">{now.length ? now.map((s, i) => <span key={i} className={i === next ? 'next' : isKind(g, s) ? 'kind' : ''}>{s}</span>) : <span>{EMPTY}</span>}</p>
      {!outcome && (
        <>
          <p className="label">Rules</p>
          <div className="rule-picks">
            {g.rules.map((r, i) => <button key={i} type="button" className="source" disabled={now[next] !== r.from} onClick={() => take(r)}>{r.from} → {r.to.length ? r.to.join(' ') : EMPTY}</button>)}
          </div>
          {note && <p className="hint" role="status" data-testid="test-problem">{note}</p>}
          <div className="actions">
            <button type="button" disabled={!used.length} onClick={back}>Undo</button>
            <span className="muted small">{next < 0 ? 'No kind is left to replace.' : 'The marked one is replaced next.'}</span>
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? (card.trees === 2 ? 'Two trees that differ:' : 'Here is its tree:') : 'Right.'}</p>
          {gaveUp && <p className="muted small">{rulesOf(g, all[0]!).reduce<string[][]>((s, r) => [...s, derive(g, s.at(-1)!, r)!], [[g.start]]).map((s) => (s.length ? s.join(g.words ? ' ' : '') : EMPTY)).join(' ⇒ ')}</p>}
          {all.slice(0, card.trees ?? 1).map((t, i) => <TreeView key={i} tree={t} />)}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </div>
      )}
    </>
  );
}

export function ExampleView({ card, outcome, onAnswer }: Props<ExampleCard>) {
  const [word, setWord] = useState('');
  const [note, setNote] = useState('');
  const [missed, setMissed] = useState(false);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const letters = alphabet(card.letters);
  const spaced = card.letters.includes(' ');
  const check = () => {
    const w = cut(plain(word.trim()), card.letters);
    const foreign = w.find((l) => !letters.includes(l));
    if (foreign) { setNote(`\`${foreign}\` isn’t one of the letters here: ${letters.map((l) => `\`${l}\``).join(', ')}.`); return; }
    if (card.most !== undefined && w.length > card.most) { setNote(`That’s ${w.length} letters. It can be done with ${card.most}.`); setMissed(true); return; }
    const u = unmet(card.needs, w, card.letters);
    if (!u) { onAnswer(missed ? AFTER_A_MISS : RIGHT); return; }
    setMissed(true);
    const whole = [...cut(u.before ?? '', card.letters), ...w, ...cut(u.after ?? '', card.letters)];
    const which = card.show && card.show.length > 1 ? card.show.findIndex((s) => JSON.stringify(s) === JSON.stringify(u.lang)) : -1;
    setNote(`Not yet. \`${showWord({ words: spaced }, whole)}\` ${u.in ? 'isn’t taken' : 'is taken'}${which >= 0 ? ` by the ${['first', 'second', 'third'][which]}` : ''}, but it should${u.in ? ' be' : 'n’t be'}.`);
  };
  return (
    <>
      <Front text={card.prompt} />
      {card.show?.map((l, i) => <Shown key={i} lang={l} />)}
      {!outcome && (
        <>
          <label className="logic-input"><span>{spaced ? 'Your sentence' : 'Your word'}</span>
            <input className="source" data-testid="word-input" value={word} placeholder="empty" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => { setWord(e.target.value); setNote(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); check(); } }} />
          </label>
          <div className="sandbox-keys" role="toolbar" aria-label="Letters">{letters.map((l) => <button key={l} type="button" onClick={() => { setWord(spaced && word ? `${word.trimEnd()} ${l}` : word + l); setNote(''); }}>{l}</button>)}</div>
          <div className="actions">
            <button type="button" className="primary" onClick={check}>Check</button>
            {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
            <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
          </div>
          {note && <p className="hint" role="status" data-testid="test-problem"><Rich text={note} /></p>}
          {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
        </>
      )}
      {outcome && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'For example:' : 'Right.'} <code className="math">{gaveUp ? card.solution || EMPTY : word.trim() || EMPTY}</code></p>
          {card.explain && <p><Rich text={card.explain} /></p>}
        </div>
      )}
    </>
  );
}

const Parts = ({ s }: { s: Split }) => <span className="split"><span>{s.x}</span><b>{s.y}</b><span>{s.z}</span></span>;

export function PumpView({ card, outcome, onAnswer }: Props<PumpCard>) {
  const r = useMemo(() => ready(card.lang), [card]);
  const [word, setWord] = useState('');
  const [split, setSplit] = useState<Split | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [missed, setMissed] = useState(false);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const letters = alphabet(card.letters);
  const choose = () => {
    const w = word.trim();
    const foreign = [...w].find((l) => !letters.includes(l));
    if (foreign) { setNote(`\`${foreign}\` isn’t one of the letters here.`); return; }
    if (w.length < card.states) { setNote(`The word needs at least ${card.states} letters: with fewer, no state has to come twice.`); return; }
    if (w.length > 40) { setNote('That’s longer than it has to be. At most 40 letters.'); return; }
    if (!r.has([...w])) { setNote(`\`${w}\` isn’t in the language to begin with.`); setMissed(true); return; }
    const s = worst(splits(r.has, w, card.states));
    if (!s.out.length) { setNote(`I split it as \`${s.x || EMPTY}\` · \`${s.y}\` · \`${s.z || EMPTY}\`. However often the middle stands there, the word stays in the language. Choose another word.`); setMissed(true); return; }
    setNote('');
    setSplit(s);
  };
  const pump = (n: number) => {
    const s = split!;
    if (s.out.includes(n)) { setCount(n); onAnswer(missed ? AFTER_A_MISS : RIGHT); return; }
    setMissed(true);
    setNote(`\`${s.x + s.y.repeat(n) + s.z || EMPTY}\` is still in the language.`);
  };
  const best = useMemo(() => worst(splits(r.has, card.solution, card.states)), [r, card]);
  const shown = gaveUp ? best : split;
  const n = gaveUp ? best.out.find((x) => x !== 1)! : count;
  return (
    <>
      <Front text={card.prompt} />
      {!outcome && !split && (
        <>
          <p className="muted small">I say there’s a machine with {card.states} states for this language. Choose a word of the language with at least {card.states} letters.</p>
          <label className="logic-input"><span>Your word</span>
            <input className="source" data-testid="word-input" value={word} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => { setWord(e.target.value); setNote(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); choose(); } }} />
          </label>
          <div className="sandbox-keys" role="toolbar" aria-label="Letters">{letters.map((l) => <button key={l} type="button" onClick={() => { setWord(word + l); setNote(''); }}>{l}</button>)}</div>
        </>
      )}
      {!outcome && split && <p data-testid="split">Then in its first {card.states} letters my machine goes round in a circle. I say it’s here: <Parts s={split} />. How often should the middle stand there, so that the word falls out of the language?</p>}
      {!outcome && (
        <div className="actions">
          {split ? COUNTS.map((k) => <button key={k} type="button" className="primary" onClick={() => pump(k)}>{k === 0 ? 'Not at all' : k === 1 ? 'Once' : k === 2 ? 'Twice' : `${k} times`}</button>) : <button type="button" className="primary" disabled={!word.trim()} onClick={choose}>Play this word</button>}
          {split && <button type="button" className="link" onClick={() => { setSplit(null); setNote(''); }}>Another word</button>}
          {card.hint && !hint && <button type="button" className="link" onClick={() => setHint(true)}>Hint</button>}
          <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
        </div>
      )}
      {!outcome && note && <p className="hint" role="status" data-testid="test-problem"><Rich text={note} /></p>}
      {!outcome && hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
      {outcome && shown && n !== null && (
        <div className={`feedback ${gaveUp ? 'wrong' : 'right'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{gaveUp ? 'One way to win:' : 'You win.'}</p>
          <p>Word: <Parts s={shown} />. With the middle {n === 0 ? 'left out' : n === 1 ? 'once' : `${n} times`} it’s <code className="math">{shown.x + shown.y.repeat(n) + shown.z || EMPTY}</code>, which isn’t in the language. But my machine would have to take it. So there’s no such machine.</p>
          {card.explain && <p><Rich text={card.explain} /></p>}
        </div>
      )}
    </>
  );
}
