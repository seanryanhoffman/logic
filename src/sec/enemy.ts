// Protocols with an enemy in the middle (Course 18). A protocol is written the way books write it:
//
//   A -> B: {A, Na}pk(B)
//   B -> A: {Na, Nb}pk(A)
//   A -> B: {Nb}pk(B)
//   secret Nb
//   B knows A on Na, Nb
//
// The enemy owns the network: every message goes to them, and only they hand anything over. They can take messages
// apart, keep them, repeat them and make new ones, and they're also an ordinary participant called `e` with keys of
// their own. What they can't do is open or make a lock without its key. `search` goes through everything they can do
// with a few conversations at once and finds a shortest attack, if there is one. Everybody can tell a name from a
// number and a number from a lock, so attacks that mix those up aren't found.

export type Type = 'name' | 'number' | 'key' | 'word';
export type Term =
  | { t: 'a'; type: Type; n: string; s: string }
  | { t: 'v'; type: Type; v: string; s: string }
  | { t: 'l'; of: Term[]; s: string }
  | { t: 'e'; m: Term; k: Term; s: string }
  | { t: 'h'; m: Term; s: string }
  | { t: 'pk' | 'sk'; of: Term; s: string }
  | { t: 'k'; of: [Term, Term]; s: string }
  | { t: 'g'; of: Term[]; s: string };

const by = (a: Term, b: Term) => (a.s < b.s ? -1 : a.s > b.s ? 1 : 0);
const atom = (type: Type, n: string): Term => ({ t: 'a', type, n, s: n });
const list = (of: Term[]): Term => { const f = of.flatMap((x) => (x.t === 'l' ? x.of : [x])); return f.length === 1 ? f[0]! : { t: 'l', of: f, s: f.map((x) => x.s).join(', ') }; };
const enc = (m: Term, k: Term): Term => ({ t: 'e', m, k, s: `{${m.s}}${k.s}` });
const hash = (m: Term): Term => ({ t: 'h', m, s: `h(${m.s})` });
const pk = (of: Term): Term => ({ t: 'pk', of, s: `pk(${of.s})` });
const sk = (of: Term): Term => ({ t: 'sk', of, s: `sk(${of.s})` });
const shared = (x: Term, y: Term): Term => { const [a, b] = [x, y].sort(by) as [Term, Term]; return { t: 'k', of: [a, b], s: `k(${a.s}, ${b.s})` }; };
const power = (of: Term[]): Term => { const e = [...of].sort(by); return { t: 'g', of: e, s: `g${e.map((x) => `^${x.s}`).join('')}` }; };
const inverse = (k: Term): Term => (k.t === 'pk' ? sk(k.of) : k.t === 'sk' ? pk(k.of) : k);

export const ENEMY = 'e', SERVER = 'S';
export type Goal = { what: 'secret'; term: Term; line: number; text: string } | { what: 'knows'; who: string; whom: string; on: Term[]; once: boolean; line: number; text: string };
export interface Message { from: string; to: string; term: Term; line: number }
export interface Proto { roles: string[]; messages: Message[]; goals: Goal[]; /** Values of an earlier conversation that the enemy has got hold of since. */ lost: string[] }
export interface ProtoError { line: number; message: string }

// ---------- reading ----------

const kindOf = (n: string, roles: string): Type => (/^[A-Z]$/.test(n) && roles.includes(n) ? 'name' : /^K/.test(n) ? 'key' : /^[a-z]/.test(n) || /^\d+$/.test(n) ? 'word' : 'number');
class Reader {
  at = 0; constructor(readonly src: string, readonly roles: string) {}
  type(n: string): Type { return kindOf(n, this.roles); }
  fail(m: string): never { throw new Error(m); }
  ws() { while (/\s/.test(this.src[this.at] ?? '')) this.at++; }
  peek() { this.ws(); return this.src[this.at] ?? ''; }
  take(c: string) { if (this.peek() !== c) this.fail(`Here a \`${c}\` is missing${this.src[this.at] ? ` before \`${this.src.slice(this.at, this.at + 8).trim()}\`` : ' at the end'}.`); this.at++; }
  name() { this.ws(); const m = /^[A-Za-z0-9]+/.exec(this.src.slice(this.at)); if (!m) return this.fail(this.src[this.at] ? `\`${this.src[this.at]}\` can’t stand here.` : 'Something is missing at the end.'); this.at += m[0].length; return m[0]; }
  items(end: string): Term { const of = [this.term()]; while (this.peek() === ',') { this.at++; of.push(this.term()); } if (end) this.take(end); return list(of); }
  role(): Term { const n = this.name(); if (this.type(n) !== 'name') this.fail(`Here a participant’s name should stand, such as \`A\`, not \`${n}\`.`); return { t: 'v', type: 'name', v: n, s: n }; }
  keyed(n: string): Term | null {
    if (this.src[this.at] !== '(') return null;
    if (n === 'pk' || n === 'sk') { this.at++; const r = this.role(); this.take(')'); return n === 'pk' ? pk(r) : sk(r); }
    if (n === 'k') { this.at++; const a = this.role(); this.take(','); const b = this.role(); this.take(')'); if (a.s === b.s) this.fail('A shared key belongs to two different participants.'); return shared(a, b); }
    if (n === 'h') { this.at++; return hash(this.items(')')); }
    return this.fail(`\`${n}(…)\` isn’t known. There are \`pk(A)\`, \`sk(A)\`, \`k(A, B)\` and \`h(…)\`.`);
  }
  powers(): Term { const of: Term[] = []; while (this.src[this.at] === '^') { this.at++; const n = this.name(); of.push({ t: 'v', type: 'number', v: n, s: n }); } return power(of); }
  term(): Term {
    const c = this.peek();
    if (c === '{') { this.at++; const m = this.items('}'); this.ws(); const n = this.name(); const k = n === 'g' && this.src[this.at] === '^' ? this.powers() : this.keyed(n) ?? (this.type(n) === 'name' ? this.fail(`\`${n}\` is a participant, not a key. Do you mean \`pk(${n})\`?`) : { t: 'v' as const, type: 'key' as const, v: n, s: n }); return enc(m, k); }
    if (c === '(') { this.at++; return this.items(')'); }
    const n = this.name();
    if (n === 'g' && this.src[this.at] === '^') return this.powers();
    const y = this.type(n);
    return this.keyed(n) ?? (y === 'word' ? atom('word', n) : { t: 'v', type: y, v: n, s: n });
  }
}
function whole(src: string, roles: string): Term { const r = new Reader(src, roles); const x = r.items(''); if (r.peek()) r.fail(`From \`${src.slice(r.at).trim().slice(0, 12)}\` on this can’t be read. Between two parts there’s a comma.`); return x; }

