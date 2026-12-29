import { namesOf, neededAfter, shareOf } from '../../sprig/cards';
import { clashes, readThree } from '../../sprig/three';

/** Lines of names and numbers, with what's still needed after each, or with the registers that the names got. */
export function ThreeView({ code, show, registers = 4 }: { code: readonly string[]; show?: 'needed' | 'registers' | 'clashes'; registers?: number }) {
  const got = show === 'registers' ? shareOf({ code: [...code], registers }) : null;
  const g = show === 'clashes' ? clashes(readThree(code.join('\n')).code) : null;
  return (
    <>
      <ol className="twig-program three">
        {code.map((l, i) => (
          <li key={i}><span className="pc">{i + 1}</span><code>{l}</code>{show === 'needed' && !/^\s*\w+:$/.test(l) && <span className="needs">{neededAfter(code, i + 1).join(' ') || '–'}</span>}</li>
        ))}
      </ol>
      {show === 'needed' && <p className="muted small">On the right stands what’s still needed after the line.</p>}
      {got && <div className="twig-regs">{namesOf(code).map((n) => <div key={n} className={`reg-${got[n]}`}><span>{got[n]! < 0 ? 'memory' : `r${got[n]! + 1}`}</span><b>{n}</b></div>)}</div>}
      {g && <ul className="small asks">{[...g].map(([x, ys]) => <li key={x}><code>{x}</code> {ys.size ? <>can’t share with {[...ys].map((y, i) => <span key={y}>{i ? ', ' : ''}<code>{y}</code></span>)}</> : 'can share with any'}</li>)}</ul>}
    </>
  );
}
