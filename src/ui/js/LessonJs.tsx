import { lazy, Suspense, useState } from 'react';
import { Files } from '../python/PyCode';
import { FoldedJs, WebCode } from './Code';

const JsPlayground = lazy(() => import('./JsPlayground').then((m) => ({ default: m.JsPlayground })));

interface Props {
  js: string[];
  folded?: string[];
  out?: string;
  asks?: { ask: string; gives: string }[];
  files?: Record<string, string>;
  /** What "Try it" opens, when it isn't what's shown. */
  program?: string[];
}

/** A program in a lesson with what it prints; "Try it" opens it for changing. */
export function LessonJs({ js, folded = [], out, asks = [], files, program }: Props) {
  const [open, setOpen] = useState(false);
  if (open) {
    return (
      <Suspense fallback={<p className="muted small">Loading…</p>}>
        <JsPlayground program={(program ?? [...folded, ...(folded.length ? [''] : []), ...js]).join('\n')} line={asks[0]?.ask} files={files} />
        <button type="button" className="link small" onClick={() => setOpen(false)}>Back to the example</button>
      </Suspense>
    );
  }
  return (
    <>
      <Files files={files} />
      {folded.length > 0 && <FoldedJs lines={folded} />}
      {js.length > 0 && <WebCode text={js.join('\n')} />}
      {out && <pre className="py-screen quiet">{out}</pre>}
      {asks.length > 0 && (
        <div className="pl-asks">
          {asks.map((a, i) => <p key={i}><WebCode inline text={`> ${a.ask}`} /><br /><span className="pl-says"><WebCode inline text={a.gives} /></span></p>)}
        </div>
      )}
      <button type="button" className="link small" onClick={() => setOpen(true)}>Try it</button>
    </>
  );
}