export function readProto(text: string): { proto: Proto; errors: ProtoError[] } {
  const p: Proto = { roles: [], messages: [], goals: [], lost: [] };
  const errors: ProtoError[] = [];
  // A capital that sends or receives is a participant; any other is something in a message.
  const roles = [...text.matchAll(/^\s*([A-Z])\s*(?:->|→)\s*([A-Z])\s*:/gm)].map((m) => m[1]! + m[2]!).join('');
  text.split('\n').forEach((raw, i) => {
    const line = i + 1, t = raw.replace(/#.*/, '').trim();
    if (!t) return;
    try {
      const msg = /^([A-Za-z]\w*)\s*(?:->|→)\s*([A-Za-z]\w*)\s*:(.*)$/.exec(t);
      if (msg) {
        const [, from, to, body] = msg as unknown as [string, string, string, string];
        for (const r of [from, to]) if (!/^[A-Z]$/.test(r)) throw new Error(`Participants are single capitals, such as \`A\` or \`B\`, not \`${r}\`.`);
        if (from === to) throw new Error('Nobody sends a message to themselves.');
        if (!body.trim()) throw new Error('What’s in the message?');
        for (const r of [from, to]) if (!p.roles.includes(r)) p.roles.push(r);
        p.messages.push({ from, to, term: whole(body, roles), line });
        return;
      }
      const secret = /^secret\s+(.+)$/.exec(t);
      if (secret) { for (const x of (() => { const w = whole(secret[1]!, roles); return w.t === 'l' ? w.of : [w]; })()) p.goals.push({ what: 'secret', term: x, line, text: `secret ${x.s}` }); return; }
      const lost = /^lost\s+(\w+)$/.exec(t);
      if (lost) { p.lost.push(lost[1]!); return; }
      const knows = /^([A-Z])\s+knows\s+([A-Z])(?:\s+on\s+(.+?))?(,?\s+once)?$/.exec(t);
      if (knows) { const on = knows[3] ? whole(knows[3], roles) : null; p.goals.push({ what: 'knows', who: knows[1]!, whom: knows[2]!, on: on ? (on.t === 'l' ? on.of : [on]) : [], once: !!knows[4], line, text: t }); return; }
      throw new Error(/->|→/.test(t) ? 'A message is written `A -> B: what’s in it`.' : 'This is neither a message (`A -> B: …`) nor a goal (`secret Nb`, `B knows A on Na`).');
    } catch (e) { errors.push({ line, message: (e as Error).message }); }
  });
  if (!errors.length) errors.push(...sense(p));
  return { proto: p, errors };
}

// ---------- what each role can do ----------

const atoms = (x: Term, f: (v: Term & { t: 'v' }) => void): void => { switch (x.t) { case 'v': f(x); break; case 'l': case 'g': case 'k': x.of.forEach((y) => atoms(y, f)); break; case 'e': atoms(x.m, f); atoms(x.k, f); break; case 'h': atoms(x.m, f); break; case 'pk': case 'sk': atoms(x.of, f); } };
type Vals = Map<string, Term>;
/** The term as this role can make it from what it has, or null. */
function make(x: Term, vals: Vals, self: string): Term | null {
  const has = vals.get(x.s);
  if (has) return has;
  switch (x.t) {
    case 'a': return x;
    case 'v': return null;
    case 'l': { const of: Term[] = []; for (const y of x.of) { const c = make(y, vals, self); if (!c) return null; of.push(c); } return list(of); }
    case 'e': { const m = make(x.m, vals, self), k = m && make(x.k, vals, self); return k ? enc(m, k) : null; }
    case 'h': { const m = make(x.m, vals, self); return m && hash(m); }
    case 'pk': { const n = make(x.of, vals, self); return n && pk(n); }
    case 'sk': { const n = make(x.of, vals, self); return n && n.s === self ? sk(n) : null; }
    case 'k': { const a = make(x.of[0], vals, self), b = make(x.of[1], vals, self); return a && b && (a.s === self || b.s === self) ? shared(a, b) : null; }
    case 'g': {
      const own = x.of.map((y) => vals.get(y.s));
      if (own.every((y) => !!y)) return power(own as Term[]);
      // Somebody else's half, raised by all the numbers of one's own.
      for (let i = 0; i < x.of.length; i++) {
        const half = vals.get(power([x.of[i]!]).s), rest = own.filter((_, j) => j !== i);
        if (half?.t === 'g' && rest.length && rest.every((y) => !!y)) return power([...half.of, ...(rest as Term[])]);
      }
      return null;
    }
  }
}
const opens = (k: Term, vals: Vals, self: string) => make(inverse(k), vals, self);

/** Goes through a list in an order in which every key is known when it's needed, if there is one. */
function inOrder(items: readonly Term[], vals: Vals, self: string): Term {
  const ready = (x: Term) => (x.t !== 'e' && x.t !== 'h') || !!make(x, vals, self) || (x.t === 'e' && !!opens(x.k, vals, self));
  return items.find((x) => x.t === 'v' || x.t === 'g') ?? items.find(ready) ?? items[0]!;
}

/** Does what came look as it should? Learns what's new in it. */
function match(p: Term, c: Term, vals: Vals, self: string): Vals | null {
  const mine = make(p, vals, self);
  if (mine) return mine.s === c.s ? vals : null;
  switch (p.t) {
    case 'v': return c.t === 'a' && c.type === p.type && !(p.type === 'name' && (c.n === self || c.n === SERVER.toLowerCase())) ? new Map(vals).set(p.s, c) : null;
    case 'l': {
      if (c.t !== 'l' || c.of.length !== p.of.length) return null;
      const left = p.of.map((x, i) => [x, c.of[i]!] as const);
      let now: Vals | null = vals;
      while (left.length && now) { const x = inOrder(left.map(([y]) => y), now, self); const i = left.findIndex(([y]) => y === x); now = match(x, left[i]![1], now, self); left.splice(i, 1); }
      return now;
    }
    case 'e': {
      if (c.t !== 'e') return null;
      const key = opens(p.k, vals, self);
      if (!key) return new Map(vals).set(p.s, c);
      return inverse(key).s === c.k.s ? match(p.m, c.m, vals, self) : null;
    }
    case 'h': return c.t === 'h' ? new Map(vals).set(p.s, c) : null;
    case 'g': return c.t === 'g' && p.of.length === 1 && c.of.length === 1 ? new Map(vals).set(p.s, c) : null;
    default: return null;
  }
}
/** Locks that were taken on trust are looked into as soon as that's possible. */
function late(vals: Vals, sealed: ReadonlyMap<string, Term>, self: string): Vals | null {
  let now = vals;
  for (let again = true; again;) {
    again = false;
    for (const [s, p] of sealed) {
      const c = now.get(s);
      if (!c || now.has(`✓${s}`)) continue;
      const without = new Map(now); without.delete(s);
      const mine = make(p, without, self);
      const inside = mine || p.t !== 'e' || !opens(p.k, without, self) ? null : match(p, c, without, self);
      if (mine ? mine.s !== c.s : p.t === 'e' && opens(p.k, without, self) && !inside) return null;
      if (mine || inside) { now = new Map(inside ?? now).set(s, c).set(`✓${s}`, c); again = true; }
    }
  }
  return now;
}

interface Role { name: string; steps: { send: boolean; term: Term; line: number; /** Made up in this step. */ fresh: (Term & { t: 'v' })[] }[]; /** Names it has to be told beforehand. */ asks: string[]; sealed: Map<string, Term>; /** Everybody it has heard of by the end. */ met: Set<string> }
const rolesOf = new WeakMap<Proto, Map<string, Role>>();
function compile(p: Proto): { roles: Map<string, Role>; errors: ProtoError[] } {
  const roles = new Map<string, Role>(), errors: ProtoError[] = [];
  const born = new Map<string, string>();
  for (const m of p.messages) atoms(m.term, (v) => { if (v.type !== 'name' && !born.has(v.s)) born.set(v.s, `${m.from}${m.line}`); });
  for (const name of p.roles) {
    const mine = p.messages.filter((m) => m.from === name || m.to === name);
    const asks = new Set(name === p.messages[0]!.from ? p.roles.filter((r) => r !== name && r !== SERVER) : []);
    let role: Role | null = null, wrong: ProtoError | null = null;
    // A name that's needed before anybody says it has to be known from the start. Try again with it.
    for (let tries = 0; tries < 6 && !role; tries++) {
      const self = name.toLowerCase();
      let vals: Vals = new Map([[name, atom('name', self)]]);
      if (p.roles.includes(SERVER)) vals.set(SERVER, atom('name', SERVER.toLowerCase()));
      for (const a of asks) vals.set(a, atom('name', a.toLowerCase()));
      const steps: Role['steps'] = [], sealed = new Map<string, Term>();
      wrong = null;
      let missing: string | null = null;
      const lacks = (x: Term): string | null => { let n: string | null = null; atoms(x, (v) => { if (v.type === 'name' && !vals.has(v.s)) n ??= v.s; }); return n; };
      for (const m of mine) {
        const send = m.from === name, fresh: Role['steps'][number]['fresh'] = [];
        if (send) {
          atoms(m.term, (v) => { if (v.type !== 'name' && !vals.has(v.s) && born.get(v.s) === `${name}${m.line}`) { fresh.push(v); vals.set(v.s, atom(v.type, v.s)); } });
          if (!make(m.term, vals, self)) {
            if ((missing = lacks(m.term))) break;
            wrong = { line: m.line, message: `\`${name}\` can’t send this: ${why(m.term, vals, self, name)}` };
            break;
          }
        } else {
          // Try to read it as if everything were right, to learn what this role learns from it.
          const look = (x: Term): void => {
            if (make(x, vals, self)) return;
            if (x.t === 'v') { vals.set(x.s, atom(x.type, x.type === 'name' ? x.s.toLowerCase() : x.s)); return; }
            if (x.t === 'l') { const left = [...x.of]; while (left.length) { const y = inOrder(left, vals, self); left.splice(left.indexOf(y), 1); look(y); } return; }
            if (x.t === 'e' && opens(x.k, vals, self)) { look(x.m); return; }
            if (x.t === 'e') missing ??= (() => { const n = lacks(x.k); return n && (x.k.t === 'sk' || (x.k.t === 'k' && x.k.of.some((o) => o.s === name))) ? n : null; })();
            if (x.t === 'g' && x.of.length > 1) { wrong = { line: m.line, message: 'Send only `g^x`, not a key that two powers make.' }; return; }
            if (x.t !== 'g') sealed.set(x.s, x);
            vals.set(x.s, x.t === 'g' ? power([atom('number', x.of[0]!.s)]) : atom('word', x.s));
          };
          look(m.term);
          if (missing || wrong) break;
          for (const [s, x] of sealed) { const w = new Map(vals); w.delete(s); if (x.t === 'e' && opens(x.k, w, self)) look(x.m); }
        }
        steps.push({ send, term: m.term, line: m.line, fresh });
      }
      if (!missing && !wrong) for (const g of p.goals) if (g.what === 'knows' && (g.who === name || g.whom === name)) { const o = g.who === name ? g.whom : g.who; if (o !== SERVER && !vals.has(o)) missing ??= g.who === name ? o : null; }
      if (missing) { asks.add(missing); continue; }
      if (wrong) break;
      role = { name, steps, asks: [...asks], sealed, met: new Set(p.roles.filter((r) => vals.has(r))) };
    }
    if (wrong) errors.push(wrong);
    if (role) roles.set(name, role);
  }
  return { roles, errors };
}
function why(x: Term, vals: Vals, self: string, name: string): string {
  const bad = (y: Term): Term | null => { if (make(y, vals, self)) return null; if (y.t === 'l') return y.of.map(bad).find((z) => !!z) ?? null; if (y.t === 'e') return bad(y.m) ?? bad(y.k); if (y.t === 'h') return bad(y.m); return y; };
  const y = bad(x) ?? x;
  return y.t === 'sk' ? `\`${y.s}\` is known only to \`${y.of.s}\`.` : y.t === 'k' ? `\`${y.s}\` belongs to the other two.` : `\`${name}\` has never got \`${y.s}\`.`;
}
function sense(p: Proto): ProtoError[] {
  if (!p.messages.length) return [{ line: 1, message: 'There’s no message yet. Write one as `A -> B: …`.' }];
  const last = Math.max(...p.messages.map((m) => m.line));
  if (p.roles.length > 3) return [{ line: last, message: 'At most three participants, please.' }];
  if (p.messages[0]!.from === SERVER) return [{ line: p.messages[0]!.line, message: '`S` is the server that everybody trusts. It only answers.' }];
  const { roles, errors } = compile(p);
  if (errors.length) return errors;
  rolesOf.set(p, roles);
  const said = new Set<string>();
  for (const m of p.messages) atoms(m.term, (v) => said.add(v.s));
  for (const g of p.goals) {
    const need = g.what === 'secret' ? [g.term] : g.on;
    for (const x of need) atoms(x, (v) => { if (!said.has(v.s) && !p.roles.includes(v.s)) errors.push({ line: g.line, message: `\`${v.s}\` doesn’t occur in any message.` }); });
    if (g.what === 'knows') for (const r of [g.who, g.whom]) if (!p.roles.includes(r)) errors.push({ line: g.line, message: `There’s no \`${r}\` in this protocol.` });
  }
  for (const l of p.lost) if (!said.has(l)) errors.push({ line: 1, message: `\`${l}\` doesn’t occur in any message.` });
  if (!errors.length && !honest(p)) errors.push({ line: last, message: 'Even without an enemy this doesn’t work out: somebody gets a message they can’t accept.' });
  return errors;
}

// ---------- the world ----------

export interface Run { role: string; agent: string; /** The how-manieth of this role and agent. */ n: number; at: number; vals: Vals }
export interface World { runs: Run[]; known: Map<string, Term>; /** Everything that was ever sent, in order. */ sent: Term[] }
export type Act =
  | { do: 'start'; run: number; role: string; agent: string; with: string[]; sends: Term[] }
  | { do: 'give'; run: number; role: string; agent: string; /** Who the message claims to be from. */ as: string; term: Term; /** A message that was sent before, passed on as it was. */ old: boolean; sends: Term[]; done: boolean };

const own = ['number:Ne', 'key:Ke', 'number:z'].map((x) => { const [t, n] = x.split(':'); return atom(t as Type, n!); });
function can(x: Term, known: ReadonlyMap<string, Term>): boolean {
  if (known.has(x.s)) return true;
  switch (x.t) {
    case 'a': return x.type === 'name' || x.type === 'word';
    case 'v': return false;
    case 'l': return x.of.every((y) => can(y, known));
    case 'e': return can(x.m, known) && can(x.k, known);
    case 'h': return can(x.m, known);
    case 'pk': return true;
    case 'sk': return x.of.s === ENEMY;
    case 'k': return x.of.some((y) => y.s === ENEMY);
    case 'g': return x.of.length === 1 ? can(x.of[0]!, known) : x.of.some((y, i) => can(y, known) && can(power(x.of.filter((_, j) => j !== i)), known));
  }
}
/** Take apart everything that can be taken apart. */
function learn(known: Map<string, Term>, x: Term): Map<string, Term> {
  const now = new Map(known);
  const add = (y: Term): boolean => { if (y.t === 'l') return y.of.map(add).some((z) => z); if (now.has(y.s)) return false; now.set(y.s, y); return true; };
  add(x);
  for (let again = true; again;) { again = false; for (const y of [...now.values()]) if (y.t === 'e' && !now.has(`✓${y.s}`) && can(inverse(y.k), now)) { now.set(`✓${y.s}`, y); if (add(y.m)) again = true; again = true; } }
  return now;
}
const rolesFor = (p: Proto) => rolesOf.get(p) ?? (() => { const { roles, errors } = compile(p); if (errors.length) throw new Error(errors[0]!.message); rolesOf.set(p, roles); return roles; })();

export function worldOf(p: Proto): World {
  let known = new Map<string, Term>(own.map((x) => [x.s, x]));
  if (p.lost.length) {
    const past = honest(p, 'old')!;
    for (const m of past.sent) known = learn(known, m);
    for (const l of p.lost) { const v = past.runs.map((r) => r.vals.get(l)).find((x) => !!x); if (v) known = learn(known, v); }
    return { runs: [], known, sent: past.sent };
  }
  return { runs: [], known, sent: [] };
}
/** One conversation in which nobody interferes. */
function honest(p: Proto, tag = ''): World | null {
  const roles = rolesFor(p);
  let w: World = { runs: [], known: new Map(), sent: [] };
  const who = new Map(p.roles.map((r) => [r, r.toLowerCase()]));
  const begin = (r: string): Run => ({ role: r, agent: who.get(r)!, n: tag ? 0 : 1, at: 0, vals: startVals(p, roles.get(r)!, who.get(r)!, roles.get(r)!.asks.map((x) => who.get(x)!)) });
  w.runs = p.roles.map(begin);
  for (const m of p.messages) {
    const i = w.runs.findIndex((r) => r.role === m.from), j = w.runs.findIndex((r) => r.role === m.to);
    const out = speak(roles.get(m.from)!, w.runs[i]!, true);
    if (!out.sends.length) return null;
    const got = hear(roles.get(m.to)!, w.runs[j]!, out.sends[0]!);
    if (!got) return null;
    w = { ...w, runs: w.runs.map((r, k) => (k === i ? out.run : k === j ? got : r)), sent: [...w.sent, out.sends[0]!] };
  }
  return w;
}
function startVals(p: Proto, role: Role, agent: string, partners: readonly string[]): Vals {
  const v: Vals = new Map([[role.name, atom('name', agent)]]);
  if (p.roles.includes(SERVER)) v.set(SERVER, atom('name', SERVER.toLowerCase()));
  role.asks.forEach((a, i) => v.set(a, atom('name', partners[i]!)));
  return v;
}
/** Sends whatever this run has to send now. */
function speak(role: Role, run: Run, one = false): { run: Run; sends: Term[] } {
  let r = run;
  const sends: Term[] = [];
  while (role.steps[r.at]?.send && !(one && sends.length)) {
    const s = role.steps[r.at]!, vals = new Map(r.vals);
    for (const f of s.fresh) vals.set(f.s, atom(f.type, `${f.v}@${r.role}.${r.agent}.${r.n}`));
    sends.push(make(s.term, vals, r.agent)!);
    r = { ...r, vals, at: r.at + 1 };
  }
  return { run: r, sends };
}
function hear(role: Role, run: Run, c: Term): Run | null {
  const s = role.steps[run.at];
  if (!s || s.send) return null;
  const got = match(s.term, c, run.vals, run.agent);
  const vals = got && late(got, role.sealed, run.agent);
  return vals && { ...run, vals, at: run.at + 1 };
}
/** How many conversations the search takes on unless it's told otherwise: with a server fewer, because it answers in them too. */
export const usual = (p: Proto) => (p.roles.includes(SERVER) || p.roles.length > 2 ? 2 : 3);
export const doneRun = (p: Proto, r: Run) => r.at >= rolesFor(p).get(r.role)!.steps.length;
/** What a run waits for, and from whom. */
export function waits(p: Proto, r: Run): { term: Term; from: string } | null { const s = rolesFor(p).get(r.role)!.steps[r.at]; return s && !s.send ? { term: s.term, from: p.messages.find((m) => m.line === s.line)!.from } : null; }

/** Everything the enemy can hand to this run that it would accept. */
function forge(p: Term, vals: Vals, self: string, known: Map<string, Term>): Term[] {
  const mine = make(p, vals, self);
  if (mine) return can(mine, known) ? [mine] : [];
  const all = [...known].filter(([s]) => !s.startsWith('✓')).map(([, x]) => x);
  switch (p.t) {
    case 'v': return p.type === 'name' ? ['a', 'b', ENEMY].filter((n) => n !== self).map((n) => atom('name', n)) : all.filter((x) => x.t === 'a' && x.type === p.type && x.n !== 'z');
    case 'l': {
      let ways: { vals: Vals; got: Map<Term, Term>; left: Term[] }[] = [{ vals, got: new Map(), left: [...p.of] }];
      for (let i = 0; i < p.of.length; i++) ways = ways.flatMap((w) => { const x = inOrder(w.left, w.vals, self); return forge(x, w.vals, self, known).flatMap((c) => { const v = match(x, c, w.vals, self); return v ? [{ vals: v, got: new Map(w.got).set(x, c), left: w.left.filter((y) => y !== x) }] : []; }); });
      return ways.map((w) => list(p.of.map((x) => w.got.get(x)!)));
    }
    case 'e': {
      const key = opens(p.k, vals, self);
      if (!key) return [...all.filter((x) => x.t === 'e'), enc(own[0]!, own[1]!)];
      const k = inverse(key), out = all.filter((x) => x.t === 'e' && x.k.s === k.s);
      if (can(k, known)) for (const m of forge(p.m, vals, self, known)) { const c = enc(m, k); if (!out.some((o) => o.s === c.s)) out.push(c); }
      return out;
    }
    case 'h': { const out: Term[] = all.filter((x) => x.t === 'h'); for (const m of forge(p.m, vals, self, known)) { const c = hash(m); if (!out.some((o) => o.s === c.s)) out.push(c); } return out.length ? out : [hash(own[0]!)]; }
    case 'g': return [...all.filter((x) => x.t === 'g' && x.of.length === 1), power([own[2]!])];
    default: return [];
  }
}

export interface Bounds { /** Conversations at once, the server's not counted. */ runs?: number; /** Exactly these, as in `A a e` and `B b`: role, who plays it, and whom they mean to talk to. */ only?: string[] }
const people = ['a', 'b'];
const count = (w: World, role: string, agent: string) => w.runs.filter((r) => r.role === role && r.agent === agent).length;

function beginnings(p: Proto, w: World, b: Bounds): { role: string; agent: string; with: string[] }[] {
  if (b.only) return [];
  const roles = rolesFor(p), out: { role: string; agent: string; with: string[] }[] = [];
  const talking = w.runs.filter((r) => r.role !== SERVER).length;
  for (const role of roles.values()) {
    if (role.name === SERVER) { if (w.runs.filter((r) => r.role === SERVER).length < Math.max(1, Math.min(2, talking))) out.push({ role: SERVER, agent: SERVER.toLowerCase(), with: [] }); continue; }
    if (talking >= (b.runs ?? usual(p))) continue;
    for (const agent of people) {
      // a and b are alike, so the first conversation may as well be the one where a plays A.
      if (!w.runs.length && !p.lost.length && agent !== (role.name === p.roles[0] ? 'a' : 'b')) continue;
      let ways: string[][] = [[]];
      for (let i = 0; i < role.asks.length; i++) ways = ways.flatMap((x) => [...people, ENEMY].filter((n) => n !== agent && !x.includes(n)).map((n) => [...x, n]));
      for (const x of ways) out.push({ role: role.name, agent, with: x });
    }
  }
  return out;
}
export function begin(p: Proto, w: World, s: { role: string; agent: string; with: string[] }): { world: World; act: Act } {
  const role = rolesFor(p).get(s.role)!;
  const fresh: Run = { role: s.role, agent: s.agent, n: count(w, s.role, s.agent) + 1, at: 0, vals: startVals(p, role, s.agent, s.with) };
  const { run, sends } = speak(role, fresh);
  return { world: heard({ ...w, runs: [...w.runs, run] }, sends), act: { do: 'start', run: w.runs.length, role: s.role, agent: s.agent, with: s.with, sends } };
}
const heard = (w: World, sends: Term[]): World => ({ ...w, known: sends.reduce(learn, w.known), sent: [...w.sent, ...sends] });
export function give(p: Proto, w: World, i: number, term: Term): { world: World; act: Act } | null {
  const before = w.runs[i]!, role = rolesFor(p).get(before.role)!, wait = waits(p, before);
  const got = wait && hear(role, before, term);
  if (!got) return null;
  const { run, sends } = speak(role, got);
  const from = run.vals.get(wait.from)?.s ?? wait.from.toLowerCase();
  return { world: heard({ ...w, runs: w.runs.map((r, k) => (k === i ? run : r)) }, sends), act: { do: 'give', run: i, role: run.role, agent: run.agent, as: from, term, old: w.sent.some((x) => x.s === term.s), sends, done: run.at >= role.steps.length } };
}
export const canMake = (w: World, x: Term) => can(x, w.known);
export const fits = (p: Proto, w: World, i: number): Term[] => { const r = w.runs[i]!, x = waits(p, r); return x ? forge(x.term, r.vals, r.agent, w.known).filter((c) => !!hear(rolesFor(p).get(r.role)!, r, c)) : []; };
export function worldWith(p: Proto, only: readonly string[] | undefined): { world: World; acts: Act[] } {
  let world = worldOf(p);
  const acts: Act[] = [];
  for (const o of only ?? []) { const [role, agent, ...rest] = o.split(/\s+/) as [string, string, ...string[]]; const x = begin(p, world, { role, agent, with: rest }); world = x.world; acts.push(x.act); }
  return { world, acts };
}

// ---------- goals ----------

export interface Broken { goal: Goal; run: Run; says: string }
const honestName = (n: string) => n !== ENEMY;
export function broken(p: Proto, w: World): Broken | null {
  const roles = rolesFor(p);
  const partners = (r: Run) => p.roles.filter((x) => x !== r.role && x !== SERVER).map((x) => r.vals.get(x)?.s);
  for (const goal of p.goals) {
    if (goal.what === 'secret') {
      for (const r of w.runs) {
        if (r.role === SERVER) continue;
        const v = make(goal.term, r.vals, r.agent), who = partners(r);
        if (!v || who.some((n) => n === undefined || !honestName(n))) continue;
        const mine = v.t === 'a' && v.n.endsWith(`@${r.role}.${r.agent}.${r.n}`);
        if (!(mine || doneRun(p, r)) || !can(v, w.known)) continue;
        return { goal, run: r, says: `\`${r.agent}\` thinks that only \`${[r.agent, ...who].sort().join('` and `')}\` know \`${say(v, w)}\`. The enemy knows it too.` };
      }
      continue;
    }
    const finished = w.runs.filter((r) => r.role === goal.who && doneRun(p, r) && honestName(r.vals.get(goal.whom)?.s ?? SERVER.toLowerCase()));
    const partnersOf = (r: Run) => {
      const agent = r.vals.get(goal.whom)?.s ?? SERVER.toLowerCase();
      const there = w.runs.filter((q) => q.role === goal.whom && q.agent === agent);
      // Who never learns whom they talk to (a web server and its visitor) can only be asked about the data.
      const mine = goal.on.length && !roles.get(goal.whom)!.met.has(goal.who) ? there : there.filter((q) => q.vals.get(goal.who)?.s === r.agent);
      const same = mine.filter((q) => goal.on.every((x) => { const a = make(x, r.vals, r.agent), b = make(x, q.vals, q.agent); return !!a && !!b && a.s === b.s; }));
      return { agent, there, mine, same };
    };
    for (const r of finished) {
      const { agent, there, mine, same } = partnersOf(r);
      if (same.length) continue;
      const other = there.find((q) => q.vals.get(goal.who) && q.vals.get(goal.who)!.s !== r.agent);
      const differs = mine[0] && goal.on.find((x) => { const a = make(x, r.vals, r.agent), b = make(x, mine[0]!.vals, mine[0]!.agent); return !a || !b || a.s !== b.s; });
      const says = `\`${r.agent}\` is done and takes \`${agent}\` for the partner, but ${differs ? `they don’t agree on \`${differs.s}\`: \`${r.agent}\` has \`${say(make(differs, r.vals, r.agent)!, w)}\`${(() => { const b = make(differs, mine[0]!.vals, mine[0]!.agent); return b ? `, and \`${agent}\` has \`${say(b, w)}\`` : `, and \`${agent}\` has none`; })()}` : other ? `\`${agent}\` was talking to \`${other.vals.get(goal.who)!.s}\`` : there.length ? `\`${agent}\` doesn’t know that it’s \`${r.agent}\`` : `\`${agent}\` ${w.runs.some((q) => q.agent === agent) ? 'never took that part' : 'never said a word'}`}.`;
      return { goal, run: r, says };
    }
    if (goal.once) {
      // Every finished run needs a partner run of its own.
      const taken = new Map<Run, Run>();
      const place = (r: Run, seen: Set<Run>): boolean => partnersOf(r).same.some((q) => { if (seen.has(q)) return false; seen.add(q); const t = taken.get(q); if (t && !place(t, seen)) return false; taken.set(q, r); return true; });
      for (const r of finished) if (!place(r, new Set())) return { goal, run: r, says: `\`${r.agent}\` has accepted twice what \`${partnersOf(r).agent}\` said only once.` };
    }
  }
  return null;
}

