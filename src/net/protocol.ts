// Protocols as two small machines that send each other messages over a line that can lose them, double them or bring
// them in another order (Course 17). Whether a protocol is right isn't tried out but decided: `check` goes through
// everything that can happen with a few items to send.
//
//   sender
//   ready:  next -> send d0 -> wait0       there's something new to send
//   wait0:  got a0 -> ready1               a message came
//   wait0:  late -> send d0 -> wait0       nothing came for a while
//   receiver
//   want0:  got d0 -> deliver -> send a0 -> want1
//
// A line is a state, what happens, what's done about it, and the state after it. The first state named on each side is
// where it begins. A message that no line expects is thrown away. What the sender sends carries the item it's busy
// with; `deliver` hands over the item in the message that just came.

export type Side = 'sender' | 'receiver';
export interface Rule { state: string; on: 'next' | 'late' | 'got'; msg?: string; sends: string[]; deliver: boolean; to: string; line: number }
export interface Protocol { sender: Rule[]; receiver: Rule[] }
export interface ProtocolError { line: number; message: string }

const NAME = /^[a-z][a-z0-9_]*$/i;
/** A message may have several words, and words may have an apostrophe, as in Lojban. */
const WORDS = /^[a-z][a-z0-9_']*(?: [a-z][a-z0-9_']*)*$/i, OURS = /\b(?:next|late|got|send|deliver)\b/;
const message = (w: string[]) => { const m = w.slice(1).join(' '); return WORDS.test(m) && !OURS.test(m) ? m : null; };
export function readProtocol(text: string): { protocol: Protocol; errors: ProtocolError[] } {
  const protocol: Protocol = { sender: [], receiver: [] };
  const errors: ProtocolError[] = [];
  let side: Side | null = null;
  text.split('\n').forEach((raw, i) => {
    const line = i + 1;
    const t = raw.replace(/#.*/, '').replace(/[’‘]/g, "'").trim();
    if (!t) return;
    const bad = (message: string) => { errors.push({ line, message }); };
    const head = /^(sender|receiver):?$/i.exec(t);
    if (head) { side = head[1]!.toLowerCase() as Side; return; }
    if (!side) return bad('Begin with a line that says `sender` or `receiver`.');
    const colon = t.indexOf(':');
    if (colon < 0) return bad('After the state a colon is missing, as in `wait: late -> send d -> wait`.');
    const state = t.slice(0, colon).trim();
    if (!NAME.test(state)) return bad(`\`${state}\` can’t be the name of a state. Take letters and digits, such as \`wait0\`.`);
    const parts = t.slice(colon + 1).split(/->|→/).map((x) => x.trim());
    if (parts.length < 2) return bad('An arrow is missing. A line says what happens, what’s done, and the state after it: `next -> send d -> wait`.');
    if (parts.some((x) => !x)) return bad('Between two arrows, or behind the last one, something is missing.');
    const event = parts[0]!.split(/\s+/);
    const rule: Rule = { state, on: 'got', sends: [], deliver: false, to: parts.at(-1)!, line };
    if (event[0] === 'got') {
      const m = message(event);
      if (!m) return bad('After `got` one message should stand, as in `got a0`.');
      rule.msg = m;
    } else if (event.length === 1 && (event[0] === 'next' || event[0] === 'late')) rule.on = event[0];
    else return bad(`\`${parts[0]}\` isn’t something that can happen. There are \`next\`, \`late\` and \`got\` with a message.`);
    if (rule.on === 'next' && side === 'receiver') return bad('`next` means that there’s something new to send. Only the sender has that.');
    for (const act of parts.slice(1, -1)) {
      const w = act.split(/\s+/);
      const m = w[0] === 'send' ? message(w) : null;
      if (m) rule.sends.push(m);
      else if (act === 'deliver') {
        if (side === 'sender') return bad('Only the receiver can `deliver`.');
        if (rule.on !== 'got') return bad('`deliver` hands over what’s in a message, so it needs a `got`.');
        if (rule.deliver) return bad('This line delivers twice.');
        rule.deliver = true;
      } else return bad(`\`${act}\` isn’t something to do. There are \`send\` with a message, and \`deliver\`.`);
    }
    if (rule.sends.length > 2) return bad('One line can send at most two messages.');
    if (!NAME.test(rule.to)) return bad(`At the end the state should stand that comes next, not \`${rule.to}\`.`);
    if (protocol[side].some((r) => r.state === state && r.on === rule.on && r.msg === rule.msg)) return bad(`There’s already a line for \`${parts[0]}\` in the state \`${state}\`.`);
    protocol[side].push(rule);
  });
  for (const s of ['sender', 'receiver'] as const) {
    if (!protocol[s].length) { if (!errors.length) errors.push({ line: 1, message: `The ${s} has no lines.` }); continue; }
    const states = new Set(protocol[s].map((r) => r.state));
    for (const r of protocol[s]) if (!states.has(r.to)) errors.push({ line: r.line, message: `The state \`${r.to}\` has no line of its own, so nothing would ever happen there.` });
  }
  if (!errors.length) {
    if (!protocol.sender.some((r) => r.on === 'next')) errors.push({ line: protocol.sender[0]!.line, message: 'The sender never takes anything to send. It needs a line with `next`.' });
    if (!protocol.receiver.some((r) => r.deliver)) errors.push({ line: protocol.receiver[0]!.line, message: 'The receiver never delivers anything.' });
  }
  return { protocol, errors: errors.sort((a, b) => a.line - b.line) };
}

// ---------- what can happen ----------

/** What the line may do to messages. */
export interface Line { lose?: boolean; twice?: boolean; order?: boolean; /** `late` only comes when nothing is on the way any more. */ patient?: boolean }
export interface Msg { name: string; item: number }
export interface World {
  sender: string; receiver: string;
  /** What the sender is busy with (0: nothing yet), and how many it was given. */
  item: number;
  /** How many were delivered. */
  done: number;
  /** On the way to the receiver, and back. The oldest stands first. */
  there: readonly Msg[]; back: readonly Msg[];
}
export type Move =
  | { do: 'next' } | { do: 'late'; side: Side }
  /** The message at this place on the way to `to` arrives, gets lost or is doubled. */
  | { do: 'arrive' | 'lose' | 'twice'; to: Side; at: number };
export interface Step { move: Move; world: World; /** What a move meant, for the drawing. */ msg?: Msg; sent: Msg[]; from: Side | null; delivered?: number; ignored?: boolean; wrong?: string }

const FULL = 3;
export const startOf = (p: Protocol): World => ({ sender: p.sender[0]!.state, receiver: p.receiver[0]!.state, item: 0, done: 0, there: [], back: [] });
const ruleFor = (p: Protocol, side: Side, state: string, on: Rule['on'], msg?: string) => p[side].find((r) => r.state === state && r.on === on && r.msg === msg);
const way = (to: Side) => (to === 'receiver' ? 'there' : 'back');

/** All that can happen now. */
export function movesOf(p: Protocol, line: Line, items: number, w: World): Move[] {
  const out: Move[] = [];
  const room = (side: Side, r: Rule) => !r.sends.length || w[way(side === 'sender' ? 'receiver' : 'sender')].length + r.sends.length <= FULL;
  for (const to of ['receiver', 'sender'] as const) {
    const q = w[way(to)];
    q.forEach((m, at) => {
      const first = q.findIndex((x) => x.name === m.name && x.item === m.item) === at;
      const r = ruleFor(p, to, w[to], 'got', m.name);
      if ((line.order ? first : at === 0) && (!r || room(to, r))) out.push({ do: 'arrive', to, at });
      if (line.lose && first) out.push({ do: 'lose', to, at });
      if (line.twice && first && q.length < FULL) out.push({ do: 'twice', to, at });
    });
  }
  const n = ruleFor(p, 'sender', w.sender, 'next');
  if (n && w.item < items && room('sender', n)) out.push({ do: 'next' });
  for (const side of ['sender', 'receiver'] as const) {
    const r = ruleFor(p, side, w[side], 'late');
    if (r && room(side, r) && !(line.patient && (w.there.length || w.back.length))) out.push({ do: 'late', side });
  }
  return out;
}

export function step(p: Protocol, w: World, move: Move): Step {
  if (move.do === 'lose' || move.do === 'twice') {
    const k = way(move.to), q = w[k], m = q[move.at]!;
    return { move, world: { ...w, [k]: move.do === 'lose' ? q.filter((_, i) => i !== move.at) : [...q.slice(0, move.at + 1), ...q.slice(move.at)] }, msg: m, sent: [], from: null };
  }
  const side: Side = move.do === 'next' ? 'sender' : move.do === 'late' ? move.side : move.to;
  let msg: Msg | undefined, now: World = w;
  if (move.do === 'arrive') { const k = way(side); msg = w[k][move.at]!; now = { ...w, [k]: w[k].filter((_, i) => i !== move.at) }; }
  const r = ruleFor(p, side, w[side], move.do === 'arrive' ? 'got' : move.do, msg?.name);
  if (!r) return { move, world: now, msg, sent: [], from: side, ignored: true };
  if (move.do === 'next') now = { ...now, item: now.item + 1 };
  const sent = r.sends.map((name) => ({ name, item: side === 'sender' ? now.item : 0 }));
  const k = way(side === 'sender' ? 'receiver' : 'sender');
  now = { ...now, [side]: r.to, [k]: [...now[k], ...sent] };
  if (!r.deliver) return { move, world: now, msg, sent, from: side };
  const item = msg!.item;
  const wrong = item === w.done + 1 ? undefined : item === 0 ? 'It delivers a message that has nothing in it.' : item <= w.done ? `Item ${item} is delivered a second time.` : `Item ${item} is delivered, but item ${w.done + 1} never was.`;
  return { move, world: wrong ? now : { ...now, done: w.done + 1 }, msg, sent, from: side, delivered: item, wrong };
}

export interface Finding { ok: boolean; /** How many different situations there are. */ seen: number; says?: string; trace?: Step[]; stuck?: boolean }
const key = (w: World) => `${w.sender}|${w.receiver}|${w.item}|${w.done}|${w.there.map((m) => m.name + m.item).join()}|${w.back.map((m) => m.name).join()}`;
const MOST = 60_000;

/** Goes through everything that can happen. Right means: each item is delivered once and in order, and there's always a way on. */
export function check(p: Protocol, line: Line, items = 3, start = startOf(p), /** Look only for this. */ only?: 'twice' | 'skipped' | 'stuck'): Finding {
  const asked = (wrong: string) => !only || (only === 'twice' ? wrong.includes('second time') : only === 'skipped' && wrong.includes('never was'));
  const worlds: World[] = [start], from: number[] = [-1], by: (Move | null)[] = [null], after: number[][] = [];
  const at = new Map([[key(start), 0]]);
  const trace = (i: number, last?: Move): Step[] => {
    const moves: Move[] = last ? [last] : [];
    for (let k = i; from[k]! >= 0; k = from[k]!) moves.unshift(by[k]!);
    let w = start;
    return moves.map((m) => { const s = step(p, w, m); w = s.world; return s; });
  };
  for (let i = 0; i < worlds.length; i++) {
    if (worlds.length > MOST) return { ok: false, seen: worlds.length, says: 'This has more situations than the app can go through. Use fewer states and messages.' };
    const next: number[] = [];
    for (const m of movesOf(p, line, items, worlds[i]!)) {
      const s = step(p, worlds[i]!, m);
      if (s.wrong && !asked(s.wrong)) continue;
      if (s.wrong) return { ok: false, seen: worlds.length, says: s.wrong, trace: trace(i, m) };
      const k = key(s.world);
      let j = at.get(k);
      if (j === undefined) { j = worlds.length; at.set(k, j); worlds.push(s.world); from.push(i); by.push(m); }
      next.push(j);
    }
    after[i] = next;
  }
  if (only && only !== 'stuck') return { ok: true, seen: worlds.length };
  // From where is there still a way to deliver everything?
  const good = worlds.map((w) => w.done === items);
  const before: number[][] = worlds.map(() => []);
  after.forEach((js, i) => js.forEach((j) => before[j]!.push(i)));
  const todo = good.flatMap((g, i) => (g ? [i] : []));
  while (todo.length) for (const i of before[todo.pop()!]!) if (!good[i]) { good[i] = true; todo.push(i); }
  const dead = good.indexOf(false);
  if (dead < 0) return { ok: true, seen: worlds.length };
  const w = worlds[dead]!;
  return { ok: false, seen: worlds.length, stuck: true, trace: trace(dead), says: `From here on item ${w.done + 1} can never be delivered, whatever happens.` };
}

/** What happened, in words. */
export function sayStep(s: Step): string {
  const m = s.msg ? `\`${s.msg.name}\`${s.msg.item ? ` with item ${s.msg.item}` : ''}` : '';
  const sent = s.sent.length ? `, sends ${s.sent.map((x) => `\`${x.name}\`${x.item ? ` with item ${x.item}` : ''}`).join(' and ')}` : '';
  switch (s.move.do) {
    case 'lose': return `${m} gets lost.`;
    case 'twice': return `The line doubles ${m}.`;
    case 'next': return `The sender takes item ${s.world.item}${sent}.`;
    case 'late': return `Nothing came for a while. The ${s.move.side} loses patience${sent}.`;
    case 'arrive': return s.ignored ? `The ${s.move.to} gets ${m} and throws it away.` : `The ${s.move.to} gets ${m}${s.delivered !== undefined ? `, delivers item ${s.delivered}` : ''}${sent}.`;
  }
}
