import { useEffect, useRef, useState } from 'react';
import type { Crate } from '../../engine/types';
import { jobOf, judgeAnswer, pasteText, waitFor, type Answer, type Judged } from '../../rattle/jobs';
import { syncConfigured } from '../../sync/config';

/** What Rattle answered. */
export function AnswerView({ a }: { a: Answer }) {
  return (
    <>
      {a.says.map((s, i) => <div key={i} className="set-said no">{s.line !== undefined && <p><b>Line {s.line}</b></p>}<pre className="says">{s.text}</pre></div>)}
      {a.open.map((g, i) => <div key={i} className="set-said"><p>Still to prove:</p><pre className="says">{g}</pre></div>)}
      {a.out !== undefined && <><p className="muted small">It prints{a.code ? `, and ends with ${a.code}` : ''}:</p><pre className="py-screen">{a.out || '(nothing)'}</pre></>}
    </>
  );
}

/** Sends a program to the learner's own Rattle runner, or gives it to be pasted there. */
export function Runner({ crate, prints, disabled, onVerdict }: { crate: Crate; prints?: string; disabled?: boolean; onVerdict?: (ok: boolean) => void }) {
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState('');
  const [found, setFound] = useState<{ a: Answer; j: Judged | null } | null>(null);
  const [problem, setProblem] = useState('');
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  async function copy() {
    try { await navigator.clipboard.writeText(pasteText(crate)); setCopied('Copied. Paste it into the terminal of your Rattle runner.'); } catch { setCopied('This browser doesn’t let the app copy.'); }
  }
  async function send() {
    setBusy('Sent. Waiting for your runner…');
    setFound(null);
    setProblem('');
    try {
      const { getClient, jobBackend } = await import('../../sync/supabase');
      const b = jobBackend(await getClient());
      const job = jobOf(crate, crypto.randomUUID());
      await b.add(job);
      const a = await waitFor(b, job.id, () => gone.current);
      if (gone.current) return;
      if (!a) { setProblem('No answer in a quarter of an hour. Is the runner on?'); return; }
      const j = prints === undefined ? null : judgeAnswer(a, prints);
      setFound({ a, j });
      if (j) onVerdict?.(j.ok);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      if (!gone.current) setBusy('');
    }
  }
  const on = syncConfigured();
  return (
    <>
      <div className="actions">
        {on && <button type="button" className="primary" disabled={disabled || !!busy} onClick={send}>{busy ? 'Waiting…' : 'Check with Rattle'}</button>}
        <button type="button" disabled={disabled} onClick={copy}>Copy for Rattle</button>
      </div>
      {!on && <p className="muted small">Only Rattle itself can judge a whole program, and it’s too big for this app. Your own runner isn’t switched on yet, so compare your program with the app’s, or paste it where you have Rattle.</p>}
      {copied && <p className="muted small" role="status">{copied}</p>}
      {busy && <p className="muted small" role="status">{busy}</p>}
      {problem && <p className="error small" role="alert">{problem}</p>}
      {found && <div role="status">{found.j && <p className={`set-said ${found.j.ok ? 'yes' : 'no'}`}>{found.j.says}</p>}<AnswerView a={found.a} /></div>}
    </>
  );
}