// ---------- the search ----------

export interface Attack { acts: Act[]; world: World; broken: Broken }
export interface Search { attack: Attack | null; seen: number; /** False if it gave up before the end. */ whole: boolean; runs: number }
const keyOf = (w: World) => w.runs.map((r) => `${r.role}${r.agent}${r.n}:${r.at}:${[...r.vals].filter(([k]) => !k.startsWith('✓')).map(([, v]) => v.s).join(';')}`).sort().join('|');
export function search(p: Proto, b: Bounds = {}, most = MOST): Search {
  const s = searching(p, b, most);
  for (;;) { const x = s.next(); if (x.done) return x.value; }
}
export const MOST = 60000;
/** The same bit by bit, for a screen that has to stay alive. It says how many situations it has seen. */
export function* searching(p: Proto, b: Bounds = {}, most = MOST): Generator<number, Search> {
  const first = worldWith(p, b.only);
  type Node = { world: World; act: Act | null; from: Node | null };
  const back = (n: Node): Act[] => [...(n.from ? back(n.from) : first.acts), ...(n.act ? [n.act] : [])];
  const runs = b.only?.length ?? b.runs ?? usual(p);
  let level: Node[] = [{ world: first.world, act: null, from: null }];
  const seen = new Set([keyOf(first.world)]);
  let looked = 0;
  while (level.length) {
    const next: Node[] = [];
    for (const n of level) {
      const steps: { world: World; act: Act }[] = [];
      n.world.runs.forEach((_, i) => { for (const c of fits(p, n.world, i)) { const g = give(p, n.world, i, c); if (g) steps.push(g); } });
      for (const s of beginnings(p, n.world, b)) steps.push(begin(p, n.world, s));
      for (const s of steps) {
        const k = keyOf(s.world);
        if (seen.has(k)) continue;
        seen.add(k);
        const node: Node = { ...s, from: n }, bad = broken(p, s.world);
        if (bad) return { attack: { acts: back(node), world: s.world, broken: bad }, seen: seen.size, whole: true, runs };
        if (seen.size > most) return { attack: null, seen: seen.size, whole: false, runs };
        next.push(node);
      }
      if (++looked % 200 === 0) yield seen.size;
    }
    level = next;
  }
  return { attack: null, seen: seen.size, whole: true, runs };
}

