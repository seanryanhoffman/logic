import type { ForwardCard, LessonBlock, MishapCard, PacketCard, ProtocolCard, RoundsCard, TalkCard, WindowCard } from '../engine/types';
import type { Judged } from '../meta/cards';
import { bytesOf, ip4, ip6, prefix, sayPrefix } from './bytes';
import { resolve } from './names';
import { dissect, fieldOf, makePacket, spanOf, type Field, type Made } from './packet';
import { check, readProtocol, startOf, step, type Finding, type ProtocolError, type Side, type Step, type World, type Protocol } from './protocol';
import { FAR, lookup, nodesOf, politics, readDeals, readLinks, rounds, shortest, type Tables } from './routes';
import { readTalk } from './talk';
import { windows } from './window';

// Grading for the cards of Course 17. Everything is worked out from what the card gives.

export const packetBytes = (p: Made | string): number[] => (typeof p === 'string' ? bytesOf(p) : makePacket(p));
export const layersOf = (c: Pick<PacketCard, 'packet' | 'start'>) => dissect(packetBytes(c.packet), c.start ?? 'ethernet');
export function askedField(card: Pick<PacketCard, 'packet' | 'start' | 'field'>): Field {
  const f = fieldOf(layersOf(card), card.field);
  if (!f) throw new Error(`the packet has no field ${card.field}`);
  return f;
}
const plain = (s: string) => s.trim().toLowerCase().replace(/[\s,+]+/g, ' ').replace(/\.$/, '');
export function sameValue(f: Field, typed: string): boolean {
  const t = plain(typed);
  if (!t) return false;
  if ([f.value, ...(f.also ?? [])].some((v) => plain(v) === t)) return true;
  // 0x0f is 15 and 0xf; 2001:db8::1 has many ways of writing it.
  const a = ip6(t), b = ip6(f.value);
  if (a && b) return a.join() === b.join();
  const n = (s: string) => (/^0x[0-9a-f]+$/.test(s) || /^\d+$/.test(s) ? Number(s) : NaN);
  return [f.value, ...(f.also ?? [])].some((v) => n(plain(v)) === n(t));
}
export function judgePacket(card: PacketCard, answer: string | readonly number[]): Judged {
  const f = askedField(card);
  if (typeof answer === 'string') {
    if (!answer.trim()) return { ok: null, says: 'Type what’s in the field.' };
    return sameValue(f, answer) ? { ok: true } : { ok: false, says: 'That isn’t what stands there.' };
  }
  const want = spanOf(f), got = [...answer].sort((a, b) => a - b);
  if (!got.length) return { ok: null, says: 'Tap the bytes.' };
  if (got.join() === want.join()) return { ok: true };
  const n = got.filter((x) => want.includes(x)).length;
  return { ok: false, says: n === 0 ? 'It’s somewhere else.' : n === got.length ? 'That’s only a part of it.' : n === want.length ? 'That’s more than belongs to it.' : 'Only some of these belong to it.' };
}
export function packetErrors(card: PacketCard): string[] {
  const e: string[] = [];
  if (card.ask !== 'tap' && card.ask !== 'say') e.push('ask must be tap or say');
  for (const l of layersOf(card)) if (l.wrong) e.push(`${l.name}: ${l.wrong}`);
  const f = askedField(card);
  if (card.ask === 'tap' && f.bits % 8) e.push('a field that’s smaller than a byte can’t be tapped');
  if (card.ask === 'tap' && card.help) e.push('with the names shown there’s nothing to find');
  return e;
}

