import { Fragment, useEffect, useState } from 'react';
import { readProblog, readWebppl, type Ran } from '../../prob/cards';
import { evaluate } from '../../prob/num';
import { runWebppl, startWebppl } from '../../prob/webpplClient';
import { runProblog, startPython } from '../../python/client';
import { Code } from '../prolog/Code';
import { CodeEditor } from '../prolog/CodeEditor';
import { Rich } from '../study/Rich';
import { ChanceBars } from './Bars';

export type ModelLang = 'problog' | 'webppl';

export const runModel = (lang: ModelLang) => async (program: string, seed?: number): Promise<Ran> => (lang === 'problog' ? readProblog(await runProblog(program)) : readWebppl(await runWebppl(program, seed)));
/** Fetches what's needed while the learner is still reading. */
export const startModel = (lang: ModelLang): Promise<unknown> => (lang === 'problog' ? startPython() : startWebppl());

const JS = /(\/\/.*$|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\b(?:var|function|return|if|else|true|false|null)\b)/gm;

/** A program in either language, coloured. */
export function ModelCode({ lang, text }: { lang: ModelLang; text: string }) {
  if (lang === 'problog') return <Code text={text} />;
  return (
    <pre className="commands source">
      {text.split(JS).map((p, i) => (i % 2 === 0 ? <Fragment key={i}>{p}</Fragment> : <span key={i} className={p.startsWith('//') ? 'c-note' : /^["']/.test(p) ? 'c-text' : /^(true|false|null)$/.test(p) ? 'c-var' : 'c-def'}>{p}</span>))}
    </pre>
  );
}

/** What came of a run. */
export function RanView({ ran }: { ran: Ran }) {
  return (
    <div data-testid="reply">
      {ran.out.length > 0 && <pre className="py-screen">{ran.out.join('\n')}</pre>}
      {ran.gave && (Object.keys(ran.gave).length ? <ChanceBars rows={Object.entries(ran.gave)} exact /> : <p className="muted small">It ran, but nothing was asked. Add a <code className="math">query(…).</code></p>)}
      {ran.value !== undefined && <p className="pl-says"><code className="source">{ran.value}</code></p>}
      {ran.error && (
        <div className="pl-notes" data-testid="program-notes">
          <p>{ran.error.line > 0 && <strong>Line {ran.error.line}. </strong>}<Rich text={ran.error.text} /></p>
          {ran.error.raw && <p className="small muted">In its own words: <code className="source">{ran.error.raw}</code></p>}
        </div>
      )}
      {ran.stopped && <p className="error small">It went on without end, so it was stopped.</p>}
    </div>
  );
}

export function ModelPlayground({ lang, program: first, onProgram }: { lang: ModelLang; program: string; onProgram?: (p: string) => void }) {
  const [program, setProgram] = useState(first);
  const [ran, setRan] = useState<Ran | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => { startModel(lang).catch((e: Error) => setProblem(e.message)); }, [lang]);
  async function run() {
    setBusy(true);
    setProblem('');
    try {
      // A program that samples gives something a little different each time, as it should.
      setRan(await runModel(lang)(program, 1 + Math.floor(Math.random() * 1e6)));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="playground">
      <CodeEditor lang={lang} label="Program" testId="program-input" value={program} onChange={(p) => { setProgram(p); onProgram?.(p); }} />
      <div className="actions"><button type="button" className="primary" disabled={busy || !program.trim()} onClick={() => void run()}>{busy ? 'Running…' : 'Run'}</button></div>
      {problem && <p className="error small" role="alert">{problem}</p>}
      {ran && <RanView ran={ran} />}
    </div>
  );
}

/** A program in a lesson with what it gives; "Try it" opens it for changing. */
export function LessonModel({ lang, program, gives }: { lang: ModelLang; program: string[]; gives: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  if (open) return <><ModelPlayground lang={lang} program={program.join('\n')} /><button type="button" className="link small" onClick={() => setOpen(false)}>Back to the example</button></>;
  return (
    <>
      <ModelCode lang={lang} text={program.join('\n')} />
      <ChanceBars rows={Object.entries(gives).map(([k, v]) => [k, evaluate(v)])} exact />
      <button type="button" className="link small" onClick={() => setOpen(true)}>Try it</button>
    </>
  );
}
