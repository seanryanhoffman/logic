import type { Crate, LessonBlock } from '../../engine/types';
import { AnttCode } from '../hol/AnttPanel';
import { RtCode } from './RtCode';

/** What stands in a crate's AnTT files. */
export function CrateParts({ crate }: { crate: Omit<Crate, 'program'> }) {
  const parts = ([['Specs', crate.specs], ['Loop invariants', crate.invariants], ['Proofs', crate.proofs]] as const).filter(([, l]) => l?.length);
  return <>{parts.map(([name, l]) => <div key={name}><p className="muted small">{name}, in AnTT:</p><AnttCode text={l!.join('\n')} /></div>)}</>;
}

/** A Rattle program in a lesson with what Rattle did with it. */
export function LessonCrate({ crate, out, refused, open }: Omit<Extract<LessonBlock, { crate: unknown }>, 'note'>) {
  return (
    <>
      <RtCode text={crate.program.join('\n')} />
      <CrateParts crate={crate} />
      {out && <pre className="py-screen quiet">{out}</pre>}
      {refused && <div className="set-said no"><p>Rattle refuses it:</p><pre className="says">{refused}</pre></div>}
      {open && <div className="set-said"><p>Rattle leaves {open.length === 1 ? 'this' : 'these'} to prove:</p>{open.map((g, i) => <pre key={i} className="says">{g}</pre>)}</div>}
    </>
  );
}
