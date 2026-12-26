import { useEffect, useMemo, useRef, useState } from 'react';
import type { ListenCard, PlacesCard, SayCard, WordCard, ThinkCard, WriteCard } from '../../engine/types';
import { clipName } from '../../lang/audio';
import { distance, gradeWriting, type WritingGrade } from '../../lang/lojban/grade';
import { LojbanViewer } from '../../lang/lojban/view';
import { loadLojprob, type Lojprob } from '../../lang/lojprob/load';
import type { Language } from '../../lang/pack';
import { loadLanguage } from '../../lang/packs';
import { PlayButtons, SpeakPanel } from '../audio/Speak';
import { ItemView } from '../lojban/ItemView';
import { ReadingView } from '../lojprob/Reading';
import { RIGHT, SELF, Verdict, WRONG, type Outcome } from './CardView';
import { Rich } from './Rich';

// Cards for spoken languages: vocabulary, places, listening, speaking and writing.

interface Props<C> {
  card: C;
  outcome: Outcome | null;
  onAnswer: (o: Outcome) => void;
}

const Jbo = ({ text }: { text: string }) => <span className="jbo" lang="jbo">{text}</span>;

/** A one-line box for typing Lojban, with the phone's corrections switched off. */
function JboInput({ value, onChange, onEnter, disabled, label }: { value: string; onChange: (v: string) => void; onEnter: () => void; disabled: boolean; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <input
      ref={ref} className="jbo-input" data-testid="jbo-input" lang="jbo" aria-label={label} value={value} disabled={disabled}
      autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="done"
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); onEnter(); } }}
    />
  );
}

function Example({ card }: { card: WordCard }) {
  return card.example ? <div className="phrase"><PlayButtons text={card.example.jbo} slow={false} /><p><Jbo text={card.example.jbo} /><br /><span className="muted"><Rich text={card.example.en} /></span></p></div> : null;
}

export function WordView({ card, outcome, onAnswer }: Props<WordCard>) {
  if (card.ask === 'word') return <SpellWord card={card} outcome={outcome} onAnswer={onAnswer} />;
  return (
    <>
      <p className="front" data-testid="card-front"><Jbo text={card.word} /> <PlayButtons text={card.word} auto /></p>
      {outcome && (
        <>
          <hr />
          <p className="back" data-testid="card-back"><Rich text={card.meaning} /></p>
          <Example card={card} />
        </>
      )}
    </>
  );
}

function SpellWord({ card, outcome, onAnswer }: Props<WordCard>) {
  const [value, setValue] = useState('');
  const [close, setClose] = useState(false);
  const [right, setRight] = useState(false);
  const check = () => {
    const mine = clipName(value);
    if (!mine || outcome) return;
    if (mine === clipName(card.word)) {
      setRight(true);
      onAnswer(close ? { allowed: [1, 2] } : RIGHT);
    } else if (!close && card.word.length > 3 && distance(mine, clipName(card.word)) === 1) setClose(true);
    else onAnswer(WRONG);
  };
  return (
    <>
      <p className="muted small">Which word means…</p>
      <p className="front" data-testid="card-front"><Rich text={card.meaning} /></p>
      <JboInput label="The Lojban word" value={value} onChange={setValue} onEnter={check} disabled={outcome !== null} />
      {close && !outcome && <p className="notice small" role="status">One letter off. Try once more.</p>}
      {!outcome && <CheckRow onCheck={check} ready={value.trim() !== ''} onGiveUp={() => onAnswer(WRONG)} />}
      {outcome && (
        <Verdict right={right}>
          <p><Jbo text={card.word} /> <PlayButtons text={card.word} auto /></p>
          <Example card={card} />
        </Verdict>
      )}
    </>
  );
}

function CheckRow({ onCheck, ready, onGiveUp }: { onCheck: () => void; ready: boolean; onGiveUp: () => void }) {
  return (
    <div className="actions">
      <button type="button" className="primary" disabled={!ready} onClick={onCheck}>Check</button>
      <button type="button" className="link" onClick={onGiveUp}>Show the answer</button>
    </div>
  );
}