export function judgeForward(card: ForwardCard, line: number | null): Judged {
  const want = lookup(card.routes, card.address);
  if (line === want) return { ok: true };
  if (line === null) return { ok: false, says: 'One of the lines does fit.' };
  const p = prefix(card.routes[line]!.to)!;
  return { ok: false, says: lookup([card.routes[line]!], card.address) === null ? `${card.address} isn’t in ${sayPrefix(p)}.` : 'This line fits, but another one fits more closely.' };
}
export function routeErrors(routes: ForwardCard['routes'], address?: string): string[] {
  const e: string[] = [];
  if (!routes?.length) return ['needs a table'];
  for (const r of routes) {
    const p = prefix(r.to);
    if (!p) e.push(`${r.to} isn’t a prefix`);
    else if (r.to !== 'default' && r.to.replace(/\/32$/, '') !== sayPrefix(p).replace(/\/32$/, '')) e.push(`${r.to} should be written ${sayPrefix(p)}`);
    if (r.via && ip4(r.via) === null) e.push(`${r.via} isn’t an address`);
    if (!r.via && !r.dev) e.push(`${r.to} leads nowhere`);
  }
  if (new Set(routes.map((r) => r.to)).size !== routes.length) e.push('two lines are for the same prefix');
  if (address !== undefined && ip4(address) === null) e.push(`${address} isn’t an address`);
  return e;
}
export const forwardProblems = (card: ForwardCard): string[] => routeErrors(card.routes, card.address);

/** What a rounds card wants, and the tables it shows before that. */
export function roundsAnswer(card: Pick<RoundsCard, 'links' | 'telling' | 'round' | 'map' | 'cells'>): { cost: number; via: string | null }[] {
  const l = readLinks(card.links);
  const cell = (c: string) => { const [a, b] = c.split('.'); if (!nodesOf(l).includes(a!) || !nodesOf(l).includes(b!) || a === b) throw new Error(`there’s no entry ${c}`); return [a!, b!] as const; };
  if (card.map) {
    const far = shortest(l, card.map);
    return card.cells.map((c) => { const [a, b] = cell(c); if (a !== card.map) throw new Error(`${c} isn’t about ${card.map}`); const f = far.find((x) => x.node === b); return { cost: f?.cost ?? FAR, via: f?.via ?? null }; });
  }
  const t = rounds(l, card.round!, card.telling).at(-1)!;
  return card.cells.map((c) => { const [a, b] = cell(c); return t[a]![b]!; });
}
export function judgeRounds(card: RoundsCard, typed: readonly string[]): Judged {
  const want = roundsAnswer(card);
  if (typed.some((x) => !x.trim())) return { ok: null, says: 'Fill in every box.' };
  const n = typed.map((x) => (/^(-|—|∞|none|far)$/i.test(x.trim()) ? FAR : Number(x)));
  if (n.some(Number.isNaN)) return { ok: null, says: `Type numbers, or ${FAR} for “no way there”.` };
  const bad = card.cells.filter((_, i) => n[i] !== want[i]!.cost);
  if (!bad.length) return { ok: true };
  const [a, b] = bad[0]!.split('.');
  return { ok: false, says: `${bad.length === 1 ? 'One entry isn’t' : `${bad.length} entries aren’t`} right yet, such as ${a}’s way to ${b}.` };
}
export function roundsErrors(card: RoundsCard): string[] {
  const e: string[] = [];
  if (!card.cells?.length) return ['asks about nothing'];
  if ((card.map === undefined) === (card.round === undefined)) return ['needs either a round or map'];
  if (card.round !== undefined && card.round < 1) e.push('the round must be 1 or later');
  roundsAnswer(card);
  if (card.telling?.cut && !readLinks(card.links).some(([a, b]) => card.telling!.cut!.line.includes(a) && card.telling!.cut!.line.includes(b))) e.push('the line that breaks isn’t there');
  return e;
}
export const tablesBefore = (card: Pick<RoundsCard, 'links' | 'telling' | 'round'>): Tables => rounds(readLinks(card.links), card.round! - 1, card.telling).at(-1)!;

const askTalk = (a: string) => { const m = /^(\d+)\.(seq|ack|size)$/.exec(a); if (!m) throw new Error(`${a} isn’t a number in the conversation`); return { line: Number(m[1]), what: m[2] as 'seq' | 'ack' | 'size' }; };
export function talkAnswer(card: Pick<TalkCard, 'script' | 'ask'>): number[] {
  const { segments } = readTalk(card.script);
  return card.ask.map((a) => { const { line, what } = askTalk(a); const v = segments[line - 1]?.[what]; if (v === undefined || v === null) throw new Error(`${a} doesn’t stand in the conversation`); return v; });
}
export function judgeTalk(card: TalkCard, typed: readonly string[]): Judged {
  const want = talkAnswer(card);
  if (typed.some((x) => !/^\s*\d+\s*$/.test(x))) return { ok: null, says: 'Fill in a number in every box.' };
  const bad = want.findIndex((w, i) => w !== Number(typed[i]));
  if (bad < 0) return { ok: true };
  const { line, what } = askTalk(card.ask[bad]!);
  return { ok: false, says: `Look again at line ${line}: ${what === 'seq' ? 'the number of its first byte' : what === 'ack' ? 'the byte that’s expected next' : 'how many bytes it carries'}.` };
}
export const talkErrors = (card: TalkCard): string[] => (card.ask?.length ? (talkAnswer(card), []) : ['asks about nothing']);

