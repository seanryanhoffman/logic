import { useMemo, useState } from 'react';
import { ip4 } from '../../net/bytes';
import { decide, idle, readWall, sayPacket, type Names, type Packet, type WallError } from '../../sec/wall';
import { CodeEditor } from '../prolog/CodeEditor';
import { Rich } from '../study/Rich';

export const Places = ({ names }: { names: Names }) => <table className="routes"><tbody>{Object.entries(names).map(([n, a]) => <tr key={n}><td>{n}</td><td>{a}</td></tr>)}<tr><td>internet</td><td>everything else</td></tr></tbody></table>;
export function WallErrors({ errors, text }: { errors: readonly WallError[]; text: string }) {
  const lines = text.split('\n');
  return <ul className="hint" role="status" data-testid="wall-errors">{errors.slice(0, 3).map((e, i) => <li key={i}>Line {e.line} (<code className="source">{lines[e.line - 1]?.trim()}</code>): <Rich text={e.message} /></li>)}</ul>;
}
/** `web`, `office` (some computer in it) or an address. */
const somewhere = (w: string, names: Names): number | null => { const a = w === 'internet' ? '203.0.113.9' : names[w] ?? w; const n = ip4(a.split('/')[0]!); return n === null ? null : a.includes('/') && !a.endsWith('/32') ? n + 7 : n; };
export function LessonWall({ text: first, names, ask, lab, onText }: { text: string; names: Names; ask?: string; lab?: boolean; onText?: (t: string) => void }) {
  const [text, setText] = useState(first);
  const [open, setOpen] = useState(!!lab);
  const [a0 = 'internet', b0 = Object.keys(names)[0]!, c0 = 'tcp', d0 = '443'] = (ask ?? '').split(/\s+/).filter(Boolean);
  const [from, setFrom] = useState(a0), [to, setTo] = useState(b0), [proto, setProto] = useState(c0 as Packet['proto']), [port, setPort] = useState(d0), [answer, setAnswer] = useState(false);
  const { wall, errors } = useMemo(() => readWall(text, names), [text, names]);
  const useless = useMemo(() => (errors.length ? [] : idle(wall, names)), [wall, errors, names]);
  const x = somewhere(from, names), y = somewhere(to, names);
  const packet: Packet | null = x === null || y === null || !/^\d+$/.test(port) ? null : { proto, from: x, to: y, port: proto === 'ping' ? 0 : Number(port), answer };
  const d = packet && !errors.length ? decide(wall, packet) : null;
  const places = [...Object.keys(names), 'internet'];
  return (
    <>
      <Places names={names} />
      {open ? <CodeEditor lang="wall" label="The rules" testId="wall-input" value={text} minRows={5} onChange={(v) => { setText(v); onText?.(v); }} /> : (
        <><ol className="wall-rules">{text.split('\n').map((l, i) => <li key={i} className={d && (d.by ? d.by.line === i + 1 : /^otherwise/.test(l)) ? 'on' : ''}><code className="source">{l}</code></li>)}</ol><button type="button" className="link small" onClick={() => setOpen(true)}>Change them</button></>
      )}
      {errors.length > 0 && <WallErrors errors={errors} text={text} />}
      {useless.length > 0 && <p className="muted small">Line {useless.map((r) => r.line).join(' and line ')} never decides anything: the lines above always come first.</p>}
      <p className="label">Try a packet</p>
      <div className="packet-try">
        <select aria-label="Kind" value={proto} onChange={(e) => setProto(e.target.value as Packet['proto'])}>{['tcp', 'udp', 'ping'].map((p) => <option key={p}>{p}</option>)}</select>
        <label>from <select value={from} onChange={(e) => setFrom(e.target.value)}>{places.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label>to <select value={to} onChange={(e) => setTo(e.target.value)}>{places.map((p) => <option key={p}>{p}</option>)}</select></label>
        {proto !== 'ping' && <label>port <input className="source" inputMode="numeric" value={port} onChange={(e) => setPort(e.target.value)} /></label>}
        <label><input type="checkbox" checked={answer} onChange={(e) => setAnswer(e.target.checked)} /> an answer</label>
      </div>
      {d && packet && <p role="status" data-testid="verdict"><Rich text={sayPacket(packet, names).replace(/^./, (c) => c.toUpperCase())} />: <b className={d.allow ? 'good' : 'error'}>{d.allow ? 'gets through' : 'is stopped'}</b> <span className="muted">({d.by ? `line ${d.by.line}` : 'no rule fits, so the last word counts'})</span></p>}
    </>
  );
}
