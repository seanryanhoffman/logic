import { Slip } from './machine';

/**
 * Parsing expression grammars, in the notation of camxes:
 *
 *   number <- "-"? [0-9]+
 *   list   <- item ("," item)*  / "none"
 *
 * Choices are tried in order and the first that fits is taken for good. Each rule is worked out at
 * most once at each place, so the time only grows with the length of the text.
 */
export type Peg =
  | { op: 'text'; text: string }
  | { op: 'class'; text: string; not: boolean; ranges: [number, number][] }
  | { op: 'any' }
  | { op: 'rule'; name: string; line: number }
  | { op: 'all' | 'first'; of: Peg[] }
  | { op: 'star' | 'plus' | 'maybe' | 'and' | 'not'; of: Peg };
export interface PegGrammar { start: string; rules: Map<string, Peg> }
export interface PegTree { rule: string; from: number; to: number; kids: PegTree[] }

interface Sign { t: string; v: string; line: number }

function signsOf(text: string): Sign[] {
  const out: Sign[] = [];
  text.split('\n').forEach((row, i) => {
    const line = i + 1;
    let s = row;
    while ((s = s.trimStart())) {
      if (s[0] === '#') break;
      let m: RegExpExecArray | null;
      if ((m = /^(<-|←)/.exec(s))) out.push({ t: '<-', v: '', line });
      else if ((m = /^"((?:[^"\\]|\\.)*)"|^'((?:[^'\\]|\\.)*)'/.exec(s))) out.push({ t: 'text', v: plain(m[1] ?? m[2]!), line });
      else if ((m = /^\[((?:[^\]\\]|\\.)*)\]/.exec(s))) out.push({ t: 'class', v: m[1]!, line });
      else if ((m = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(s))) out.push({ t: 'name', v: m[0], line });
      else if ((m = /^[/()*+?&!.]/.exec(s))) out.push({ t: m[0], v: '', line });
      else if (/^["'[]/.test(s)) throw new Slip(`This \`${s[0]}\` isn’t closed.`, line);
      else if (s[0] === '|') throw new Slip('Choices are separated by `/` here, not by `|`.', line);
      else throw new Slip(`\`${s[0]}\` doesn’t belong in these rules.${/\d/.test(s[0]!) ? ' Put quotes around what’s to be read.' : ''}`, line);
      s = s.slice(m[0].length);
    }
  });
  return out;
}
const plain = (s: string) => s.replace(/\\(?:u([0-9a-fA-F]{4})|(.))/g, (_, code: string | undefined, c: string) => (code ? String.fromCharCode(parseInt(code, 16)) : ({ n: '\n', t: '\t', r: '\r' })[c] ?? c));

export function readPeg(text: string): PegGrammar {
  const signs = signsOf(text);
  let i = 0;
  const rules = new Map<string, Peg>();
  const line = () => (signs[i] ?? signs.at(-1))?.line ?? 1;
  const begins = () => signs[i]?.t === 'name' && signs[i + 1]?.t === '<-';
  const choice = (): Peg => {
    const of = [all()];
    while (signs[i]?.t === '/') { i++; of.push(all()); }
    return of.length === 1 ? of[0]! : { op: 'first', of };
  };
  const all = (): Peg => {
    const of: Peg[] = [];
    while (signs[i] && !begins() && !['/', ')', '<-'].includes(signs[i]!.t)) of.push(prefixed());
    if (!of.length) throw new Slip('Something is missing here: a choice with nothing in it.', line());
    return of.length === 1 ? of[0]! : { op: 'all', of };
  };
  const prefixed = (): Peg => {
    const t = signs[i]!.t;
    if (t === '&' || t === '!') { i++; if (!signs[i]) throw new Slip(`What comes after \`${t}\`?`, line()); return { op: t === '&' ? 'and' : 'not', of: repeated() }; }
    return repeated();
  };
  const repeated = (): Peg => {
    let e = unit();
    for (let t; (t = signs[i]?.t) && '*+?'.includes(t); i++) e = { op: t === '*' ? 'star' : t === '+' ? 'plus' : 'maybe', of: e };
    return e;
  };
  const unit = (): Peg => {
    const s = signs[i++]!;
    if (s.t === 'text') return { op: 'text', text: s.v };
    if (s.t === 'name') return { op: 'rule', name: s.v, line: s.line };
    if (s.t === '.') return { op: 'any' };
    if (s.t === 'class') {
      const not = s.v[0] === '^';
      const cs = [...plain(s.v.slice(not ? 1 : 0))].map((c) => c.codePointAt(0)!);
      const ranges: [number, number][] = [];
      for (let k = 0; k < cs.length; k++) { if (cs[k + 1] === 45 && k + 2 < cs.length) { ranges.push([cs[k]!, cs[k + 2]!]); k += 2; } else ranges.push([cs[k]!, cs[k]!]); }
      return { op: 'class', text: s.v, not, ranges };
    }
    if (s.t === '(') {
      const e = choice();
      if (signs[i++]?.t !== ')') throw new Slip('A bracket isn’t closed.', s.line);
      return e;
    }
    throw new Slip(`\`${s.t}\` needs something before it.`, s.line);
  };
  while (i < signs.length) {
    if (!begins()) throw new Slip(signs[i]!.t === ')' ? 'There’s a `)` too many.' : 'A rule begins with its name and `<-`, as in `number <- [0-9]+`.', line());
    const name = signs[i]!.v;
    if (rules.has(name)) throw new Slip(`There are two rules called \`${name}\`. Join them with \`/\`.`, line());
    i += 2;
    rules.set(name, choice());
  }
  if (!rules.size) throw new Slip('There are no rules yet.');
  const check = (p: Peg) => {
    if (p.op === 'rule' && !rules.has(p.name)) throw new Slip(`There’s no rule called \`${p.name}\`. For the text itself, put quotes around it.`, p.line);
    if ('of' in p) (Array.isArray(p.of) ? p.of : [p.of]).forEach(check);
  };
  rules.forEach(check);
  return { start: [...rules.keys()][0]!, rules };
}

