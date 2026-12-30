import { useState } from 'react';
import { hexOf } from '../../net/bytes';
import { makePacket, type Made } from '../../net/packet';
import { readLinks } from '../../net/routes';
import type { Style, Trouble } from '../../net/window';
import { LessonProtocol } from './Protocol';
import { PacketView } from './Packet';
import { SharingChart, WindowChart } from './Sharing';
import { LessonLinks } from './Ways';

type Side = 'packet' | 'protocol' | 'ways' | 'line';
export interface NetDraft { side: Side; packet: string; protocol: string; links: string }

const eth = { dst: '02:00:00:00:00:02', src: '02:00:00:00:00:01' };
const ip = { src: '10.0.0.1', dst: '10.0.0.2' };
const PACKETS: [string, Made][] = [
  ['A name looked up', { eth, ip, udp: { src: 40001, dst: 53 }, dns: { id: 7, question: 'www.example' } }],
  ['The answer', { eth: { dst: eth.src, src: eth.dst }, ip: { src: ip.dst, dst: ip.src }, udp: { src: 53, dst: 40001 }, dns: { id: 7, question: 'www.example', answers: [{ name: 'www.example', type: 'A', ttl: 300, data: '10.0.1.80' }] } }],
  ['Who has this address?', { eth: { dst: 'ff:ff:ff:ff:ff:ff', src: eth.src }, arp: { op: 1, sha: eth.src, spa: ip.src, tpa: ip.dst } }],
  ['Ping', { eth, ip, icmp: { type: 8, id: 1, seq: 1 }, data: 'abcdefgh' }],
  ['Opening a connection', { eth, ip: { ...ip, df: true }, tcp: { src: 40001, dst: 80, seq: 1000, flags: 'SYN', mss: 1460 } }],
  ['Asking for a page', { eth, ip: { ...ip, df: true }, tcp: { src: 40001, dst: 80, seq: 1001, ack: 5001, flags: 'PSH ACK' }, data: 'GET / HTTP/1.1\r\nHost: www.example\r\n\r\n' }],
  ['IPv6', { eth, ip: { src: '2001:db8::1', dst: '2001:db8::2' }, icmp: { type: 128, id: 1, seq: 1 }, data: 'abcd' }],
];
const RECEIVER = `receiver
want0: got d0 -> deliver -> send a0 -> want1
want0: got d1 -> send a1 -> want0
want1: got d1 -> deliver -> send a1 -> want0
want1: got d0 -> send a0 -> want1`;
const PROTOCOLS: [string, string][] = [
  ['Numbers 0 and 1', `sender
ready0: next -> send d0 -> wait0
wait0: got a0 -> ready1
wait0: late -> send d0 -> wait0
ready1: next -> send d1 -> wait1
wait1: got a1 -> ready0
wait1: late -> send d1 -> wait1

${RECEIVER}`],
  ['Send and hope', 'sender\nready: next -> send d -> ready\n\nreceiver\nwant: got d -> deliver -> want'],
  ['Wait for an answer', 'sender\nready: next -> send d -> wait\nwait: got a -> ready\nwait: late -> send d -> wait\n\nreceiver\nwant: got d -> deliver -> send a -> want'],
];
const LINKS: [string, string][] = [['Five routers', 'A-B 1, B-C 2, C-D 1, A-D 7, B-E 6, D-E 1'], ['A chain', 'A-B, B-C, C-D'], ['A ring', 'A-B, B-C, C-D, D-E, E-F, F-A']];
const START: NetDraft = { side: 'packet', packet: hexOf(makePacket(PACKETS[0]![1])), protocol: PROTOCOLS[0]![1], links: LINKS[0]![1] };

const Examples = <T,>({ all, onPick }: { all: readonly (readonly [string, T])[]; onPick: (x: T) => void }) => <>Examples: {all.map(([name, x], i) => <span key={name}>{i > 0 && ', '}<button type="button" className="link small" onClick={() => onPick(x)}>{name}</button></span>)}.</>;
/** A capture as tcpdump -x prints it, or plain bytes: what isn't part of the bytes is left out. */
export function cleanHex(text: string): string | null {
  const t = text.split('\n').map((l) => l.replace(/^\s*0x[0-9a-f]+:/i, '')).join(' ').replace(/[\s:,-]|0x/gi, '');
  return t && /^[0-9a-f]+$/i.test(t) && t.length % 2 === 0 ? t : null;
}

