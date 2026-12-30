import { useMemo, useState } from 'react';
import { resolve, type Asked, type Zone } from '../../net/names';

const said = (a: Asked): string => {
  const l = a.lines[0];
  return a.says === 'referral' ? `“For ${l!.name} ask ${a.lines.map((x) => x.data).join(' or ')}.”` : a.says === 'answer' ? `“${a.lines.map((x) => `${x.type} ${x.data}`).join(', ')}.”` : a.says === 'alias' ? `“That’s another name for ${l!.data}.”` : '“There’s nothing like that here.”';
};
/** Asks for a name as a resolver does, and shows everybody who's asked. */
export function LessonZones({ zones, name: first, type = 'A', remembered }: { zones: Zone[]; name: string; type?: string; remembered?: string[] }) {
  const [name, setName] = useState(first);
  const [asked, setAsked] = useState(first);
  const [known, setKnown] = useState(remembered ?? []);
  const got = useMemo(() => { try { return { ok: resolve(zones, asked, type, known) }; } catch (e) { return { wrong: (e as Error).message }; } }, [zones, asked, type, known]);
  return (
    <>
      <form className="ask-name" onSubmit={(e) => { e.preventDefault(); setAsked(name.trim()); }}>
        <label className="field">Name<input className="source" data-testid="zone-name" value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
        <button type="submit" disabled={!name.trim()}>Ask</button>
      </form>
      {got.wrong && <p className="hint">{got.wrong}</p>}
      {got.ok && (
        <>
          <ol className="moves" data-testid="asked">{got.ok.asked.map((a, i) => <li key={i}><b>{a.server === 'root.' ? 'A root server' : a.server}</b>, asked for {a.name}: {said(a)}</li>)}{!got.ok.asked.length && <li>Nobody: the answer is remembered.</li>}</ol>
          <p className="small" role="status">{got.ok.answer ? <>The answer: <code className="source">{got.ok.answer.map((l) => l.data).join(', ')}</code></> : 'There’s no such name.'}</p>
          <div className="actions">
            {got.ok.learnt.length > 0 && <button type="button" onClick={() => setKnown([...new Set([...known, ...got.ok.learnt])])}>Remember this and ask again</button>}
            {known.length > (remembered?.length ?? 0) && <button type="button" className="link" onClick={() => setKnown(remembered ?? [])}>Forget it</button>}
          </div>
        </>
      )}
      <details><summary>What each server knows</summary>{zones.map((z) => <div key={z.server}><p className="label">{z.server === 'root.' ? 'The root servers' : z.server}</p><pre className="commands source">{z.lines.join('\n')}</pre></div>)}</details>
    </>
  );
}
