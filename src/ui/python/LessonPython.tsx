import { lazy, Suspense, useState } from 'react';
import { Files, PyCode } from './PyCode';

const PyPlayground = lazy(() => import('./PyPlayground').then((m) => ({ default: m.PyPlayground })));

interface Props {
  python: string[];
  out?: string;
  asks?: { ask: string; gives: string }[];
  input?: string[];
  files?: Record<string, string>;
  /** What "Try it" opens, when it isn't what's shown. */
  program?: string[];
}

/** A program in a lesson with what it prints; "Try it" opens it for changing. */
export function LessonPython({ python, out, asks = [], input, files, program }: Props) {
  const [open, setOpen] = useState(false);
  if (open) {
    return (
      <Suspense fallback={<p className="muted small">Loading Python…</p>}>
        <PyPlayground program={(program ?? python).join('\n')} line={asks[0]?.ask} input={input} files={files} />
        <button type="button" className="link small" onClick={() => setOpen(false)}>Back to the example</button>
      </Suspense>
    );
  }
  return (
    <>
      <Files files={files} />
      {python.length > 0 && <PyCode text={python.join('\n')} />}
      {out && <pre className="py-screen quiet">{out}</pre>}
      {asks.length > 0 && (
        <div className="pl-asks">
          {asks.map((a, i) => (
            <p key={i}><PyCode inline text={`>>> ${a.ask}`} /><br /><span className="pl-says"><PyCode inline text={a.gives} /></span></p>
          ))}
        </div>
      )}
      <button type="button" className="link small" onClick={() => setOpen(true)}>Try it</button>
    </>
  );
}
