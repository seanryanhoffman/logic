import { useEffect, useMemo, useRef, useState } from 'react';
import { loadReadings } from '../../content';
import { shareKnown, unitReached, wordsMet, type Reading } from '../../engine/practice';
import type { Language, Word } from '../../lang/pack';
import { PlayButtons } from '../audio/Speak';
import { play, stop } from '../audio/player';
import { LoadNote, useLojban, WordCard, wordGloss } from '../lojban/LojbanField';
import { Rich } from '../study/Rich';
import type { PracticeProps } from './Practice';

const MADE: Record<Reading['made'], string> = { quoted: 'Real sentences', adapted: 'From a published course', written: 'Written by AI' };

/** Short texts to read and listen to. Tap a word for its meaning; the English stays hidden until asked for. */
export function Readings({ course, data, onDone }: PracticeProps) {
  const [list, setList] = useState<Reading[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { void loadReadings(course.id).then(setList); }, [course.id]);
  const met = useMemo(() => wordsMet(course, data.states), [course, data.states]);
  const unit = unitReached(course, data.states);
  const reading = list?.find((r) => r.id === open);
  if (reading) return <Reader key={reading.id} reading={reading} course={course} onDone={onDone} onBack={() => { setOpen(null); window.scrollTo(0, 0); }} />;
  return (
    <>
      <h1>Readings</h1>
      <p className="lede">Short texts, each with a voice. Start with the ones where you know most of the words.</p>
      <ul className="lessons" data-testid="readings">
        {(list ?? []).map((r) => {
          const done = data.practice.some((p) => p.kind === 'reading' && p.course === course.id && p.ref === r.id);
          return (
            <li key={r.id}>
              <div>
                <span className="lesson-name">{r.title}</span>
                <span className="muted small">{MADE[r.made]}. You know {Math.round(shareKnown(r.lines, met) * 100)}% of the words.{r.after > unit ? ` Easier after unit ${r.after}.` : ''}{done ? ' Read.' : ''}</span>
              </div>
              <button type="button" onClick={() => { setOpen(r.id); window.scrollTo(0, 0); }} aria-label={`Read: ${r.title}`}>Read</button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Reader({ reading, course, onDone, onBack }: Omit<PracticeProps, 'data'> & { reading: Reading; onBack: () => void }) {
  const { lang, failed, retry } = useLojban();
  const [hidden, setHidden] = useState(false);
  const [english, setEnglish] = useState<ReadonlySet<number>>(new Set());
  const [word, setWord] = useState<{ line: number; at: number } | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [playing, setPlaying] = useState(false);
  const run = useRef(0);
  const started = useRef(Date.now());
  const saved = useRef(false);
  useEffect(() => () => { run.current++; stop(); }, []);

  const all = english.size === reading.lines.length;
  const toggle = (i: number) => {
    const next = new Set(english);
    if (!next.delete(i)) next.add(i);
    setEnglish(next);
  };
  async function playAll() {
    const id = ++run.current;
    setPlaying(true);
    for (const l of reading.lines) {
      if (run.current !== id) return;
      await play(l.jbo);
      await new Promise((r) => setTimeout(r, 600));
    }
    if (run.current === id) setPlaying(false);
  }
  function answer(q: number, i: number) {
    const next = { ...answers, [q]: i };
    setAnswers(next);
    if (saved.current || Object.keys(next).length < reading.questions.length) return;
    saved.current = true;
    void onDone({ kind: 'reading', course: course.id, ref: reading.id, right: reading.questions.filter((x, k) => next[k] === x.answer).length, asked: reading.questions.length, durationMs: Date.now() - started.current });
  }
  return (
    <>
      <p className="back-row"><button className="link" onClick={onBack}>← Readings</button></p>
      <h1>{reading.title}</h1>
      <p className="lede"><Rich text={reading.intro} /></p>
      <div className="actions">
        {playing
          ? <button type="button" onClick={() => { run.current++; stop(); setPlaying(false); }}>Stop</button>
          : <button type="button" onClick={() => void playAll()}>Play it all</button>}
        <button type="button" onClick={() => setHidden(!hidden)}>{hidden ? 'Show the text' : 'Listen first'}</button>
        <button type="button" onClick={() => setEnglish(all ? new Set() : new Set(reading.lines.map((_, i) => i)))}>{all ? 'Hide the English' : 'Show all the English'}</button>
      </div>
      {hidden && <p className="muted small">The text is hidden. Play a line, say what you understood, then show it.</p>}
      <LoadNote failed={failed} retry={retry} lang={lang} />
      <section className="panel reading" aria-label="Text">
        {reading.lines.map((l, i) => (
          <div key={i} className="phrase" data-testid="reading-line">
            <PlayButtons text={l.jbo} slow={hidden} />
            <div>
              {hidden ? <p className="muted">Line {i + 1}</p> : (
                <Line jbo={l.jbo} lang={lang} open={word?.line === i ? word.at : null} onOpen={(at) => setWord(at === null ? null : { line: i, at })} />
              )}
              {english.has(i)
                ? <button type="button" className="link small english" onClick={() => toggle(i)}>{l.en}</button>
                : <button type="button" className="link small" onClick={() => toggle(i)}>English</button>}
            </div>
          </div>
        ))}
      </section>
      <section className="panel" aria-label="Questions">
        <h2>Did you get it?</h2>
        {reading.questions.map((q, k) => (
          <div key={k} className="question">
            <p><Rich text={q.q} /></p>
            <div className="options" role="group" aria-label="Choices">
              {q.choices.map((c, i) => (
                <button key={i} type="button" disabled={answers[k] !== undefined} onClick={() => answer(k, i)} className={`option${answers[k] === undefined ? '' : i === q.answer ? ' right' : i === answers[k] ? ' wrong' : ' dim'}`}><Rich text={c} /></button>
              ))}
            </div>
            {answers[k] !== undefined && q.explain && <p className="muted small"><Rich text={q.explain} /></p>}
          </div>
        ))}
        {Object.keys(answers).length === reading.questions.length && <p role="status" className="muted" data-testid="reading-done">Done. That’s in your progress now.</p>}
      </section>
      <p className="muted small"><Rich text={reading.credit} /></p>
    </>
  );
}

/** A line of Lojban whose words can be tapped for their dictionary entry. */
function Line({ jbo, lang, open, onOpen }: { jbo: string; lang: Language | null; open: number | null; onOpen: (at: number | null) => void }) {
  const shown = jbo.split(' ');
  const words = useMemo(() => {
    const r = lang?.parse(jbo);
    return r?.ok ? lang!.words(r.tree) : [];
  }, [lang, jbo]);
  const bare = (t: string) => t.toLowerCase().replace(/[.,?!]/g, '');
  // The parser's words come in the order written, but a pause such as «.y.» isn't one of them.
  const wordAt = (i: number): Word => words.find((w) => bare(w.text) === bare(shown[i]!)) ?? { text: bare(shown[i]!), cls: 'cmavo' };
  const w = open === null ? null : wordAt(open);
  return (
    <>
      <p className="tap-line jbo" lang="jbo">
        {shown.map((t, i) => <button key={i} type="button" className={open === i ? 'on' : ''} aria-expanded={open === i} disabled={!lang} onClick={() => onOpen(open === i ? null : i)}>{t}</button>)}
      </p>
      {lang && w && <WordCard lang={lang} word={w} gloss={wordGloss(lang, w)} />}
    </>
  );
}
