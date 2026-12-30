import type { CrackCard, DefendCard, FillCard, IntruderCard, LessonBlock, SecureCard, Target, WallCard } from '../engine/types';
import type { Judged } from '../meta/cards';
import { MOST, readProto, search, searching, worldWith, type Proto, type ProtoError, type Search } from './enemy';
import { bytesOf, fill, memoryErrors, reached, tale, type Filled } from './memory';
import { best, cheapest, leaves, readTree, spent, type Measure, type Node } from './tree';
import { compare, idle, readWall, sayPacket, type Difference, type Names, type Wall, type WallError } from './wall';

// Grading for the cards of Course 18. Everything is worked out from what the card gives.

// ---------- memory ----------

export function judgeFill(card: Pick<FillCard, 'memory' | 'want' | 'keep'>, typed: string): { verdict: Judged; filled?: Filled } {
  const { bytes, error } = bytesOf(typed);
  if (error) return { verdict: { ok: null, says: error } };
  const f = fill(card.memory, bytes);
  const spoiled = (card.keep ?? []).filter((k) => f.slots.some((s) => s.slot.name === k && s.bytes.some((x, i) => x !== s.was[i])));
  if (card.want.every((w) => reached(f, w))) return spoiled.length ? { verdict: { ok: false, says: `That does it, but it also changes \`${spoiled[0]}\`.` }, filled: f } : { verdict: { ok: true }, filled: f };
  return { verdict: { ok: false, says: tale(card.memory, f) }, filled: f };
}
export function fillErrors(card: FillCard): string[] {
  const e = memoryErrors(card.memory);
  if (e.length) return e;
  if (!card.want?.length) return ['wants nothing'];
  for (const w of card.want) if ('back' in w ? !card.memory.places?.[w.back] : !card.memory.stack.some((s) => s.name === w.slot)) e.push(`there’s no ${'back' in w ? w.back : w.slot}`);
  if (judgeFill(card, card.solution).verdict.ok !== true) e.push('the solution doesn’t do it');
  for (const o of ['', 'hello', ...(card.others ?? [])]) if (judgeFill(card, o).verdict.ok !== false) e.push(`“${o}” ${judgeFill(card, o).verdict.ok ? 'does it too' : 'can’t be read'}`);
  return e;
}

// ---------- protocols ----------