function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function PlacesView({ card, outcome, onAnswer }: Props<PlacesCard>) {
  const options = useMemo(() => shuffled(card.places), [card.places]);
  const [picked, setPicked] = useState<string[]>([]);
  const right = card.places.every((p, i) => picked[i] === p);
  const pick = (p: string) => {
    const next = [...picked, p];
    // The last one has only one place left to go.
    if (next.length === card.places.length - 1) next.push(options.find((o) => !next.includes(o))!);
    setPicked(next);
    if (next.length === card.places.length) onAnswer(card.places.every((x, i) => next[i] === x) ? RIGHT : WRONG);
  };
  return (
    <>
      <p className="muted small">Tap the places in order, starting with place 1.</p>
      <p className="front" data-testid="card-front"><Jbo text={card.word} /> <PlayButtons text={card.word} auto /></p>
      <ol className="place-slots" aria-label="Places">
        {card.places.map((p, i) => {
          const mine = picked[i];
          return (
            <li key={p} className={outcome ? (mine === p ? 'right' : 'wrong') : mine ? 'filled' : ''}>
              <span className="n">x{i + 1}</span> {outcome ? p : mine ?? ''}
              {outcome && mine !== p && <span className="muted small"> (you put: {mine})</span>}
            </li>
          );
        })}
      </ol>
      {!outcome && (
        <div className="options" role="group" aria-label="Choices">
          {options.map((o) => <button key={o} type="button" className="option" disabled={picked.includes(o)} onClick={() => pick(o)}>{o}</button>)}
          {picked.length > 0 && <button type="button" className="link" onClick={() => setPicked(picked.slice(0, -1))}>Undo</button>}
        </div>
      )}
      {outcome && <Verdict right={right} />}
    </>
  );
}

export function ListenView({ card, outcome, onAnswer }: Props<ListenCard>) {
  const options = useMemo(() => (card.hear ? shuffled(card.hear) : null), [card.hear]);
  const [value, setValue] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const squash = (s: string) => clipName(s).replace(/ /g, '');
  const right = squash(options ? picked ?? '' : value) === squash(card.text);
  const answer = (s: string) => {
    if (outcome || !squash(s)) return;
    onAnswer(squash(s) === squash(card.text) ? RIGHT : WRONG);
  };
  return (
    <>
      <p className="front small-front" data-testid="card-front">{options ? 'Which one do you hear?' : 'Write what you hear.'} <PlayButtons text={card.text} auto /></p>
      {options ? (
        <div className="options" role="group" aria-label="Choices">
          {options.map((o) => {
            const state = picked === null ? '' : o === card.text ? ' right' : o === picked ? ' wrong' : ' dim';
            return <button key={o} type="button" className={`option jbo${state}`} disabled={picked !== null} onClick={() => { setPicked(o); answer(o); }}>{o}</button>;
          })}
        </div>
      ) : (
        <>
          <JboInput label="What you hear" value={value} onChange={setValue} onEnter={() => answer(value)} disabled={outcome !== null} />
          {!outcome && <CheckRow onCheck={() => answer(value)} ready={value.trim() !== ''} onGiveUp={() => onAnswer(WRONG)} />}
        </>
      )}
      {outcome && (
        <Verdict right={right}>
          <p><Jbo text={card.text} />{card.en && <><br /><span className="muted"><Rich text={card.en} /></span></>}</p>
          {!right && picked && <p className="small">You picked <Jbo text={picked} /> <PlayButtons text={picked} slow={false} /></p>}
        </Verdict>
      )}
    </>
  );
}

export function SayView({ card, outcome, onAnswer }: Props<SayCard>) {
  return (
    <>
      <p className="muted small">Say it aloud. Shadow it a few times, then record yourself and compare.</p>
      <p className="front" data-testid="card-front"><Jbo text={card.text} /></p>
      <p className="muted"><Rich text={card.en} /></p>
      {card.tip && <p className="small"><Rich text={card.tip} /></p>}
      <SpeakPanel text={card.text} />
      {!outcome && <div className="actions"><button type="button" className="primary" onClick={() => onAnswer(SELF)}>I said it</button></div>}
      {outcome && <p className="muted small">How close was it? Again means it didn’t come out right; Good means close to the voice.</p>}
    </>
  );
}

