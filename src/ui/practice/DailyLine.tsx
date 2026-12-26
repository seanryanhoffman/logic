import { useEffect, useRef, useState } from 'react';
import { loadPrompts } from '../../content';
import { promptFor, sameDay, unitReached, type JournalPrompt } from '../../engine/practice';
import { loadLanguage } from '../../lang/packs';
import { PlayButtons } from '../audio/Speak';
import { LojbanField } from '../lojban/LojbanField';
import type { PracticeProps } from './Practice';

/** One line a day about your own life, in Lojban. */
export function DailyLine({ course, data, onDone }: PracticeProps) {
  const [prompts, setPrompts] = useState<JournalPrompt[] | null>(null);
  const [skip, setSkip] = useState(0);
  const [english, setEnglish] = useState(false);
  const [text, setText] = useState('');
  const [saved, setSaved] = useState('');
  const started = useRef(Date.now());
  useEffect(() => { void loadPrompts(course.id).then(setPrompts); }, [course.id]);

  const past = data.practice.filter((p) => p.kind === 'journal' && p.course === course.id).sort((a, b) => b.at - a.at);
  const today = past.filter((p) => sameDay(p.at, new Date())).length;
  const prompt = prompts ? promptFor(prompts, unitReached(course, data.states), new Date(), skip) : undefined;

  async function save() {
    const line = text.trim();
    if (!line) return;
    const ok = await loadLanguage('lojban').then((l) => l.parse(line).ok, () => undefined);
    await onDone({ kind: 'journal', course: course.id, ref: prompt?.jbo ?? '', text: line, ...(ok === undefined ? {} : { right: ok ? 1 : 0, asked: 1 }), durationMs: Date.now() - started.current });
    setText('');
    started.current = Date.now();
    setSaved(ok === false ? 'Saved, although the parser didn’t accept it. You can look at it again later.' : 'Saved.');
  }

  return (
    <>
      <h1>A line a day</h1>
      <p className="lede">Answer the question, or write whatever you like. One sentence is enough.</p>
      <section className="panel" aria-label="Today's line">
        {prompt && (
          <>
            <p className="front small-front" data-testid="prompt"><span className="jbo" lang="jbo">{prompt.jbo}</span> <PlayButtons text={prompt.jbo} /></p>
            {english ? <p className="muted">{prompt.en}</p> : <button type="button" className="link small" onClick={() => setEnglish(true)}>Show the English</button>}{' '}
            <button type="button" className="link small" onClick={() => { setSkip(skip + 1); setEnglish(false); }}>Another question</button>
          </>
        )}
        <LojbanField value={text} onChange={(v) => { setText(v); setSaved(''); }} label="Your line" placeholder="" />
        <div className="actions"><button type="button" className="primary" disabled={!text.trim()} onClick={() => void save()}>Save the line</button></div>
        {saved && <p className="notice small" role="status">{saved}</p>}
        {today > 0 && !saved && <p className="muted small">You’ve written {today === 1 ? 'a line' : `${today} lines`} today.</p>}
      </section>
      {past.length > 0 && (
        <section className="panel" aria-label="Earlier lines">
          <h2>What you’ve written</h2>
          <ul className="journal" data-testid="journal">
            {past.slice(0, 60).map((p) => (
              <li key={p.id}>
                <span className="muted small">{new Date(p.at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}{p.ref && <>, <span className="jbo">{p.ref}</span></>}</span>
                <span className="jbo" lang="jbo">{p.text}</span>
                {p.right === 0 && <span className="muted small">not grammatical yet</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
