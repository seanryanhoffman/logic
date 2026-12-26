import { useEffect, useRef, useState } from 'react';
import { askProlog, loadProgram, startProlog, stillLoaded } from '../../prolog/client';
import type { AskResult, LoadResult } from '../../prolog/engine';
import { explain, notesOf } from '../../prolog/explain';
import { Rich } from '../study/Rich';
import { Code } from './Code';
import { CodeEditor } from './CodeEditor';

const PAGE = 5;

/** What Prolog said about a program while reading it, in plain English. */
export function Notes({ load }: { load: LoadResult }) {
  const notes = notesOf(load);
  return (
    <>
      {load.stopped !== 'none' && <p className="error small" role="alert">Loading this program never finished.</p>}
      {notes.length > 0 && (
        <ul className="pl-notes" data-testid="program-notes">
          {notes.map((n, i) => (
            <li key={i} className={n.kind}>{n.line > 0 && <strong>Line {n.line}. </strong>}<Rich text={explain(n)} /></li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Prolog's reply to a question, one answer to a line. */
export function Reply({ reply, onMore }: { reply: AskResult; onMore?: () => void }) {
  const none = !reply.answers.length && !reply.error && reply.stopped === 'none';
  return (
    <div className="pl-reply" data-testid="reply">
      {reply.output && <pre className="pl-out">{reply.output}</pre>}
      {reply.answers.map((a, i) => <p key={i}><Code inline text={a} /></p>)}
      {none && <p><Code inline text="false" /></p>}
      {reply.error && <p className="error small"><Rich text={explain(reply.error)} /></p>}
      {reply.stopped !== 'none' && <p className="error small">{reply.answers.length ? 'Then it went on searching without end, so it was stopped.' : 'It went on searching without end, so it was stopped.'}</p>}
      {reply.more && onMore && <button type="button" className="link small" onClick={onMore}>More answers</button>}
    </div>
  );
}

/** A program you can change and questions you can put to it. */
export function Playground({ program: first, onProgram, question: firstQuestion = '' }: { program: string; onProgram?: (p: string) => void; question?: string }) {
  const [program, setProgram] = useState(first);
  const [question, setQuestion] = useState(firstQuestion);
  const [load, setLoad] = useState<LoadResult | null>(null);
  const [reply, setReply] = useState<{ question: string; result: AskResult } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const me = useRef({});
  const loaded = useRef<string | null>(null);
  useEffect(() => { startProlog().catch((e: Error) => setProblem(e.message)); }, []);

  async function run(more = false) {
    if (busy || !question.trim()) return;
    setBusy(true);
    setProblem('');
    try {
      let notes = load;
      if (loaded.current !== program || !stillLoaded(me.current)) {
        notes = await loadProgram(program, me.current);
        loaded.current = program;
        setLoad(notes);
      }
      const before = more && reply ? reply.result.answers : [];
      const r = await askProlog(question, PAGE, before.length);
      setReply({ question, result: { ...r, answers: [...before, ...r.answers] } });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  const edit = (p: string) => { setProgram(p); onProgram?.(p); };
  return (
    <div className="playground">
      <CodeEditor label="Program" testId="program-input" value={program} onChange={edit} />
      {load && <Notes load={load} />}
      <CodeEditor label="Question" testId="question-input" value={question} onChange={setQuestion} onEnter={() => void run()} placeholder="e.g. parent(X, bob)" />
      <div className="actions"><button type="button" className="primary" disabled={busy || !question.trim()} onClick={() => void run()}>{busy ? 'Asking…' : 'Ask'}</button></div>
      {problem && <p className="error small" role="alert">{problem}</p>}
      {reply && <Reply reply={reply.result} onMore={reply.question === question && !busy ? () => void run(true) : undefined} />}
    </div>
  );
}