const first = (e: readonly ProtoError[]) => (e.length ? [`line ${e[0]!.line}: ${e[0]!.message}`] : []);
export function intruderErrors(card: IntruderCard): string[] {
  const { proto, errors } = readProto(card.protocol.join('\n'));
  if (errors.length) return first(errors);
  if (!proto.goals.length) return ['the protocol says nothing about what has to hold'];
  if (!card.only?.length) return ['needs only: the conversations that are going on'];
  worldWith(proto, card.only);
  const s = search(proto, { only: card.only });
  return s.attack ? [] : ['the enemy can’t win here'];
}
export const secureText = (card: Pick<SecureCard, 'goals'>, messages: string) => `${messages.trimEnd()}\n${card.goals.join('\n')}`;
const USES: Record<string, [RegExp, string]> = { pk: [/pk\(/, 'public keys'], sk: [/sk\(/, 'signatures'], k: [/(^|[^ps])k\(/, 'keys that two share from the start'], h: [/\bh\(/, 'fingerprints'], g: [/g\^/, 'powers'], S: [/\bS\b/, 'a server'] };
export const cannotUse = (w: readonly string[]) => w.map((x) => USES[x]![1]).join(' and ');
/** What's wrong before the search begins, or the protocol to search. */
export function beforeSearch(card: Pick<SecureCard, 'goals' | 'most' | 'without'>, messages: string): { verdict: Judged; errors: ProtoError[] } | { proto: Proto } {
  const lines = messages.split('\n'), extra = lines.findIndex((l) => /^\s*(secret|lost)\b|\bknows\b/.test(l.replace(/#.*/, '')));
  if (extra >= 0) return { verdict: { ok: null, says: '' }, errors: [{ line: extra + 1, message: 'What has to hold is already given. Write only messages here.' }] };
  const { proto, errors } = readProto(secureText(card, messages));
  if (errors.length) return { verdict: { ok: null, says: '' }, errors: errors.map((e) => ({ ...e, line: Math.min(e.line, lines.length) })) };
  if (card.most && proto.messages.length > card.most) return { verdict: { ok: false, says: `That’s ${proto.messages.length} messages. It works with ${card.most}.` }, errors: [] };
  const used = card.without?.find((w) => USES[w]![0].test(messages.replace(/#.*/gm, '')));
  if (used) return { verdict: { ok: false, says: `Here you have to do without ${USES[used]![1]}.` }, errors: [] };
  return { proto };
}
export const afterSearch = (s: Search): Judged => (s.attack ? { ok: false, says: `The enemy gets through. ${s.attack.broken.says}` } : s.whole ? { ok: true } : { ok: null, says: 'Too many situations to search through to be sure — try a shorter protocol.' });
export function judgeSecure(card: SecureCard, messages: string): { verdict: Judged; errors: ProtoError[]; found?: Search } {
  const b = beforeSearch(card, messages);
  if ('verdict' in b) return b;
  const found = search(b.proto, { runs: card.runs });
  return { verdict: afterSearch(found), errors: [], found };
}
export function secureErrors(card: SecureCard): string[] {
  const e: string[] = [];
  if (!card.goals?.length) return ['has no goals'];
  for (const w of card.without ?? []) if (!USES[w]) return [`without: there’s no ${w}`];
  const own = judgeSecure(card, card.solution.join('\n'));
  if (!own.verdict.ok) e.push(`the solution fails: ${own.errors[0]?.message ?? (own.verdict.ok ? '' : own.verdict.says)}`);
  else if (!own.found!.whole) e.push(`the search doesn’t get to the end (${MOST})`);
  const start = judgeSecure(card, card.start.join('\n'));
  if (start.verdict.ok) e.push('the start is already safe');
  (card.others ?? []).forEach((o, i) => { const j = judgeSecure(card, o.join('\n')); if (j.verdict.ok !== false) e.push(`the wrong protocol ${i + 1} ${j.verdict.ok ? 'passes' : `can’t be read: ${j.errors[0]?.message}`}`); });
  return e;
}
export { search, searching };

// ---------- firewalls ----------

export interface JudgedWall { verdict: Judged; errors: WallError[]; wall?: Wall; difference?: Difference }
export function judgeWall(card: Pick<WallCard, 'names' | 'solution' | 'free' | 'most'>, text: string): JudgedWall {
  const { wall, errors } = readWall(text, card.names);
  if (errors.length) return { verdict: { ok: null, says: '' }, errors };
  const want = readWall(card.solution.join('\n'), card.names).wall, free = card.free && readWall(card.free.join('\n'), card.names).wall;
  const d = compare(wall, want, card.names, free);
  if (d) return { verdict: { ok: false, says: `${sayPacket(d.packet, card.names).replace(/^./, (c) => c.toUpperCase())}: ${d.allow ? 'this gets through, and it mustn’t' : 'this is stopped, and it should get through'}. ${d.by ? `Line ${d.by.line} decides it.` : 'No rule fits it, so the last word counts.'}` }, errors: [], wall, difference: d };
  if (card.most && wall.rules.length > card.most) return { verdict: { ok: false, says: `Right, but ${wall.rules.length} rules are more than it needs. ${card.most === 1 ? 'One is' : `${card.most} are`} enough.` }, errors: [], wall };
  return { verdict: { ok: true }, errors: [], wall };
}
const wallText = (lines: readonly string[], names: Names) => { const { wall, errors } = readWall(lines.join('\n'), names); return { wall, wrong: errors.map((e) => `line ${e.line}: ${e.message}`) }; };
export function wallErrors(card: WallCard): string[] {
  const e = [...wallText(card.solution, card.names).wrong, ...wallText(card.free ?? [], card.names).wrong, ...wallText(card.starter ?? [], card.names).wrong];
  if (e.length) return e;
  if (!judgeWall(card, card.solution.join('\n')).verdict.ok) e.push('the solution fails');
  if (idle(wallText(card.solution, card.names).wall, card.names).length) e.push('the solution has a rule that never decides anything');
  if (judgeWall(card, (card.starter ?? []).join('\n')).verdict.ok) e.push('the start is already right');
  (card.others ?? []).forEach((o, i) => { const j = judgeWall(card, o.join('\n')); if (j.verdict.ok !== false) e.push(`the wrong list ${i + 1} ${j.verdict.ok ? 'passes' : `can’t be read: ${j.errors[0]?.message}`}`); });
  return e;
}

// ---------- attack trees ----------

export const treeOf = (lines: readonly string[]): Node => { const { tree, errors } = readTree(lines.join('\n')); if (errors.length || !tree) throw new Error(`line ${errors[0]?.line}: ${errors[0]?.message}`); return tree; };
export const sayCost = (n: number) => (n === Infinity ? 'impossible' : n.toLocaleString('en-US'));
export function judgeDefend(card: DefendCard, taken: readonly Measure[]): Judged {
  const tree = treeOf(card.tree), way = cheapest(tree, taken);
  if (way.cost < card.atLeast) return { ok: false, says: `There’s still a way for ${sayCost(way.cost)}: ${way.steps.map((s) => s.name).join(', then ')}.` };
  const less = spent(best(tree, card.measures, card.atLeast)!);
  return spent(taken) > less ? { ok: false, says: `That’s safe enough, but it can be had for less than ${spent(taken)}.` } : { ok: true };
}
function measureErrors(tree: Node, m: readonly Measure[]): string[] {
  const names = leaves(tree).map((l) => l.name);
  return m.flatMap((x) => Object.keys(x.makes).filter((k) => !names.includes(k)).map((k) => `${x.name}: there’s no step “${k}”`));
}
export function defendErrors(card: DefendCard): string[] {
  const tree = treeOf(card.tree), e = measureErrors(tree, card.measures);
  if (new Set(leaves(tree).map((l) => l.name)).size !== leaves(tree).length) e.push('two steps have the same name');
  if (cheapest(tree).cost >= card.atLeast) e.push('nothing has to be done');
  const b = best(tree, card.measures, card.atLeast);
  if (!b) e.push('no choice of measures is enough');
  else if (b.length === card.measures.length) e.push('taking everything is the answer');
  return e;
}

// ---------- things to break into ----------

export const put = (program: readonly string[], fields: Target['fields'], typed: readonly string[]) => program.join('\n').replace(/\{\{(\w+)\}\}/g, (all, n: string) => { const i = fields.findIndex((f) => f.name === n); return i < 0 ? all : typed[i] ?? ''; });
/** What a card doesn't allow in what's typed, in lesson markup. */
export function notAllowed(card: Pick<CrackCard, 'without' | 'most'>, typed: readonly string[]): string | null {
  const all = typed.join('\n');
  const bad = card.without?.find((w) => all.toLowerCase().includes(w.toLowerCase()));
  if (bad) return `It has to work without \`${bad}\`.`;
  return card.most && all.length > card.most ? `That’s ${all.length} signs. ${card.most} are enough.` : null;
}
export function targetErrors(t: Target): string[] {
  const e: string[] = [];
  if (!['python', 'sql', 'page'].includes(t.lang)) e.push('lang must be python, sql or page');
  if (!Array.isArray(t.program) || !t.program.length) return ['needs a program'];
  if (!t.fields?.length) return ['needs a field to type in'];
  if (t.lang === 'page' ? !t.test?.length : !t.wins) e.push('doesn’t say when it’s broken');
  if (t.lang !== 'python') for (const f of t.fields) if (!t.program.join('\n').includes(`{{${f.name}}}`)) e.push(`the program doesn’t use {{${f.name}}}`);
  return e;
}
export function crackErrors(card: CrackCard): string[] {
  const e = targetErrors(card.target);
  if (e.length) return e;
  if (!card.done) e.push('needs done: what it means when it works');
  if (card.solution?.length !== card.target.fields.length) e.push('the solution needs a line for every field');
  else if (notAllowed(card, card.solution)) e.push(`the solution isn’t allowed: ${notAllowed(card, card.solution)}`);
  if (!card.others?.length) e.push('needs others: things that don’t work');
  return e;
}

/** What's wrong with a lesson block of Course 18. */
type Keys = 'crack' | 'overrun' | 'enemy' | 'wall' | 'threats' | 'worth';
type OneOf<K> = K extends string ? Extract<LessonBlock, Record<K, unknown>> : never;
export type SecBlock = OneOf<Keys>;
export const isSecBlock = (b: LessonBlock): b is SecBlock => typeof b === 'object' && ['crack', 'overrun', 'enemy', 'wall', 'threats', 'worth'].some((k) => k in b);
export function secBlockErrors(b: SecBlock): string[] {
  if ('crack' in b) return [...targetErrors(b.crack), ...(b.tried && b.tried.length !== b.crack.fields.length ? ['tried needs a line for every field'] : [])];
  if ('overrun' in b) return [...memoryErrors(b.overrun), ...(bytesOf(b.entry ?? '').error ? ['entry can’t be read'] : [])];
  if ('enemy' in b) return first(readProto(b.enemy.join('\n')).errors);
  if ('wall' in b) return wallText(b.wall, b.names).wrong;
  if ('threats' in b) return measureErrors(treeOf(b.threats), b.measures ?? []);
  return b.worth.every((w) => w.from > 1 && w.long > 0) ? [] : ['a kind needs from and long'];
}