/** Write in Lojban, from English (`write`) or from a picture or a Lojban question (`think`). */
export function WriteView({ card, outcome, onAnswer }: Props<WriteCard | ThinkCard>) {
  const [lang, setLang] = useState<Language | null>(null);
  const [failed, setFailed] = useState(false);
  const [value, setValue] = useState('');
  const [grade, setGrade] = useState<WritingGrade | null>(null);
  const [slips, setSlips] = useState(0);
  const [hint, setHint] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const lojprob = card.kind === 'write' && card.lang === 'lojprob';
  const [lp, setLp] = useState<Lojprob | null>(null);
  useEffect(() => {
    if (lojprob) loadLojprob().then((l) => { setLp(l); setLang(l.lang); }, () => setFailed(true));
    else loadLanguage('lojban').then(setLang, () => setFailed(true));
  }, [lojprob]);
  const viewer = useMemo(() => (lang ? new LojbanViewer(lang) : null), [lang]);

  const check = () => {
    if (outcome || !value.trim()) return;
    if (!lang || !viewer) return setWaiting(true); // checked as soon as the parser is here
    const answers = [card.answer, ...(card.also ?? [])];
    // In Lojprob, two sentences that make the same claims are the same answer, however they're built.
    const g: WritingGrade = lp && answers.some((a) => lp.same(value, a)) ? { verdict: 'right' } : gradeWriting(value, answers, lang, viewer);
    setGrade(g);
    if (g.verdict === 'right') onAnswer(slips ? { allowed: [1, 2, 3] } : RIGHT);
    else if (g.verdict === 'different') onAnswer({ allowed: [1, 2, 3] });
    else setSlips(slips + 1); // not a sentence yet: fix it and check again
  };
  useEffect(() => {
    if (!waiting || !viewer) return;
    setWaiting(false);
    check();
  });
  return (
    <>
      {card.kind === 'write' ? (
        <>
          <p className="muted small">Write it in {lojprob ? 'Lojprob' : 'Lojban'}.</p>
          <p className="front" data-testid="card-front"><Rich text={card.en} /></p>
        </>
      ) : (
        <div data-testid="card-front">
          <p className="muted small">{card.ask ? 'Answer in Lojban. No English this time.' : 'Say what you see, in Lojban. The simplest true sentence will do.'}</p>
          {card.show && <p className="scene" role="img" aria-label="Picture">{card.show}</p>}
          {card.ask && <p className="front"><Jbo text={card.ask} /> <PlayButtons text={card.ask} /></p>}
        </div>
      )}
      <JboInput label="Your Lojban sentence" value={value} onChange={(v) => { setValue(v); if (!outcome) setGrade(null); }} onEnter={check} disabled={outcome !== null} />
      {failed && <p className="error">The Lojban parser couldn’t be loaded. It needs a connection the first time.</p>}
      {waiting && !failed && <p className="muted small">Loading the Lojban parser…</p>}
      {hint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
      {!outcome && grade?.verdict === 'ungrammatical' && (
        <div className="notice small" role="status" data-testid="write-problem">
          <p className="stuck-line jbo">{grade.diagnosis.before}<mark>{grade.diagnosis.stuck}</mark>{grade.diagnosis.after}</p>
          <p><Rich text={grade.diagnosis.message} /></p>
          {grade.diagnosis.spelling.map((s) => <p key={s}><Rich text={s} /></p>)}
        </div>
      )}
      {!outcome && grade?.verdict === 'no claim' && (
        <div className="notice small" role="status" data-testid="write-problem">
          <p>That names something but doesn’t say anything about it: there’s no main predicate.</p>
          {grade.fix && <p>Two predicate words in a row join into one. Put <Jbo text="cu" /> before the one that makes the claim.</p>}
        </div>
      )}
      {!outcome && (
        <>
          <CheckRow onCheck={check} ready={value.trim() !== '' && !waiting && !failed} onGiveUp={() => { setGrade(null); onAnswer(WRONG); }} />
          {card.hint && !hint && <button type="button" className="link small" onClick={() => setHint(true)}>Hint</button>}
        </>
      )}
      {outcome && (
        <div className={`feedback ${grade?.verdict === 'right' ? 'right' : grade?.verdict === 'different' ? 'close' : 'wrong'}`} role="status" data-testid="feedback">
          <p className="verdict-line">{grade?.verdict === 'right' ? 'Right.' : grade?.verdict === 'different' ? 'Grammatical, but not an answer I know.' : 'One way to say it:'}</p>
          <p><Jbo text={card.answer} /> <PlayButtons text={card.answer} auto /></p>
          {card.kind === 'think' && <p className="muted"><Rich text={card.en} /></p>}
          {grade?.verdict === 'different' && (
            <>
              <p className="small">The parser checks grammar, not meaning, so compare for yourself. If yours says the same thing another way, rate it Good.</p>
              {lp && <ReadingView reading={lp.read(value)} />}
              <details><summary>What yours says</summary>{grade.view.items.map((it, i) => <ItemView key={i} item={it} />)}</details>
            </>
          )}
        </div>
      )}
    </>
  );
}
