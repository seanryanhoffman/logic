import { lazy, Suspense, useState } from 'react';
import { Code } from './Code';

const Playground = lazy(() => import('./Playground').then((m) => ({ default: m.Playground })));

/** A program in a lesson with questions and Prolog's replies; "Try it" opens both for changing. */
export function LessonProgram({ prolog, asks = [], program }: { prolog: string[]; asks?: { ask: string; gives: string }[]; /** What "Try it" opens, when it isn't what's shown. */ program?: string[] }) {
  const [open, setOpen] = useState(false);
  if (open) {
    return (
      <Suspense fallback={<p className="muted small">Loading Prolog…</p>}>
        <Playground program={(program ?? prolog).join('\n')} question={asks[0]?.ask ?? ''} />
        <button type="button" className="link small" onClick={() => setOpen(false)}>Back to the example</button>
      </Suspense>
    );
  }
  return (
    <>
      {prolog.length > 0 && <Code text={prolog.join('\n')} />}
      {asks.length > 0 && (
        <div className="pl-asks">
          {asks.map((a, i) => (
            <p key={i}><Code inline text={`?- ${a.ask}.`} /><br /><span className="pl-says"><Code inline text={a.gives} /></span></p>
          ))}
        </div>
      )}
      <button type="button" className="link small" onClick={() => setOpen(true)}>Try it</button>
    </>
  );
}
