// A calculator for sets (Course 11, Unit 1). Sets are written out ({1, 2, {3}}, ∅), put together with
// ∪ ∩ \ × and 𝒫, and compared with ∈, ⊆ and =. ⟨a, b⟩ is an ordered pair; functions and relations are sets of pairs.

export type Value = { k: 'atom'; s: string } | { k: 'set'; of: Value[] } | { k: 'tuple'; of: Value[] };

export class SetError extends Error {
  constructor(message: string, readonly at = 0) { super(message); }
}

const atom = (s: string): Value => ({ k: 'atom', s });
/** Written the same way whenever two things are the same. */
export const key = (v: Value): string => (v.k === 'atom' ? v.s : v.k === 'tuple' ? `⟨${v.of.map(key).join(',')}⟩` : `{${v.of.map(key).sort().join(',')}}`);
export function setOf(of: Value[]): Value & { k: 'set' } {
  const seen = new Map(of.map((v) => [key(v), v]));
  return { k: 'set', of: [...seen.values()].sort(order) };
}
export const same = (a: Value, b: Value) => key(a) === key(b);
const has = (s: Value & { k: 'set' }, v: Value) => s.of.some((x) => same(x, v));

const rank = { atom: 0, tuple: 1, set: 2 } as const;
function order(a: Value, b: Value): number {
  if (a.k !== b.k) return rank[a.k] - rank[b.k];
  if (a.k === 'atom') { const [x, y] = [Number(a.s), Number((b as typeof a).s)]; return Number.isNaN(x) || Number.isNaN(y) ? (Number.isNaN(x) ? 1 : 0) - (Number.isNaN(y) ? 1 : 0) || a.s.localeCompare((b as typeof a).s) : x - y; }
  const o = b as typeof a;
  if (a.of.length !== o.of.length) return a.of.length - o.of.length;
  for (let i = 0; i < a.of.length; i++) { const c = order(a.of[i], o.of[i]); if (c) return c; }
  return 0;
}

export function show(v: Value): string {
  if (v.k === 'atom') return v.s;
  if (v.k === 'tuple') return `⟨${v.of.map(show).join(', ')}⟩`;
  return v.of.length ? `{${v.of.map(show).join(', ')}}` : '∅';
}

// ---------- reading ----------

type Tok = { s: string; at: number };
const TOKEN = /\s*(<=|>=|!=|\|\||[{}()⟨⟩<>|,∪∩\\×∈∉⊆⊊⊂⊄⊈=≠∅]|𝒫|:[a-z]+|[A-Za-z][A-Za-z0-9_]*|[0-9]+|[-−*+&])/uy;
const LIKE: Record<string, string> = { '−': '\\', '-': '\\', '*': '×', '+': '∪', '&': '∩', '⊂': '⊊', '!=': '≠', '<=': '⊆', '⟨': '<', '⟩': '>' };

function tokens(text: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (text.slice(i).trim()) {
    TOKEN.lastIndex = i;
    const m = TOKEN.exec(text);
    if (!m) { const at = i + text.slice(i).search(/\S/); throw new SetError(`“${[...text.slice(at)][0]}” isn’t used in sets here.`, at); }
    out.push({ s: LIKE[m[1]] ?? m[1], at: TOKEN.lastIndex - m[1].length });
    i = TOKEN.lastIndex;
  }
  return out;
}

export type Names = Readonly<Record<string, Value>>;
const MAX = 4096;

