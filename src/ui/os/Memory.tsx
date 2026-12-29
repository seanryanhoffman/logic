import { hex, letter, type Box } from '../../os/memory';

const PARTS = { stack: 'The stack', heap: 'The heap', globals: 'Globals' } as const;
const NAMED = /^(.*)\[(\d+)\]$/;

/** Boxes of one array that stand side by side are shown as one row. */
function rows(boxes: Box[]): Box[][] {
  const out: Box[][] = [];
  for (const b of boxes) {
    const last = out[out.length - 1]?.[0];
    if (last && NAMED.exec(b.name)?.[1] !== undefined && NAMED.exec(b.name)?.[1] === NAMED.exec(last.name)?.[1] && b.at + b.size === last.at) out[out.length - 1]!.unshift(b);
    else out.push([b]);
  }
  return out;
}

/** What stands where in a program's memory, with the highest address on top. */
export function Memory({ boxes }: { boxes: Box[] }) {
  const at = (b: Box) => boxes.find((x) => x.at === Number(b.value));
  const show = (b: Box) => (b.kind === 'char' ? (Number(b.value) === 0 ? '\\0' : `'${letter(Number(b.value))}'`) : b.kind === 'address' ? (Number(b.value) === 0 ? 'NULL' : hex(Number(b.value))) : b.value);
  return (
    <div className="memory" data-testid="memory">
      {(['stack', 'heap', 'globals'] as const).map((w) => {
        const mine = rows(boxes.filter((b) => b.where === w));
        return mine.length > 0 && (
          <section key={w} aria-label={PARTS[w]}>
            <p className="label">{PARTS[w]}</p>
            <ul>
              {mine.map((r) => (
                <li key={r[0]!.at}>
                  <span className="at">{hex(r[0]!.at)}</span>
                  <span className="cells">
                    {r.map((b) => {
                      const to = b.kind === 'address' ? at(b) : undefined;
                      return <span key={b.at} className={`mem ${b.kind}`}><small>{b.name}</small><b>{show(b)}</b>{to && <small className="to">→ {to.name}</small>}</span>;
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
