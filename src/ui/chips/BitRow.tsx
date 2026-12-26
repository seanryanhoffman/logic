import type { BitField, BitsAs } from '../../engine/types';
import { AS_NAME, bitsOf, readBits } from '../../chips/bits';

/** Bits side by side, from the left; the names of their fields above. With `onChange` they can be switched. */
export function BitRow({ value, width, fields, worth, onChange, wrong }: { value: number; width: number; fields?: BitField[]; /** Show what each bit is worth. */ worth?: boolean; onChange?: (v: number) => void; /** Bits to mark, as a number. */ wrong?: number }) {
  const bits = bitsOf(value, width);
  const groups: [string, number][] = fields ?? Array.from({ length: Math.ceil(width / 4) }, (_, i) => ['', i ? 4 : width % 4 || 4]);
  let at = 0;
  return (
    <div className="bit-row" role="group" aria-label={`Bits: ${bits}`} data-testid="bits">
      {groups.map(([name, n], g) => {
        const from = at;
        at += n;
        return (
          <div key={g} className="bit-group" style={{ width: n * 37 - 3 }}>
            <div className="bit-cells">
              {[...bits.slice(from, from + n)].map((b, i) => {
                const place = width - 1 - from - i;
                const cls = `bit${b === '1' ? ' on' : ''}${wrong && (wrong >> place) & 1 ? ' off-by' : ''}`;
                const what = `${place + 1}${['st', 'nd', 'rd'][(place % 10)] && Math.floor(place / 10) !== 1 ? ['st', 'nd', 'rd'][place % 10] : 'th'} bit from the right`;
                return (
                  <div key={i} className="bit-cell">
                    {onChange ? <button type="button" className={cls} aria-pressed={b === '1'} aria-label={what} onClick={() => onChange(value ^ (2 ** place))}>{b}</button> : <span className={cls}>{b}</span>}
                    {worth && <small>{2 ** place}</small>}
                  </div>
                );
              })}
            </div>
            {name && <div className="bit-name">{name}</div>}
          </div>
        );
      })}
    </div>
  );
}

/** The same bits read in different ways. */
export function Readings({ value, width, as }: { value: number; width: number; as: readonly BitsAs[] }) {
  return <dl className="readings">{as.map((a) => <div key={a}><dt>{AS_NAME[a]}</dt><dd className="source">{readBits(value, width, a)}</dd></div>)}</dl>;
}
