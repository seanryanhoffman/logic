import { useMemo, useRef, useState } from 'react';
import { bridgePrompt, correctionNote, readReply, replyMessage, startedLessons, studiedWords, TOPICS } from '../../engine/bridge';
import { wordsMet, wordsOf } from '../../engine/practice';
import type { LojbanViewer } from '../../lang/lojban/view';
import type { Language } from '../../lang/pack';
import { ItemView } from '../lojban/ItemView';
import { check, LoadNote, LojbanField, useLojban } from '../lojban/LojbanField';
import { Rich } from '../study/Rich';
import type { PracticeProps } from './Practice';

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Talk with Claude in Lojban by copy and paste: no key, no cost, and every line it writes goes through the parser. */
export function Bridge({ course, data, onDone }: PracticeProps) {
  const [topic, setTopic] = useState(TOPICS[0]!);
  const [reply, setReply] = useState('');
  const [mine, setMine] = useState('');
  const [said, setSaid] = useState<{ step: number; text: string } | null>(null);
  const started = useRef(Date.now());
  const { lang, viewer, failed, retry } = useLojban();
  const words = useMemo(() => studiedWords(course, data.states), [course, data.states]);
  const met = useMemo(() => wordsMet(course, data.states), [course, data.states]);
  const prompt = bridgePrompt(topic, words, startedLessons(course, data.states));
  const lines = useMemo(() => readReply(reply), [reply]);
  const bad = useMemo(() => (lang ? lines.flatMap((l) => {
    if (l.kind !== 'jbo') return [];
    const r = lang.parse(l.text);
    return r.ok ? [] : [{ text: l.text, stuck: r.text.slice(r.at).trim().split(/\s+/)[0] ?? '' }];
  }) : []), [lang, lines]);

  const tell = async (step: number, text: string, what: string) => setSaid({ step, text: (await copy(text)) ? `${what} copied. Paste it into your chat with Claude.` : 'Your browser wouldn’t copy it. Select the text and copy it by hand.' });
  const note = (step: number) => said?.step === step && <p className="notice small" role="status">{said.text}</p>;
  async function sendMine() {
    await tell(3, replyMessage(mine), 'Your line is');
    const ok = lang?.parse(mine.trim()).ok;
    await onDone({ kind: 'chat', course: course.id, ref: topic.id, text: mine.trim(), ...(ok === undefined ? {} : { right: ok ? 1 : 0, asked: 1 }), durationMs: Date.now() - started.current });
    started.current = Date.now();
    setMine('');
    setReply('');
  }
  return (
    <>
      <h1>Talk with Claude</h1>
      <p className="lede">A conversation in Lojban, at your level, by copy and paste.</p>
      <section className="panel" aria-label="Start">
        <h2>1. Start the chat</h2>
        <div className="actions topics" role="group" aria-label="Topic">
          {TOPICS.map((t) => <button key={t.id} type="button" className={t.id === topic.id ? 'on' : ''} aria-pressed={t.id === topic.id} onClick={() => setTopic(t)}>{t.title}</button>)}
        </div>
        <p className="muted small">The message tells Claude your topic, the {words.length} words you’ve studied, and how to lay out its answers so this page can check them.</p>
        <div className="actions">
          <button type="button" className="primary" onClick={() => void tell(1, prompt, 'The message is')}>Copy the message</button>
          <a className="button" href="https://claude.ai/new" target="_blank" rel="noreferrer">Open claude.ai</a>
        </div>
        {note(1)}
        <details><summary>Read the message first</summary><pre className="prompt" data-testid="bridge-prompt">{prompt}</pre></details>
      </section>
      <section className="panel" aria-label="Claude's answer">
        <h2>2. Paste what Claude wrote</h2>
        <p className="muted small">Claude’s Lojban is often wrong. Each line goes through the parser here, and the ones that fail are marked. The parser can’t tell you whether a line means what its English says.</p>
        <label className="logic-input"><span>Claude’s answer</span><textarea rows={4} value={reply} data-testid="bridge-reply" onChange={(e) => setReply(e.target.value)} /></label>
        <LoadNote failed={failed} retry={retry} lang={lang} />
        {lang && viewer && lines.length > 0 && (
          <div data-testid="bridge-lines">
            {!lines.some((l) => l.kind === 'jbo') && <p className="notice small">None of this is marked as Lojban. Copy the whole answer, with the letters J: and E: at the start of the lines. If they’re missing, ask Claude to use them.</p>}
            {lines.map((l, i) => (l.kind === 'jbo'
              ? <Checked key={i} text={l.text} lang={lang} viewer={viewer} met={met} />
              : <p key={i} className={l.kind === 'note' ? 'notice small' : 'muted small'}>{l.kind === 'note' ? 'Correction: ' : l.kind === 'new' ? 'New word: ' : ''}{l.text}</p>))}
          </div>
        )}
        {bad.length > 0 && <div className="actions"><button type="button" onClick={() => void tell(2, correctionNote(bad), 'A note about the rejected lines is')}>Copy a note asking Claude to fix {bad.length === 1 ? 'it' : 'them'}</button></div>}
        {note(2)}
      </section>
      <section className="panel" aria-label="Your answer">
        <h2>3. Answer in Lojban</h2>
        <LojbanField value={mine} onChange={(v) => { setMine(v); setSaid(null); }} label="Your line" placeholder="" />
        <div className="actions"><button type="button" className="primary" disabled={!mine.trim()} onClick={() => void sendMine()}>Copy my line</button></div>
        {note(3)}
        <p className="muted small">Copying also keeps the line in your practice log on this device.</p>
      </section>
    </>
  );
}

function Checked({ text, lang, viewer, met }: { text: string; lang: Language; viewer: LojbanViewer; met: ReadonlySet<string> }) {
  const r = useMemo(() => check(lang, viewer, text), [text, lang, viewer]);
  if (!r.ok) {
    return (
      <div className="checked bad" data-testid="line-bad">
        <p className="jbo stuck-line">{r.diagnosis.before}<mark>{r.diagnosis.stuck}</mark>{r.diagnosis.after}</p>
        <p className="small"><strong>Not grammatical. Don’t learn from this line.</strong> <Rich text={r.diagnosis.message} /></p>
      </div>
    );
  }
  const unknown = r.view.unknown.map((u) => u.word);
  const fresh = [...new Set(wordsOf(text))].filter((w) => !met.has(w) && /[aeiouy]$/.test(w) && !unknown.includes(w) && lang.gloss(w));
  return (
    <div className="checked" data-testid="line-ok">
      <p className="jbo" lang="jbo">{text}</p>
      {unknown.length > 0 && <p className="notice small">Not in the dictionary, so probably made up: <Rich text={unknown.map((w) => `«${w}»`).join(', ')} />.</p>}
      {fresh.length > 0 && <p className="muted small">New to you: <Rich text={fresh.map((w) => `«${w}» (${lang.gloss(w)})`).join(', ')} />.</p>}
      <details><summary className="small">What it says</summary>{r.view.items.map((it, i) => <ItemView key={i} item={it} />)}</details>
    </div>
  );
}
