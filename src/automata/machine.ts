/**
 * Machines with states, written one arrow a line. The same notation serves three kinds:
 *
 *   start A              A a -> B              a plain machine
 *   accept B C           A a -> B push X       one with a stack
 *   A a,b -> B           A 0 -> 1 R B          one with a tape (Turing machine)
 *
 * ε stands for "without reading". A missing arrow means that the word isn't taken.
 */
export const EMPTY = 'ε';
export const BLANK = '_';

export class Slip extends Error {
  constructor(message: string, readonly line = 0) { super(message); }
}

export interface Arrow { from: string; read: string; to: string; line: number; pop?: string; push?: string; write?: string; move?: 'L' | 'R' | 'S' }
export interface Machine { states: string[]; start: string; accept: Set<string>; arrows: Arrow[] }
export type MachineForm = 'dfa' | 'nfa' | 'stack' | 'turing';

const NAME = /^[\p{L}\p{N}_']+$/u;
const MOST_STATES = 60;

export function readMachine(text: string, form: MachineForm): Machine {
  const states: string[] = [];
  const seen = (s: string, line: number) => {
    if (!NAME.test(s)) throw new Slip(`\`${s}\` can’t be the name of a state. Use letters and digits.`, line);
    if (!states.includes(s)) states.push(s);
    return s;
  };
  let start = '';
  const accept = new Set<string>();
  const arrows: Arrow[] = [];
  text.split('\n').forEach((raw, i) => {
    const line = i + 1;
    const t = raw.replace(/#.*$/, '').replaceAll('→', '->').trim();
    if (!t) return;
    if (!t.includes('->')) {
      const [word, ...names] = t.replace(/[:,]/g, ' ').split(/\s+/);
      if (word === 'start') {
        if (names.length !== 1) throw new Slip('`start` needs exactly one state.', line);
        if (start) throw new Slip('There can be only one start.', line);
        start = seen(names[0]!, line);
      } else if (word === 'accept') names.forEach((n) => accept.add(seen(n, line)));
      else throw new Slip('A line is `start …`, `accept …`, or an arrow such as `A a -> B`.', line);
      return;
    }
    const [left, right, more] = t.split('->').map((s) => s.trim());
    if (more !== undefined) throw new Slip('Only one arrow on a line.', line);
    const l = left!.replace(/\s*,\s*/g, ',').split(/\s+/);
    if (l.length !== 2 || !l[1]) throw new Slip('Before the arrow come a state and what’s read, as in `A a -> B`.', line);
    const from = seen(l[0]!, line);
    const reads = l[1].split(',').map((r) => (r === 'eps' ? EMPTY : r));
    for (const r of reads) if ([...r].length !== 1) throw new Slip(r ? `\`${r}\` is more than one letter. An arrow reads one letter; put a comma between several that lead the same way.` : 'There’s a comma with nothing beside it.', line);
    const r = right!.split(/\s+/).filter(Boolean);
    if (!r.length) throw new Slip('Where does this arrow lead? Write a state after `->`.', line);
    for (const read of reads) {
      if (form === 'turing') {
        const [move, to, write] = r.length === 3 ? [r[1]!, r[2]!, r[0]!] : [r[0]!, r[1] ?? '', undefined];
        if (r.length > 3 || r.length < 2 || !/^[LRS]$/.test(move)) throw new Slip('After the arrow come what’s written, `L`, `R` or `S`, and the next state, as in `A 0 -> 1 R B`.', line);
        if (write !== undefined && [...write].length !== 1) throw new Slip('Only one letter fits in a square.', line);
        if (read === EMPTY) throw new Slip('This machine always reads the square it stands on. An empty square is `_`.', line);
        arrows.push({ from, read, to: seen(to, line), line, write: write ?? read, move: move as 'L' });
        continue;
      }
      const to = seen(r[0]!, line);
      const arrow: Arrow = { from, read, to, line };
      const rest = r.slice(1);
      if (rest.length && form !== 'stack') throw new Slip(`After the arrow comes only a state. What’s \`${rest.join(' ')}\`?`, line);
      while (rest.length) {
        const [what, sign] = rest.splice(0, 2);
        if ((what !== 'push' && what !== 'pop') || !sign || [...sign].length !== 1) throw new Slip('After the state you can write `push X` or `pop X`, with one letter.', line);
        if (arrow[what] || (what === 'pop' && arrow.push)) throw new Slip('At most one `pop` and then one `push` on a line.', line);
        arrow[what] = sign;
      }
      arrows.push(arrow);
    }
  });
  if (!start) throw new Slip('Which state does it begin in? Write `start` and a state on a line.');
  if (states.length > MOST_STATES) throw new Slip(`That’s ${states.length} states; at most ${MOST_STATES} are possible here.`);
  if (form === 'dfa') {
    const e = arrows.find((a) => a.read === EMPTY);
    if (e) throw new Slip('This machine has to read a letter for every step, so there’s no `ε` here.', e.line);
  }
  if (form === 'dfa' || form === 'turing') {
    for (const [i, a] of arrows.entries()) {
      const b = arrows.findIndex((x) => x.from === a.from && x.read === a.read);
      if (b < i) throw new Slip(`Two arrows leave \`${a.from}\` with \`${a.read}\`. This machine must always know which way to go.`, a.line);
    }
  }
  return { states, start, accept, arrows };
}

export function writeMachine(m: Machine): string {
  const lines = new Map<string, string[]>();
  for (const a of m.arrows) {
    const after = a.move ? `${a.write === a.read ? '' : `${a.write} `}${a.move} ${a.to}` : [a.to, a.pop && `pop ${a.pop}`, a.push && `push ${a.push}`].filter(Boolean).join(' ');
    const key = `${a.from}\n${after}`;
    lines.set(key, [...(lines.get(key) ?? []), a.read]);
  }
  return [`start ${m.start}`, ...(m.accept.size ? [`accept ${m.states.filter((s) => m.accept.has(s)).join(' ')}`] : []), ...[...lines].map(([k, reads]) => { const [from, after] = k.split('\n'); return `${from} ${reads.join(',')} -> ${after}`; })].join('\n');
}

// Plain machines

/** Every state that can be reached from these without reading. In the order of the machine's states. */
export function closure(m: Machine, from: Iterable<string>): string[] {
  const all = new Set(from);
  for (const s of all) for (const a of m.arrows) if (a.from === s && a.read === EMPTY) all.add(a.to);
  return m.states.filter((s) => all.has(s));
}
export const step = (m: Machine, at: string[], letter: string): string[] => closure(m, m.arrows.filter((a) => a.read === letter && at.includes(a.from)).map((a) => a.to));

/** Where it can be at the beginning and after each letter. */
export function walk(m: Machine, word: string[]): string[][] {
  const path = [closure(m, [m.start])];
  for (const l of word) path.push(step(m, path.at(-1)!, l));
  return path;
}
export const takes = (m: Machine, word: string[]): boolean => walk(m, word).at(-1)!.some((s) => m.accept.has(s));

export const lettersOf = (m: Machine): string[] => [...new Set(m.arrows.map((a) => a.read))].filter((l) => l !== EMPTY).sort();

/** A machine with exactly one arrow for every state and letter. `sets` says which states of the old one each new state stands for. */
export interface Table { letters: string[]; next: number[][]; accept: boolean[]; sets: string[][] }

export function subsets(m: Machine, letters: string[]): Table {
  const index = new Map<string, number>();
  const sets: string[][] = [];
  const at = (s: string[]) => {
    const k = s.join(' ');
    if (!index.has(k)) { index.set(k, sets.length); sets.push(s); }
    return index.get(k)!;
  };
  at(closure(m, [m.start]));
  const next: number[][] = [];
  for (let i = 0; i < sets.length; i++) {
    if (sets.length > 4000) throw new Slip('Taken apart, this machine has thousands of states. That’s too many to compare.');
    next.push(letters.map((l) => at(step(m, sets[i]!, l))));
  }
  return { letters, next, accept: sets.map((s) => s.some((x) => m.accept.has(x))), sets };
}

/** The shortest word that one takes and the other doesn't, or null if they're the same language. */
export function difference(a: Machine, b: Machine, letters: string[]): { word: string[]; first: boolean } | null {
  const [x, y] = [subsets(a, letters), subsets(b, letters)];
  const from = new Map<string, { back: string; letter: string } | null>([['0 0', null]]);
  const todo: [number, number][] = [[0, 0]];
  for (const [i, j] of todo) {
    if (x.accept[i] !== y.accept[j]) {
      const word: string[] = [];
      for (let at = from.get(`${i} ${j}`); at; at = from.get(at.back)) word.unshift(at.letter);
      return { word, first: x.accept[i]! };
    }
    letters.forEach((letter, k) => {
      const to: [number, number] = [x.next[i]![k]!, y.next[j]![k]!];
      const key = to.join(' ');
      if (!from.has(key)) { from.set(key, { back: `${i} ${j}`, letter }); todo.push(to); }
    });
  }
  return null;
}

const named = (t: Table, names: string[], keep: (i: number) => boolean): Machine => {
  const states = names.filter((_, i) => keep(i));
  const arrows: Arrow[] = [];
  t.next.forEach((row, i) => { if (keep(i)) row.forEach((j, k) => { if (keep(j)) arrows.push({ from: names[i]!, read: t.letters[k]!, to: names[j]!, line: 0 }); }); });
  return { states, start: names[0]!, accept: new Set(names.filter((_, i) => keep(i) && t.accept[i])), arrows };
};

/** States from which some word is still taken. */
function alive(t: Table): boolean[] {
  const ok = [...t.accept];
  for (let again = true; again;) {
    again = false;
    t.next.forEach((row, i) => { if (!ok[i] && row.some((j) => ok[j])) { ok[i] = true; again = true; } });
  }
  return ok;
}

/** The guesses turned into sets: each new state is a set of old ones, named by joining their names. The empty set is left out. */
export function determinize(m: Machine, letters = lettersOf(m)): Machine {
  const t = subsets(m, letters);
  const names = t.sets.map((s) => (s.every((x) => [...x].length === 1) ? s.join('') : s.join('_')));
  return named(t, names, (i) => i === 0 || t.sets[i]!.length > 0);
}

/** The smallest machine for the same words. The state from which nothing is taken any more is left out unless `whole`. */
export function smallest(m: Machine, letters = lettersOf(m), whole = false): Machine {
  const t = subsets(m, letters);
  let group = t.accept.map(Number);
  for (;;) {
    const keys = t.next.map((row, i) => [group[i], ...row.map((j) => group[j])].join(' '));
    const ids = [...new Set(keys)];
    const now = keys.map((k) => ids.indexOf(k));
    if (new Set(now).size === new Set(group).size) break;
    group = now;
  }
  // One state for each group, numbered in the order in which they're reached.
  const order: number[] = [group[0]!];
  const rep = new Map([[group[0]!, 0]]);
  for (const g of order) for (const j of t.next[rep.get(g)!]!) if (!rep.has(group[j]!)) { rep.set(group[j]!, j); order.push(group[j]!); }
  const small: Table = { letters, sets: [], next: order.map((g) => t.next[rep.get(g)!]!.map((j) => order.indexOf(group[j]!))), accept: order.map((g) => t.accept[rep.get(g)!]!) };
  const ok = alive(small);
  const keep = (i: number) => whole || i === 0 || ok[i]!;
  let n = 0;
  return named(small, order.map((_, i) => (keep(i) ? String(++n) : `x${i}`)), keep);
}

/** Both machines at once: takes a word if `rule` says so about what the two say. */
export function both(a: Machine, b: Machine, letters: string[], rule: (x: boolean, y: boolean) => boolean): Machine {
  const [x, y] = [subsets(a, letters), subsets(b, letters)];
  const pairs: [number, number][] = [[0, 0]];
  const at = (i: number, j: number) => { let k = pairs.findIndex((p) => p[0] === i && p[1] === j); if (k < 0) k = pairs.push([i, j]) - 1; return k; };
  const next: number[][] = [];
  for (let k = 0; k < pairs.length; k++) next.push(letters.map((_, l) => at(x.next[pairs[k]![0]]![l]!, y.next[pairs[k]![1]]![l]!)));
  return named({ letters, next, accept: pairs.map(([i, j]) => rule(x.accept[i]!, y.accept[j]!)), sets: [] }, pairs.map((_, i) => String(i + 1)), () => true);
}

// Machines with a stack. A word is taken when it's been read, the state accepts, and the stack is empty.

export interface StackStep { state: string; left: string[]; stack: string[]; arrow: Arrow | null }

/** A way to take the word, or null if there's none. */
export function runStack(m: Machine, word: string[]): StackStep[] | null {
  type Node = StackStep & { back: Node | null };
  const start: Node = { state: m.start, left: word, stack: [], arrow: null, back: null };
  const seen = new Set<string>();
  const deep = 2 * word.length + 8;
  const todo: Node[] = [start];
  for (const n of todo) {
    if (!n.left.length && !n.stack.length && m.accept.has(n.state)) {
      const path: StackStep[] = [];
      for (let at: Node | null = n; at; at = at.back) path.unshift({ state: at.state, left: at.left, stack: at.stack, arrow: at.arrow });
      return path;
    }
    if (todo.length > 60_000) return null;
    for (const a of m.arrows) {
      if (a.from !== n.state || (a.read !== EMPTY && a.read !== n.left[0]) || (a.pop && n.stack.at(-1) !== a.pop)) continue;
      const stack = [...(a.pop ? n.stack.slice(0, -1) : n.stack), ...(a.push ? [a.push] : [])];
      const left = a.read === EMPTY ? n.left : n.left.slice(1);
      const key = `${a.to}|${left.length}|${stack.join('')}`;
      if (stack.length > deep || seen.has(key)) continue;
      seen.add(key);
      todo.push({ state: a.to, left, stack, arrow: a, back: n });
    }
  }
  return null;
}

// Turing machines. The tape goes on in both directions, and is blank where nothing was written.

export interface TapeStep { state: string; tape: string[]; at: number }
export interface TapeRun { steps: TapeStep[]; count: number; end: 'yes' | 'no' | 'endless'; /** What's on the tape at the end, without the blanks around it. */ tape: string }

export function runTape(m: Machine, word: string[], most = 20_000, keep = 400): TapeRun {
  let tape = word.length ? [...word] : [BLANK];
  let at = 0;
  let state = m.start;
  const go = new Map(m.arrows.map((a) => [`${a.from} ${a.read}`, a]));
  const steps: TapeStep[] = [{ state, tape: [...tape], at }];
  let count = 0;
  let end: TapeRun['end'] = 'endless';
  while (count < most) {
    const a = m.accept.has(state) ? undefined : go.get(`${state} ${tape[at]}`);
    if (!a) { end = m.accept.has(state) ? 'yes' : 'no'; break; }
    count++;
    tape[at] = a.write!;
    state = a.to;
    if (a.move === 'R' && ++at === tape.length) tape.push(BLANK);
    if (a.move === 'L' && --at < 0) { tape = [BLANK, ...tape]; at = 0; }
    if (steps.length < keep) steps.push({ state, tape: [...tape], at });
  }
  return { steps, count, end, tape: tape.join('').replace(/^_+|_+$/g, '') };
}
