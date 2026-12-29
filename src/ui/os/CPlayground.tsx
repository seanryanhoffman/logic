import { useEffect, useState } from 'react';
import type { CResult, CRun } from '../../os/c';
import { runC, startC } from '../../os/client';
import { CodeEditor } from '../prolog/CodeEditor';
import { Files } from '../python/PyCode';
import { CScreen, Says } from './CCode';

/** Words as a shell splits them; quotes keep spaces together. */
const words = (s: string) => [...s.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]!);

/** A C program to change, compile and run. */
export function CPlayground({ program: first, onProgram, args: firstArgs = [], input: firstInput = '', files, watched: firstWatched = false }: { program: string; onProgram?: (p: string) => void } & CRun & { watched?: boolean }) {
  const [program, setProgram] = useState(first);
  const [args, setArgs] = useState(firstArgs.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' '));
  const [input, setInput] = useState(firstInput);
  const [watched, setWatched] = useState(firstWatched);
  const [result, setResult] = useState<CResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => { startC().catch((e: Error) => setProblem(e.message)); }, []);
  const takesArgs = /\bmain\s*\([^)]*\*/.test(program);
  const reads = /\b(scanf|getchar|fgets|getline|fgetc|getc|fread|STDIN_FILENO)\b|\bread\s*\(\s*0/.test(program);
  async function run() {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      setResult(await runC({ program, watched, runs: [{ args: takesArgs ? words(args) : [], input: input && !input.endsWith('\n') ? `${input}\n` : input, files }] }));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="playground">
      <Files files={files} />
      <CodeEditor lang="c" label="Your program" testId="c-program" value={program} onChange={(v) => { setProgram(v); onProgram?.(v); setResult(null); }} />
      {takesArgs && <label className="logic-input"><span>Arguments</span><input className="source" value={args} onChange={(e) => setArgs(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} /></label>}
      {reads && <label className="logic-input"><span>What’s typed in</span><textarea className="source" rows={Math.max(1, input.split('\n').length)} value={input} onChange={(e) => setInput(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} /></label>}
      <label className="check-row"><input type="checkbox" checked={watched} onChange={(e) => { setWatched(e.target.checked); setResult(null); }} /><span>Watch every step into memory (slower)</span></label>
      <div className="actions"><button type="button" className="primary" disabled={busy || !program.trim()} onClick={() => void run()}>{busy ? 'Running…' : 'Compile and run'}</button></div>
      {problem && <p className="error small" role="alert">{problem}</p>}
      {result && <div role="status"><Says result={result} />{result.runs[0] && <CScreen run={result.runs[0]} />}</div>}
    </div>
  );
}
