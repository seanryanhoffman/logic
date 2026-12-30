import { Fragment, lazy, Suspense, useState } from 'react';
import type { LessonBlock } from '../../engine/types';
import { shown } from '../../os/memory';
import { Files } from '../python/PyCode';
import { CCode } from './CCode';
import { LessonDisk } from './DiskView';
import { Memory } from './Memory';
import { LessonSpace, LessonVisits } from './SpaceView';
import { LessonThreads } from './Threads';
import { PlanView } from './Timeline';

const CPlayground = lazy(() => import('./CPlayground').then((m) => ({ default: m.CPlayground })));
type Of<K extends string> = Extract<LessonBlock, Record<K, unknown>>;
export type OsBlock = Of<'c'> | Of<'memory'> | Of<'plan'> | Of<'space'> | Of<'visits'> | Of<'threads'> | Of<'disk'>;

/** A C program in a lesson with what it prints; "Try it" opens it for changing. */
export function LessonC({ c, folded, args, input, files, watched, out }: Omit<Of<'c'>, 'note'>) {
  const [open, setOpen] = useState(false);
  if (open) {
    return (
      <Suspense fallback={<p className="muted small">Loading…</p>}>
        <CPlayground program={[...(folded ? [...folded, ''] : []), ...c].join('\n')} args={args} input={input} files={files} watched={watched} />
        <button type="button" className="link small" onClick={() => setOpen(false)}>Back to the example</button>
      </Suspense>
    );
  }
  return (
    <>
      <Files files={files} />
      {folded && <details className="py-files"><summary>As before: {folded.flatMap((l) => /^\w[\w ]*?\*?(\w+)\(.*\{$/.exec(l)?.[1] ?? []).map((n, i) => <Fragment key={n}>{i > 0 && ', '}<code>{n}</code></Fragment>)}</summary><CCode text={folded.join('\n')} /></details>}
      <CCode text={c.join('\n')} />
      {args && <p className="muted small">Started with: <code className="source">{args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}</code></p>}
      {input && <p className="muted small">Typed in: <code className="source">{input.trimEnd().split('\n').join(' ⏎ ')}</code></p>}
      {out && <pre className="py-screen quiet">{out}</pre>}
      <button type="button" className="link small" onClick={() => setOpen(true)}>Try it</button>
    </>
  );
}

/** The parts of Course 14's lessons that aren't text. */
export function LessonOs({ b }: { b: OsBlock }) {
  if ('c' in b) return <LessonC {...b} />;
  if ('memory' in b) return <><CCode text={shown(b.memory).join('\n')} /><Memory boxes={b.boxes} /></>;
  if ('plan' in b) return <PlanView {...b} />;
  if ('space' in b) return <LessonSpace {...b} />;
  if ('visits' in b) return <LessonVisits {...b} />;
  if ('threads' in b) return <LessonThreads {...b} />;
  return <LessonDisk {...b} />;
}