class Reader {
  i = 0;
  /** Whether anything but a set written out was used. */
  worked = false;
  constructor(readonly toks: Tok[], readonly names: Names, readonly end: number) {}
  peek() { return this.toks[this.i]?.s; }
  at() { return this.toks[this.i]?.at ?? this.end; }
  take(s: string, why: string) {
    if (this.peek() !== s) throw new SetError(this.peek() === undefined ? `${why} It ends too early.` : `${why} Here is “${this.peek()}”.`, this.at());
    this.i++;
  }
  asSet(v: Value, at: number): Value & { k: 'set' } {
    if (v.k !== 'set') throw new SetError(`${show(v)} isn’t a set here, so it has no members to work with.`, at);
    if (v.of.length > MAX) throw new SetError(`That set has ${v.of.length} members, too many to write out.`, at);
    return v;
  }
  expr(): Value {
    let at = this.at();
    let l = this.product();
    for (let op = this.peek(); op === '∪' || op === '∩' || op === '\\'; op = this.peek()) {
      this.i++;
      this.worked = true;
      const a = this.asSet(l, at);
      at = this.at();
      const b = this.asSet(this.product(), at);
      l = setOf(op === '∪' ? [...a.of, ...b.of] : a.of.filter((x) => has(b, x) === (op === '∩')));
      const next = this.peek();
      if ((next === '∪' || next === '∩' || next === '\\') && (next !== op || op === '\\')) throw new SetError(`Put brackets in: “${op}” and “${next}” can’t stand in one row without them.`, this.at());
    }
    return l;
  }
  product(): Value {
    const at = this.at();
    const l = this.single();
    const all = [l];
    while (this.peek() === '×') { this.i++; all.push(this.single()); }
    if (all.length === 1) return l;
    this.worked = true;
    const sets = all.map((v) => this.asSet(v, at).of);
    if (sets.reduce((n, s) => n * s.length, 1) > MAX) throw new SetError('That product is too big to write out.', at);
    let rows: Value[][] = [[]];
    for (const s of sets) rows = rows.flatMap((r) => s.map((x) => [...r, x]));
    return setOf(rows.map((of) => ({ k: 'tuple', of })));
  }
  list(close: string, what: string): Value[] {
    const out: Value[] = [];
    if (this.peek() === close) { this.i++; return out; }
    for (;;) {
      out.push(this.expr());
      if (this.peek() === ',') { this.i++; continue; }
      this.take(close, `${what} needs a comma between its members and “${close === '>' ? '⟩' : close}” at the end.`);
      return out;
    }
  }
  single(): Value {
    const at = this.at();
    const t = this.peek();
    this.i++;
    if (t === '{') return setOf(this.list('}', 'A set'));
    if (t === '∅') return setOf([]);
    if (t === '<') {
      const of = this.list('>', 'A pair');
      if (of.length < 2) throw new SetError('A pair needs two things.', at);
      return { k: 'tuple', of };
    }
    if (t === '(') { const v = this.expr(); this.take(')', 'The bracket has to be closed.'); return v; }
    if (t === '𝒫' || (t === 'P' && this.peek() === '(' && !('P' in this.names))) {
      this.worked = true;
      this.take('(', 'After 𝒫 comes a set in brackets.');
      const s = this.asSet(this.expr(), at);
      this.take(')', 'The bracket after 𝒫 has to be closed.');
      if (s.of.length > 12) throw new SetError(`A set with ${s.of.length} members has ${2 ** s.of.length} parts, too many to write out.`, at);
      return setOf(Array.from({ length: 2 ** s.of.length }, (_, m) => setOf(s.of.filter((__, i) => (m >> i) & 1))));
    }
    if (t !== undefined && /^[A-Za-z0-9]/.test(t)) {
      if (Object.hasOwn(this.names, t)) { this.worked = true; return this.names[t]; }
      if (/^[A-Z]/.test(t)) throw new SetError(`Nothing says what ${t} is.`, at);
      return atom(t);
    }
    throw new SetError(t === undefined ? 'It ends too early.' : `“${t}” can’t come here.`, at);
  }
}

/** Works a set out. `plain` allows only what's written out: no ∪, 𝒫 or names of sets. */
export function evaluate(text: string, names: Names = {}, plain = false): Value {
  if (!text.trim()) throw new SetError('Write a set first.');
  const r = new Reader(tokens(text), names, text.length);
  const v = r.expr();
  if (r.i < r.toks.length) throw new SetError(`“${r.peek()}” can’t come here.`, r.at());
  if (plain && r.worked) throw new SetError('Write it out: only braces, commas and pairs, without ∪, ∩, \\, × or 𝒫.');
  return v;
}

// ---------- statements ----------

const RELATIONS = ['∈', '∉', '⊆', '⊊', '⊈', '⊄', '=', '≠'];
type Test = { say: (names: string[]) => string; holds: (v: Value[]) => string | null; sets: number };

const pairs = (v: Value): [Value, Value][] | null => (v.k === 'set' && v.of.every((p) => p.k === 'tuple' && p.of.length === 2) ? v.of.map((p) => (p as { of: Value[] }).of as [Value, Value]) : null);
const NOT_PAIRS = 'It has to be a set of pairs, like {⟨1, a⟩, ⟨2, b⟩}.';
const p = (x: Value, y: Value) => `⟨${show(x)}, ${show(y)}⟩`;
const members = (v: Value) => (v.k === 'set' ? v.of : []);