function Ways({ text, onText }: { text: string; onText: (t: string) => void }) {
  const [from, setFrom] = useState('');
  let wrong = '';
  try { readLinks(text); } catch (e) { wrong = (e as Error).message; }
  return (
    <>
      <p className="muted small">Write the lines between routers and what each costs. <Examples all={LINKS} onPick={onText} /></p>
      <label className="field">Lines<input className="source wide" data-testid="links-input" value={text} onChange={(e) => onText(e.target.value)} autoCorrect="off" spellCheck={false} /></label>
      <label className="field">Shortest ways from (leave empty to watch them tell each other)<input className="source" value={from} onChange={(e) => setFrom(e.target.value.trim())} autoCapitalize="characters" autoCorrect="off" /></label>
      {wrong ? <p className="hint">{wrong}</p> : <LessonLinks key={`${text}|${from}`} links={text} rounds={12} map={new RegExp(`\\b${from}\\b`).test(text) && /^\w+$/.test(from) ? from : undefined} />}
    </>
  );
}
function Line() {
  const [limit, setLimit] = useState(16);
  const [trouble, setTrouble] = useState<Trouble[]>([{ round: 8, what: 'missing' }, { round: 15, what: 'silence' }]);
  const [style, setStyle] = useState<Style>('reno');
  const [back, setBack] = useState<'half' | 'one less'>('half');
  return (
    <>
      <p className="label">One sender</p>
      <label className="field">Doubles up to {limit}<input type="range" min={2} max={32} value={limit} onChange={(e) => setLimit(Number(e.target.value))} /></label>
      <WindowChart rounds={20} limit={limit} trouble={trouble} styles={[style]} />
      <div className="actions">
        <button type="button" onClick={() => setTrouble([...trouble, { round: 1 + Math.floor(Math.random() * 19), what: Math.random() < 0.7 ? 'missing' as const : 'silence' as const }].filter((t, i, a) => a.findIndex((x) => x.round === t.round) === i).sort((a, b) => a.round - b.round))}>Lose another</button>
        <button type="button" disabled={!trouble.length} onClick={() => setTrouble([])}>Lose nothing</button>
        <button type="button" onClick={() => setStyle(style === 'reno' ? 'tahoe' : 'reno')}>{style === 'reno' ? 'Go back to one each time' : 'Halve instead'}</button>
      </div>
      <p className="label">Two senders on one line</p>
      <SharingChart key={back} from={[2, 14]} room={20} turns={60} back={back} />
      <div className="actions"><button type="button" onClick={() => setBack(back === 'half' ? 'one less' : 'half')}>{back === 'half' ? 'Try it with one less instead of half' : 'Halve again'}</button></div>
    </>
  );
}

/** The Lab's side for Course 17. */
export function NetLab({ value, onChange }: { value: NetDraft | null; onChange: (d: NetDraft) => void }) {
  const d = value ?? START;
  const set = (patch: Partial<NetDraft>) => onChange({ ...d, ...patch });
  const [n, setN] = useState(0);
  const hex = cleanHex(d.packet);
  return (
    <section className="panel" aria-label="Network">
      <div className="tabs" role="tablist" aria-label="Parts">{([['packet', 'Packet'], ['protocol', 'Protocol'], ['ways', 'Ways'], ['line', 'Sharing']] as const).map(([s, name]) => <button key={s} type="button" role="tab" aria-selected={d.side === s} className={d.side === s ? 'on' : ''} onClick={() => set({ side: s })}>{name}</button>)}</div>
      {d.side === 'packet' ? (
        <>
          <p className="muted small">Paste the bytes of a packet, as <code>tcpdump -xx</code> prints them. <Examples all={PACKETS} onPick={(m) => set({ packet: hexOf(makePacket(m)) })} /></p>
          <div className="logic-input"><textarea className="source wrap" data-testid="hex-input" aria-label="Bytes" rows={5} value={d.packet} onChange={(e) => set({ packet: e.target.value })} autoCapitalize="none" autoCorrect="off" spellCheck={false} /></div>
          {hex ? <PacketView key={hex} packet={hex} start={/^[46]/.test(hex) && !/^.{24}(0800|0806|86dd)/i.test(hex) ? 'ip' : 'ethernet'} /> : <p className="hint">These aren’t whole bytes: each needs two signs from 0 to 9 and a to f.</p>}
        </>
      ) : d.side === 'protocol' ? (
        <>
          <p className="muted small">Write what each side does, choose what the line does to messages, and the app goes through everything that can happen. <Examples all={PROTOCOLS} onPick={(protocol) => { set({ protocol }); setN(n + 1); }} /></p>
          <LessonProtocol key={n} lab text={d.protocol} onText={(protocol) => set({ protocol })} line={{ lose: true }} />
        </>
      ) : d.side === 'ways' ? <Ways text={d.links} onText={(links) => set({ links })} /> : <Line />}
      <p className="muted small">A practice internet of several computers is on the Linux tab: <code>lab</code> says how to make one.</p>
    </section>
  );
}
