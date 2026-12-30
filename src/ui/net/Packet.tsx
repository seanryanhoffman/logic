import { useMemo, useState } from 'react';
import { packetBytes } from '../../net/cards';
import { hex } from '../../net/bytes';
import { dissect, spanOf, type Field, type Layer, type Made } from '../../net/packet';

/** All bytes of a packet, eight in a row, tinted by layer. */
export function Bytes({ bytes, layers = [], on, onTap, label = 'The packet' }: { bytes: readonly number[]; layers?: readonly Layer[]; on: ReadonlySet<number>; onTap?: (i: number) => void; label?: string }) {
  const layer = (i: number) => layers.findIndex((l) => i >= l.from && i < l.to);
  const rows = Array.from({ length: Math.ceil(bytes.length / 8) }, (_, r) => bytes.slice(r * 8, r * 8 + 8));
  return (
    <div className="bytes" role="group" aria-label={label} data-testid="bytes">
      {rows.map((row, r) => (
        <div key={r}><span className="at">{r * 8}</span>{row.map((b, k) => {
          const i = r * 8 + k, cls = `${layer(i) % 2 ? 'odd' : 'even'}${on.has(i) ? ' on' : ''}`;
          return onTap ? <button key={i} type="button" data-byte={i} className={cls} aria-pressed={on.has(i)} aria-label={`byte ${i}: ${hex(b)}`} onClick={() => onTap(i)}>{hex(b)}</button> : <span key={i} className={cls}>{hex(b)}</span>;
        })}</div>
      ))}
    </div>
  );
}
const where = (f: Field) => { const s = spanOf(f); return f.bits % 8 || f.from % 8 ? `${f.bits === 1 ? 'a bit' : `${f.bits} bits`} of byte ${s[0]}${s.length > 1 ? `–${s.at(-1)}` : ''}` : s.length > 1 ? `${s[0]}–${s.at(-1)}` : `${s[0]}`; };

/** The fields of each layer, with or without what's in them. */
export function Fields({ layers, now, onPick, values = true }: { layers: readonly Layer[]; now?: string; onPick?: (id: string) => void; values?: boolean }) {
  return (
    <>
      {layers.map((l, i) => (
        <details key={i} className="layer" open={!values || l.fields.some((f) => f.id === now) || undefined}>
          <summary><span className={i % 2 ? 'odd' : 'even'} aria-hidden="true" />{l.name} <span className="muted small">{l.from}–{l.to - 1}</span>{l.wrong && <span className="error small"> {l.wrong}</span>}</summary>
          <dl>{l.fields.map((f) => (
            <div key={f.id} className={f.id === now ? 'on' : ''}><dt>{onPick ? <button type="button" className="link" data-field={f.id} aria-pressed={f.id === now} onClick={() => onPick(f.id)}>{f.name}</button> : f.name} <small className="muted">{where(f)}</small></dt>{values && <dd>{f.value}</dd>}</div>
          ))}</dl>
        </details>
      ))}
    </>
  );
}

/** A packet to look into: tap a byte to see what it belongs to, or a field to see where it is. */
export function PacketView({ packet, start = 'ethernet', find }: { packet: Made | string; start?: 'ip' | 'ethernet'; find?: string }) {
  const bytes = useMemo(() => packetBytes(packet), [packet]);
  const layers = useMemo(() => dissect(bytes, start), [bytes, start]);
  const all = useMemo(() => layers.flatMap((l) => l.fields), [layers]);
  const [now, setNow] = useState(find);
  const f = all.find((x) => x.id === now);
  const inBit = (i: number) => all.filter((x) => spanOf(x).includes(i));
  // Several fields can share a byte: tapping it again goes to the next.
  const tap = (i: number) => { const here = inBit(i); if (here.length) setNow(here[(here.findIndex((x) => x.id === now) + 1) % here.length]!.id); };
  return (
    <>
      <Bytes bytes={bytes} layers={layers} on={new Set(f ? spanOf(f) : [])} onTap={tap} />
      <p className="small field-now" role="status">{f ? <><b>{f.name}</b>: <code className="source">{f.value}</code></> : <span className="muted">Tap a byte to see what it belongs to.</span>}</p>
      <Fields layers={layers} now={now} onPick={setNow} />
    </>
  );
}