// ---------- protocols ----------

export const ITEMS = 3;
/** Did it get to what a mishap card wants? */
export function mishapNow(card: Pick<MishapCard, 'aim' | 'line' | 'items' | 'protocol'>, p: Protocol, w: World, last: Step | null): boolean {
  if (card.aim === 'stuck') return checkFrom(p, card, w);
  const wrong = last?.wrong;
  return !!wrong && (card.aim === 'twice' ? /second time/.test(wrong) : /never was/.test(wrong));
}
function checkFrom(p: Protocol, card: Pick<MishapCard, 'line' | 'items'>, w: World): boolean {
  const f = check(p, card.line, card.items ?? ITEMS, w, 'stuck');
  // Stuck means that from here nothing helps: the very first situation is already hopeless.
  return !!f.stuck && f.trace!.length === 0;
}
/** A shortest way to what the card asks for. */
export function mishapWay(card: Pick<MishapCard, 'protocol' | 'line' | 'items' | 'aim'>): Step[] | null {
  const { protocol: p } = readProtocol(card.protocol.join('\n'));
  const f = check(p, card.line, card.items ?? ITEMS, undefined, card.aim);
  return f.ok ? null : f.trace ?? null;
}
export function protocolErrors(lines: readonly string[]): string[] { return readProtocol(lines.join('\n')).errors.map((e) => `line ${e.line}: ${e.message}`); }
export function mishapErrors(card: MishapCard): string[] {
  const e = protocolErrors(card.protocol ?? []);
  if (e.length) return e;
  const way = mishapWay(card);
  return way?.length ? [] : ['this can’t happen'];
}
export interface JudgedProtocol { verdict: Judged; errors: ProtocolError[]; found?: Finding }
const sideText = (lines: readonly string[], side: Side) => { let on = false; return lines.filter((l) => { const h = /^\s*(sender|receiver):?\s*$/i.exec(l); if (h) on = h[1]!.toLowerCase() === side; return on; }); };
export const fullProtocol = (card: Pick<ProtocolCard, 'given' | 'start' | 'solution'>, text: string) => (card.given ? `${sideText(card.solution, card.given).join('\n')}\n${text}` : text);
/** What the learner gets to write in. */
export const ownPart = (card: Pick<ProtocolCard, 'given'>, lines: readonly string[]) => (card.given ? sideText(lines, card.given === 'sender' ? 'receiver' : 'sender') : [...lines]).join('\n').trimEnd();
export const givenPart = (card: Pick<ProtocolCard, 'given' | 'solution'>) => (card.given ? sideText(card.solution, card.given).join('\n').trimEnd() : null);
export function judgeProtocol(card: ProtocolCard, text: string): JudgedProtocol {
  const before = card.given ? sideText(card.solution, card.given).length : 0;
  const { protocol, errors } = readProtocol(fullProtocol(card, text));
  if (card.given) {
    const own = readProtocol(text).protocol[card.given];
    if (own.length) return { verdict: { ok: null, says: `The ${card.given} is given. Write only the ${card.given === 'sender' ? 'receiver' : 'sender'}.` }, errors: [] };
  }
  if (errors.length) return { verdict: { ok: null, says: '' }, errors: errors.map((e) => ({ ...e, line: Math.max(1, e.line - before) })) };
  const extra = card.messages && [...protocol.sender, ...protocol.receiver].flatMap((r) => [...r.sends, ...(r.msg ? [r.msg] : [])]).find((m) => !card.messages!.includes(m));
  if (extra) return { verdict: { ok: null, says: `Only these messages are allowed: ${card.messages!.map((m) => `\`${m}\``).join(', ')}. You use \`${extra}\`.` }, errors: [] };
  const other = card.clock === 'sender' ? 'receiver' : 'sender';
  if (card.clock && protocol[other].some((r) => r.on === 'late')) return { verdict: { ok: false, says: `Here only the ${card.clock} has a clock, but the ${other} uses \`late\`.` }, errors: [] };
  const found = check(protocol, card.line, card.items ?? ITEMS);
  return { verdict: found.ok ? { ok: true } : { ok: false, says: found.says! }, errors: [], found };
}
export function protocolCardErrors(card: ProtocolCard): string[] {
  const e: string[] = [];
  const own = judgeProtocol(card, ownPart(card, card.solution));
  if (!own.verdict.ok) e.push(`the solution fails: ${own.errors[0]?.message ?? (own.verdict.ok === false ? own.verdict.says : own.verdict.says)}`);
  if (judgeProtocol(card, ownPart(card, card.start)).verdict.ok) e.push('the start is already right');
  (card.others ?? []).forEach((o, i) => {
    const j = judgeProtocol(card, ownPart(card, o));
    if (j.verdict.ok !== false) e.push(`the wrong protocol ${i + 1} ${j.verdict.ok ? 'passes' : `can’t be read: ${j.errors[0]?.message ?? j.verdict.says}`}`);
  });
  return e;
}
export { startOf, step };

