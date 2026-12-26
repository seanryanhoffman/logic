import { useEffect, useRef, useState } from 'react';
import { askJs, runJs, startJs, stillRunning } from '../../js/client';
import type { AskResult, JsError, RunResult } from '../../js/engine';
import { explain } from '../../js/explain';
import { CodeEditor } from '../prolog/CodeEditor';
import { Rich } from '../study/Rich';
import { WebCode } from './Code';

/** The engine's own message, and what it means. */
export function JsNote({ error, program }: { error: JsError; program?: string }) {
  const own = error.type === 'thrown' ? `Uncaught ${error.text}` : error.type === 'waiting' ? '' : `${error.type}${error.text && `: ${error.text}`}`;
  return (
    <div className="pl-notes" data-testid="program-notes">
      {own && <p className="small">{error.line > 0 && <strong>{error.file ? `${error.file}, line` : 'Line'} {error.line}. </strong>}<code className="source">{own}</code></p>}
      <p><Rich text={explain(error, program)} /></p>
    </div>
  );
}

/** What a run printed, and how it ended. */
export function JsScreen({ result, program }: { result: Pick<RunResult, 'said' | 'error' | 'stopped'>; program?: string }) {
  return (
    <div data-testid="reply">
      {result.said && <pre className="py-screen">{result.said.replace(/\n$/, '')}</pre>}
      {result.error && <JsNote error={result.error} program={program} />}
      {result.stopped && <p className="error small">It went on without end, so it was stopped.</p>}
      {!result.said && !result.error && !result.stopped && <p className="muted small">It ran, and printed nothing.</p>}
    </div>
  );
}

/** A program to change and run, and a line for looking at what it left behind. */
export function JsPlayground({ program: first, onProgram, line: firstLine = '', files }: { program: string; onProgram?: (p: string) => void; line?: string; files?: Record<string, string> }) {
  const [program, setProgram] = useState(first);
  const [line, setLine] = useState(firstLine);
  const [result, setResult] = useState<RunResult | null>(null);
  const [lines, setLines] = useState<(AskResult & { text: string })[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const me = useRef({});
  const ran = useRef<string | null>(null);
  useEffect(() => { startJs().catch((e: Error) => setProblem(e.message)); }, []);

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
    const r = await runJs({ program, files }, me.current);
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
    const a = await askJs(line);
    if (a.stopped) ran.current = null;
    setLines((ls) => [...ls.slice(-9), { ...a, text: line }]);
  });
  return (
    <div className="playground">
      <CodeEditor lang="js" label="Program" testId="program-input" value={program} onChange={(p) => { setProgram(p); onProgram?.(p); }} />
      <div className="actions"><button type="button" className="primary" disabled={busy} onClick={() => void doing(async () => { await run(); })}>{busy ? 'Running…' : 'Run'}</button></div>
      {problem && <p className="error small" role="alert">{problem}</p>}
      {result && <JsScreen result={result} program={program} />}
      <CodeEditor lang="js" label="Then look at" testId="question-input" value={line} onChange={setLine} onEnter={() => void look()} placeholder="a name or a call, then Enter" />
      {lines.length > 0 && (
        <div className="pl-reply" data-testid="looked">
          {lines.map((l, i) => (
            <div key={i}>
              <p><WebCode inline text={`> ${l.text}`} /></p>
              {l.said && <pre className="pl-out">{l.said.replace(/\n$/, '')}</pre>}
              {!l.error && !l.stopped && (l.value !== null || !l.said) && <p className="pl-says"><WebCode inline text={l.value ?? 'undefined'} /></p>}
              {l.error && <JsNote error={l.error} program={program} />}
              {l.stopped && <p className="error small">It went on without end, so it was stopped.</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