export interface PegRun {
  /** The tree, if the whole text was read. */
  tree: PegTree | null;
  /** How far the first rule came, or null if it doesn't fit even the beginning. */
  read: number | null;
  /** The furthest place at which anything was tried: most mistakes are there. */
  furthest: number;
  /** How often a rule was worked out. */
  tries: number;
}

export function runPeg(g: PegGrammar, text: string, start = g.start): PegRun {
  const known = new Map<string, Map<number, PegTree | null | 'open'>>();
  let furthest = 0;
  let tries = 0;
  const rule = (name: string, at: number): PegTree | null => {
    let here = known.get(name);
    if (!here) known.set(name, (here = new Map()));
    const k = here.get(at);
    if (k === 'open') throw new Slip(`\`${name}\` begins with itself, so it goes round for ever without reading anything.`);
    if (k !== undefined) return k;
    here.set(at, 'open');
    tries++;
    const kids: PegTree[] = [];
    const to = go(g.rules.get(name)!, at, kids);
    const tree = to < 0 ? null : { rule: name, from: at, to, kids };
    here.set(at, tree);
    return tree;
  };
  /** The place after it, or -1. */
  const go = (p: Peg, at: number, kids: PegTree[]): number => {
    if (at > furthest) furthest = at;
    switch (p.op) {
      case 'text': return text.startsWith(p.text, at) ? at + p.text.length : -1;
      case 'any': return at < text.length ? at + 1 : -1;
      case 'class': {
        if (at >= text.length) return -1;
        const c = text.charCodeAt(at);
        return p.ranges.some(([a, b]) => a <= c && c <= b) !== p.not ? at + 1 : -1;
      }
      case 'rule': { const t = rule(p.name, at); if (t) kids.push(t); return t ? t.to : -1; }
      case 'all': {
        const had = kids.length;
        for (const q of p.of) { at = go(q, at, kids); if (at < 0) { kids.length = had; return -1; } }
        return at;
      }
      case 'first':
        for (const q of p.of) { const to = go(q, at, kids); if (to >= 0) return to; }
        return -1;
      case 'maybe': { const to = go(p.of, at, kids); return to < 0 ? at : to; }
      case 'and': case 'not': {
        const fits = go(p.of, at, []) >= 0;
        return fits === (p.op === 'and') ? at : -1;
      }
      default: {
        let n = 0;
        for (;; n++) { const to = go(p.of, at, kids); if (to < 0) break; if (to === at) { n++; break; } at = to; }
        return p.op === 'plus' && !n ? -1 : at;
      }
    }
  };
  const t = rule(start, 0);
  return { tree: t && t.to === text.length ? t : null, read: t ? t.to : null, furthest, tries };
}
