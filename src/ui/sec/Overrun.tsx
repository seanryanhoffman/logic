import { useState } from 'react';
import { bytesOf, fill, hex, kindOf, numberOf, tale, type Filled, type Memory } from '../../sec/memory';
import { Rich } from '../study/Rich';

const sign = (b: number) => (b >= 32 && b < 127 ? String.fromCharCode(b) : b === 0 ? '0' : '·');
/** The piece of memory, a line for each variable, the lowest address at the top. */
export function MemoryView({ memory: m, filled: f }: { memory: Memory; filled: Filled }) {
  return (
    <>
      <div className="overrun" data-testid="overrun">
        {f.slots.map(({ slot, bytes, was, hit }) => {
          const kind = kindOf(slot), changed = bytes.some((x, i) => x !== was[i]);
          const means = kind === 'text' ? null : kind === 'number' ? String(numberOf(bytes)) : kind === 'back' ? (f.back!.place ?? 'nowhere') : changed ? 'changed' : 'untouched';
          return (
            <div key={slot.name} className={`slot${slot.name === m.copy.into ? ' own' : ''}${changed && slot.name !== m.copy.into ? ' spoiled' : ''}`}>
              <p className="small"><code className="source">{slot.name}</code> <span className="muted">{slot.name === m.copy.into ? 'the text goes here' : kind === 'back' ? 'where the function returns to' : kind === 'guard' ? 'the guard' : kind === 'saved' ? 'kept for the caller' : ''}</span>{means && <b> {means}</b>}</p>
              <div className="cells">{bytes.map((b, i) => <span key={i} className={`cell${hit[i] ? ' hit' : ''}`}><code>{hex(b, 2)}</code><small>{sign(b)}</small></span>)}</div>
            </div>
          );
        })}
      </div>
      {f.beyond > 0 && <p className="muted small">{f.beyond} more {f.beyond === 1 ? 'byte goes' : 'bytes go'} on behind this.</p>}
      {m.places && <p className="muted small">In this program {Object.entries(m.places).map(([n, a], i, all) => <span key={n}>{i > 0 && (i === all.length - 1 ? ' and ' : ', ')}<code className="source">{n}</code> is at <code className="source">{a}</code></span>)}.</p>}
    </>
  );
}
export const sayCopy = (m: Memory) => `${m.copy.how === 'line' ? 'Everything up to the end of the line is copied, and a zero behind it' : m.copy.how === 'text' ? 'Everything up to the first zero byte is copied, and a zero behind it' : 'Every byte is copied, and nothing is added'}${m.copy.most !== undefined ? `, but no more than ${m.copy.most} bytes in all` : ''}.`;
export function TypeBytes({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { bytes, error } = bytesOf(value);
  return (
    <>
      <label className="field">What’s typed<input className="source wide" data-testid="fill-input" value={value} onChange={(e) => onChange(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} /></label>
      <p className="muted small">{error ? <Rich text={error} /> : <>{bytes.length} {bytes.length === 1 ? 'byte' : 'bytes'}. A byte that’s on no key is written like <code className="source">\x41</code>.</>}</p>
    </>
  );
}
export function LessonOverrun({ memory, listing, entry = '' }: { memory: Memory; listing?: string[]; entry?: string }) {
  const [typed, setTyped] = useState(entry);
  const f = fill(memory, bytesOf(typed).bytes);
  return (
    <>
      {listing && <pre className="commands source">{listing.join('\n')}</pre>}
      <TypeBytes value={typed} onChange={setTyped} />
      <MemoryView memory={memory} filled={f} />
      <p className="small" role="status"><Rich text={tale(memory, f)} /></p>
      <p className="muted small">{sayCopy(memory)}</p>
    </>
  );
}