export const windowsOf = (card: Pick<WindowCard, 'rounds' | 'limit' | 'trouble' | 'style'>) => windows(card.rounds, card.limit, card.trouble ?? [], card.style);
export function judgeWindow(card: WindowCard, typed: readonly string[]): Judged {
  const w = windowsOf(card);
  if (typed.some((x) => !/^\s*\d+\s*$/.test(x))) return { ok: null, says: 'Fill in a number in every box.' };
  const bad = card.ask.find((k, i) => w[k - 1]!.window !== Number(typed[i]));
  if (bad === undefined) return { ok: true };
  const before = w[bad - 2], t = card.trouble?.find((x) => x.round === bad - 1);
  return { ok: false, says: `Look again at round ${bad}${t ? ', right after the trouble' : before ? `. Before it the window is ${card.ask.includes(bad - 1) ? 'what you have in the box before' : before.window}` : ''}.` };
}
export function windowErrors(card: WindowCard): string[] {
  if (!card.ask?.length || card.ask.some((k) => k < 1 || k > card.rounds)) return ['asks about a round that isn’t there'];
  return (card.trouble ?? []).some((t) => t.round < 1 || t.round > card.rounds) ? ['the trouble isn’t in one of the rounds'] : [];
}

/** What's wrong with a lesson block of Course 17. */
type Keys = 'packet' | 'routes' | 'links' | 'deals' | 'talk' | 'protocol' | 'windows' | 'sharing' | 'zones';
type OneOf<K> = K extends string ? Extract<LessonBlock, Record<K, unknown>> : never;
export type NetBlock = OneOf<Keys>;
export const isNetBlock = (b: LessonBlock): b is NetBlock => typeof b === 'object' && ['packet', 'routes', 'links', 'deals', 'talk', 'protocol', 'windows', 'sharing', 'zones'].some((k) => k in b);
export function netBlockErrors(b: NetBlock): string[] {
  if ('packet' in b) return [...layersOf(b).flatMap((l) => (l.wrong ? [`${l.name}: ${l.wrong}`] : [])), ...(b.find ? (askedField({ ...b, field: b.find }), []) : [])];
  if ('routes' in b) return routeErrors(b.routes, b.address);
  if ('links' in b) { const n = nodesOf(readLinks(b.links)); return b.map && !n.includes(b.map) ? [`there’s no router ${b.map}`] : []; }
  if ('deals' in b) return b.home in politics(readDeals(b.deals), b.home) ? [] : [`there’s no network ${b.home}`];
  if ('talk' in b) { const n = readTalk(b.talk).segments.length; return Object.keys(b.says ?? {}).filter((k) => Number(k) > n).map((k) => `there’s no line ${k} to talk about`); }
  if ('protocol' in b) return protocolErrors(b.protocol);
  if ('zones' in b) { resolve(b.zones, b.name, b.type, b.remembered); return []; }
  return [];
}
