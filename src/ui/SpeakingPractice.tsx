import { useMemo, useState } from 'react';
import type { CourseDef, Phrase } from '../engine/types';
import type { AppData } from './App';
import { SpeakPanel } from './audio/Speak';
import { Rich } from './study/Rich';

/** Every sentence of a course the learner has met, to say aloud: hear, shadow, record, compare. */
export function speakable(course: CourseDef, data: AppData): Phrase[] {
  const seen = new Map<string, Phrase>();
  const add = (jbo: string, en: string) => { if (/\s/.test(jbo) && !seen.has(jbo)) seen.set(jbo, { jbo, en }); };
  for (const d of course.decks) {
    for (const c of d.cards) {
      if (!data.states.has(c.id)) continue;
      if (c.kind === 'say') add(c.text, c.en);
      else if (c.kind === 'word' && c.example) add(c.example.jbo, c.example.en);
      else if (c.kind === 'write') add(c.answer, c.en);
      else if (c.kind === 'listen' && c.en) add(c.text, c.en);
    }
  }
  return [...seen.values()];
}

export function SpeakingPractice({ course, data, onBack }: { course: CourseDef; data: AppData; onBack: () => void }) {
  const list = useMemo(() => speakable(course, data).map((p) => ({ p, r: Math.random() })).sort((a, b) => a.r - b.r).map((x) => x.p), [course, data]);
  const [at, setAt] = useState(0);
  const p = list[at % Math.max(1, list.length)];
  return (
    <main className="page">
      <button className="link" onClick={onBack}>← {course.title}</button>
      <h1>Speaking practice</h1>
      {!p ? (
        <p>Sentences show up here once you’ve studied them. Start with the first lessons.</p>
      ) : (
        <>
          <p className="muted">Extra practice with sentences you’ve studied. Listen, shadow the voice a few times, then record yourself and compare. Recordings stay on this device and are gone when you leave the sentence.</p>
          <section className="card" aria-label="Sentence" key={p.jbo}>
            <p className="front"><span className="jbo" lang="jbo">{p.jbo}</span></p>
            <p className="muted"><Rich text={p.en} /></p>
            <SpeakPanel text={p.jbo} />
          </section>
          <div className="actions"><button className="primary" onClick={() => setAt(at + 1)}>Next sentence</button></div>
        </>
      )}
    </main>
  );
}
