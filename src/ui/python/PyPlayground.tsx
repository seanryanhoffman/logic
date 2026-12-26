import { useEffect, useRef, useState } from 'react';
import { askPython, runPython, startPython, stillRunning } from '../../python/client';
import type { PyError, RunResult } from '../../python/engine';
import { explain } from '../../python/explain';
import { CodeEditor } from '../prolog/CodeEditor';
import { Rich } from '../study/Rich';
import { PyCode } from './PyCode';

/** Python's own message, and what it means. */
export function ErrorNote({ error }: { error: PyError }) {
  return (
    <div className="pl-notes" data-testid="program-notes">
      <p className="small">{error.line > 0 && <strong>Line {error.line}. </strong>}<code className="source">{error.type}{error.text && `: ${error.text}`}</code></p>
      <p><Rich text={explain(error)} /></p>
    </div>
  );
}

/** What a run printed, and how it ended. */
export function Screen({ result, silent = true }: { result: Pick<RunResult, 'out' | 'error' | 'stopped'>; silent?: boolean }) {
  return (
    <div data-testid="reply">
      {result.out && <pre className="py-screen">{result.out.replace(/\n$/, '')}</pre>}
      {result.error && <ErrorNote error={result.error} />}
      {result.stopped && <p className="error small">It went on without end, so it was stopped.</p>}
      {silent && !result.out && !result.error && !result.stopped && <p className="muted small">It ran, and printed nothing.</p>}
    </div>
  );
}

interface Line { text: string; value: string | null; out: string; error: PyError | null; stopped: boolean; steps: number }

/** A program to change and run, and a line for looking at what it left behind. */
export function PyPlayground({ program: first, onProgram, line: firstLine = '', input: firstInput, files }: { program: string; onProgram?: (p: string) => void; line?: string; input?: string[]; files?: Record<string, string> }) {
  const [program, setProgram] = useState(first);
  const [line, setLine] = useState(firstLine);
  const [typed, setTyped] = useState((firstInput ?? []).join('\n'));
  const [result, setResult] = useState<RunResult | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const me = useRef({});
  const ran = useRef<string | null>(null);
  useEffect(() => { startPython().catch((e: Error) => setProblem(e.message)); }, []);
  const input = () => (typed ? typed.split('\n') : []);
  const asksForInput = /\binput\s*\(/.test(program + line);

  async function doing(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      await work();
    } catch (e) {
      ran.current = null;
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  const run = async () => {
    const r = await runPython({ program, input: input(), files }, me.current);
    ran.current = program;
    setResult(r);
    setLines([]);
    return r;
  };
  const look = () => doing(async () => {
    if (!line.trim()) return;
    if (ran.current !== program || !stillRunning(me.current)) {
      const r = await run();
      if (r.error || r.stopped) return;
    }
    const a = await askPython(line, input());
    setLines((ls) => [...ls.slice(-9), { text: line, value: a.value, out: a.out, error: a.error, stopped: a.stopped, steps: a.steps }]);
  });
  const edit = (p: string) => { setProgram(p); onProgram?.(p); };
  return (
    <div className="playground">
      <CodeEditor lang="python" label="Program" testId="program-input" value={program} onChange={edit} />
      {asksForInput && (
        <label className="logic-input">
          <span>What you type when it asks, a line for each <code>input</code></span>
          <textarea className="source" data-testid="typed-input" rows={2} value={typed} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} />
        </label>
      )}
      <div className="actions"><button type="button" className="primary" disabled={busy} onClick={() => void doing(async () => { await run(); })}>{busy ? 'Running…' : 'Run'}</button></div>
      {problem && <p className="error small" role="alert">{problem}</p>}
      {result && <Screen result={result} />}
      <CodeEditor lang="python" label="Then look at" testId="question-input" value={line} onChange={setLine} onEnter={() => void look()} placeholder="a name or a call, then Enter" />
      {lines.length > 0 && (
        <div className="pl-reply" data-testid="looked">
          {lines.map((l, i) => (
            <div key={i}>
              <p><PyCode inline text={`>>> ${l.text}`} /></p>
              {l.out && <pre className="pl-out">{l.out.replace(/\n$/, '')}</pre>}
              {l.value !== null && <p className="pl-says"><PyCode inline text={l.value} /></p>}
              {l.steps > 0 && !l.error && !l.stopped && <p className="muted small">{l.steps.toLocaleString('en')} {l.steps === 1 ? 'step' : 'steps'}</p>}
              {l.error && <ErrorNote error={l.error} />}
              {l.stopped && <p className="error small">It went on without end, so it was stopped.</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