// ---------- in words ----------

/** Writes a term down, and tells two numbers of the same name apart by the order in which they came up. */
export function say(x: Term, w: Pick<World, 'sent' | 'runs'>): string {
  const names = new Map<string, string>(), many = new Map<string, number>();
  const see = (y: Term): void => { switch (y.t) { case 'a': if (y.n.includes('@') && !names.has(y.n)) { const b = y.n.split('@')[0]!; const n = (many.get(b) ?? 0) + 1; many.set(b, n); names.set(y.n, n === 1 ? b : `${b}${/\d$/.test(b) ? '_' : ''}${n}`); } break; case 'l': case 'g': case 'k': y.of.forEach(see); break; case 'e': see(y.m); see(y.k); break; case 'h': see(y.m); } };
  w.sent.forEach(see); w.runs.forEach((r) => r.vals.forEach(see)); see(x);
  const put = (y: Term): string => { switch (y.t) { case 'a': return names.get(y.n) ?? y.n; case 'v': return y.v; case 'l': return y.of.map(put).join(', '); case 'e': return `{${put(y.m)}}${put(y.k)}`; case 'h': return `h(${put(y.m)})`; case 'pk': case 'sk': return `${y.t}(${put(y.of)})`; case 'k': return `k(${y.of.map(put).join(', ')})`; case 'g': return `g${y.of.map((e) => `^${put(e)}`).join('')}`; } };
  return put(x);
}
export function sayAct(a: Act, w: World): string {
  const m = (x: Term) => `\`${say(x, w)}\``;
  const out = a.sends.length ? ` It sends ${a.sends.map(m).join(' and then ')}.` : '';
  const name = (n: string) => (n === SERVER.toLowerCase() ? 'the server' : `\`${n}\``);
  if (a.do === 'start') return a.with.length && a.sends.length ? `\`${a.agent}\` begins to talk to \`${a.with.join('` and `')}\` and sends ${a.sends.map(m).join(' and then ')}.` : `\`${a.agent}\` waits for a message${a.with.length ? ` from \`${a.with.join('` and `')}\`` : ''}.`;
  return `The enemy ${a.old ? 'hands over a message that was sent before' : 'makes a message'}, ${a.as === ENEMY ? '' : `as if from ${name(a.as)}, `}to ${name(a.agent)}: ${m(a.term)}.${out}${a.done ? ` ${name(a.agent).replace(/^t/, 'T')} is done.` : ''}`;
}
/** Reads what somebody typed as a concrete message: names a, b, e, and the numbers as they're shown. */
export const known = (w: World): Term[] => [...w.known].filter(([s, x]) => !s.startsWith('✓') && x.t !== 'l').map(([, x]) => x);