/** Facts about functions and relations, each with the reason it fails. */
const TESTS: Record<string, Test> = {
  relation: { sets: 2, say: ([r, a]) => `${r} is a relation on ${a}`, holds: ([r, a]) => {
    const ps = pairs(r); if (!ps) return NOT_PAIRS;
    const out = ps.flat().find((x) => !has(a as Value & { k: 'set' }, x));
    return out ? `${show(out)} isn’t in the set.` : null;
  } },
  function: { sets: 3, say: ([f, a, b]) => `${f} is a function from ${a} to ${b}`, holds: ([f, a, b]) => {
    const ps = pairs(f); if (!ps) return NOT_PAIRS;
    for (const [x, y] of ps) {
      if (!has(a as Value & { k: 'set' }, x)) return `${show(x)} isn’t in the set it starts from.`;
      if (!has(b as Value & { k: 'set' }, y)) return `${show(y)} isn’t in the set it goes to.`;
    }
    for (const x of members(a)) {
      const ys = ps.filter(([u]) => same(u, x)).map(([, y]) => y);
      if (!ys.length) return `${show(x)} gets no value.`;
      if (ys.length > 1) return `${show(x)} gets more than one value: ${ys.map(show).join(' and ')}.`;
    }
    return null;
  } },
  injective: { sets: 1, say: ([f]) => `${f} is one-to-one`, holds: ([f]) => {
    const ps = pairs(f); if (!ps) return NOT_PAIRS;
    for (const [x, y] of ps) { const o = ps.find(([u, w]) => !same(u, x) && same(w, y)); if (o) return `${show(x)} and ${show(o[0])} both go to ${show(y)}.`; }
    return null;
  } },
  surjective: { sets: 2, say: ([f, b]) => `${f} is onto ${b}`, holds: ([f, b]) => {
    const ps = pairs(f); if (!ps) return NOT_PAIRS;
    const left = members(b).find((y) => !ps.some(([, w]) => same(w, y)));
    return left ? `Nothing goes to ${show(left)}.` : null;
  } },
  reflexive: { sets: 2, say: ([r, a]) => `${r} is reflexive on ${a}`, holds: ([r, a]) => {
    if (!pairs(r)) return NOT_PAIRS;
    const x = members(a).find((y) => !has(r as Value & { k: 'set' }, { k: 'tuple', of: [y, y] }));
    return x ? `${p(x, x)} is missing.` : null;
  } },
  symmetric: { sets: 1, say: ([r]) => `${r} is symmetric`, holds: ([r]) => {
    const ps = pairs(r); if (!ps) return NOT_PAIRS;
    const x = ps.find(([a, b]) => !ps.some(([c, d]) => same(a, d) && same(b, c)));
    return x ? `${p(...x)} is in it but ${p(x[1], x[0])} isn’t.` : null;
  } },
  antisymmetric: { sets: 1, say: ([r]) => `${r} is antisymmetric`, holds: ([r]) => {
    const ps = pairs(r); if (!ps) return NOT_PAIRS;
    const x = ps.find(([a, b]) => !same(a, b) && ps.some(([c, d]) => same(a, d) && same(b, c)));
    return x ? `${p(...x)} and ${p(x[1], x[0])} are both in it.` : null;
  } },
  transitive: { sets: 1, say: ([r]) => `${r} is transitive`, holds: ([r]) => {
    const ps = pairs(r); if (!ps) return NOT_PAIRS;
    for (const [a, b] of ps) for (const [c, d] of ps) if (same(b, c) && !ps.some(([u, w]) => same(u, a) && same(w, d))) return `${p(a, b)} and ${p(b, d)} are in it but ${p(a, d)} isn’t.`;
    return null;
  } },
};

/** Splits at the relation, or null for a named fact such as `function(f, A, B)`. */
function split(text: string): [string, string, string] | null {
  let deep = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ('({⟨'.includes(c)) deep++;
    else if (')}⟩'.includes(c)) deep--;
    else if (deep === 0 && RELATIONS.includes(c)) return [text.slice(0, i), c, text.slice(i + 1)];
  }
  return null;
}
const named = (text: string): [Test, string[]] | null => {
  const m = /^\s*(not\s+)?([a-z]+)\(([^()]*)\)\s*$/.exec(text);
  const t = m && TESTS[m[2]];
  if (!m || !t) return null;
  const args = m[3].split(',').map((s) => s.trim());
  if (args.length !== t.sets) throw new SetError(`${m[2]} takes ${t.sets}`);
  return [m[1] ? { ...t, say: (n) => t.say(n).replace(' is ', ' isn’t '), holds: (v) => (t.holds(v) === null ? 'But it is.' : t.holds(v) === NOT_PAIRS ? NOT_PAIRS : null) } : t, args];
};

/** A fact in words, for the list of what's asked: `not transitive(R)` reads "R isn’t transitive". */
export function sayFact(text: string): string {
  const n = named(text);
  return n ? n[0].say(n[1]) : text.trim();
}

/** Null when the statement is true; otherwise why it isn't. */
export function wrong(text: string, names: Names = {}): string | null {
  const n = named(text);
  if (n) return n[0].holds(n[1].map((a) => evaluate(a, names)));
  const s = split(text);
  if (!s) throw new SetError('That isn’t a statement: it needs ∈, ⊆ or =.');
  const [l, r] = [evaluate(s[0], names), evaluate(s[2], names)];
  const set = (v: Value, what: string) => { if (v.k !== 'set') throw new SetError(`${show(v)} isn’t a set, so nothing can be ${what} it.`); return v; };
  const part = (a: Value, b: Value) => { const [x, y] = [set(a, 'a part of'), set(b, 'a part of')]; return x.of.find((v) => !has(y, v)); };
  const [L, R] = [show(l), show(r)];
  switch (s[1]) {
    case '∈': return has(set(r, 'in'), l) ? null : `${L} isn’t in ${R}.`;
    case '∉': return has(set(r, 'in'), l) ? `${L} is in ${R}.` : null;
    case '=': return same(l, r) ? null : `One side is ${L}, the other ${R}.`;
    case '≠': return same(l, r) ? `Both sides are ${L}.` : null;
    case '⊆': { const x = part(l, r); return x ? `${show(x)} is in ${L} but not in ${R}.` : null; }
    case '⊊': { const x = part(l, r); return x ? `${show(x)} is in ${L} but not in ${R}.` : same(l, r) ? `They’re the same set, ${L}.` : null; }
    default: return part(l, r) ? null : `Everything in ${L} is in ${R}.`;
  }
}
