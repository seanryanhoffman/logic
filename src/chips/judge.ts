import type { AsmCard, ChipCard, TraceCard, TwigGiven } from '../engine/types';
import { ChipError, make, parseChips, type Circuit } from './hdl';
import { LIBRARY } from './library';
import { assemble, signed, Twig, type AsmError } from './twig';

// ---- chips

/** One moment of a chip's life: what went in, what it gave and what it should have given. */
export interface Moment { ins: Record<string, number>; got: Record<string, number>; want: Record<string, number> }
export interface ChipTrouble {
  /** What's wrong, in lesson markup. */
  problem: string;
  line?: number;
  /** For a chip that remembers, the last few ticks up to the wrong one. */
  moments?: Moment[];
  /** It works, but it's too big or too slow. */
  works?: true;
}

/** Numbers that look random but are the same every time. */
function dice(seed: number): () => number {
  let x = seed;
  return () => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return (x >> 12) & 0xffff; };
}

/** The inputs a chip is tried with. */
export function trials(c: Circuit, tries: readonly Record<string, number>[] = [], ticks = c.remembers): Record<string, number>[] {
  const bits = c.ins.reduce((n, p) => n + p.width, 0);
  const of = (k: number) => { const o: Record<string, number> = {}; for (const p of c.ins) { o[p.name] = k % 2 ** p.width; k = Math.floor(k / 2 ** p.width); } return o; };
  const roll = dice(41);
  const special = [0, 1, 0xffff, 0x7fff, 0x8000];
  const any = (p: { name: string; width: number }): number => (p.name === 'reset' ? (roll() % 16 ? 0 : 1) : p.width > 1 && roll() % 4 === 0 ? special[roll() % 5]! : roll()) % 2 ** p.width;
  const random = (n: number) => Array.from({ length: n }, () => Object.fromEntries(c.ins.map((p) => [p.name, any(p)])));
  if (ticks) return [...tries, ...random(400)];
  if (bits <= 11) return [...tries, ...Array.from({ length: 2 ** bits }, (_, k) => of(k))];
  return [...tries, ...random(600)];
}

const values = (c: Circuit, outs: readonly { name: string }[]) => Object.fromEntries(outs.map((o) => [o.name, c.out(o.name)]));

/** Runs two chips side by side and gives the moments up to the first difference. */
function compare(yours: Circuit, model: Circuit, tries?: readonly Record<string, number>[]): Moment[] | null {
  const ticks = yours.remembers || model.remembers;
  const past: Moment[] = [];
  for (const ins of trials(model, tries, ticks)) {
    for (const c of [yours, model]) { for (const [n, v] of Object.entries(ins)) c.set(n, v); c.settle(); }
    const m = { ins, got: values(yours, model.outs), want: values(model, model.outs) };
    past.push(m);
    if (model.outs.some((o) => m.got[o.name] !== m.want[o.name])) return ticks ? past.slice(-4) : [m];
    if (ticks) { yours.tick(); model.tick(); }
  }
  return null;
}

export const modelOf = (card: Pick<ChipCard, 'solution'>): Circuit => make(card.solution.join('\n'), LIBRARY);

/** The line a card's chip begins with. */
export function headerOf(card: Pick<ChipCard, 'solution'>): string {
  const heads = card.solution.filter((l) => l.startsWith('chip '));
  return heads[heads.length - 1]!;
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function judgeChip(card: Pick<ChipCard, 'solution' | 'parts' | 'most' | 'deep' | 'tries'>, source: string): ChipTrouble | null {
  const model = modelOf(card);
  let yours: Circuit;
  try {
    const chips = parseChips(source);
    const own = new Set(chips.map((c) => c.name));
    const used = new Set<string>();
    const walk = (e: unknown): void => { if (e && typeof e === 'object') { if ('call' in e) used.add((e as { call: string }).call); Object.values(e).forEach(walk); } };
    chips.forEach((c) => walk(c.body));
    const allowed = new Set([...own, ...card.parts]);
    yours = make(source, LIBRARY, own.has(model.name) ? model.name : undefined);
    if (yours.name !== model.name) return { problem: `The chip should be called \`${model.name}\`, not \`${yours.name}\`.` };
    const other = [...used].find((n) => !allowed.has(n));
    if (other) return { problem: `This time, build it from ${list(card.parts.map((p) => `\`${p}\``))}. \`${other}\` isn’t one of them.` };
  } catch (e) {
    if (e instanceof ChipError) return { problem: e.message, line: e.line };
    throw e;
  }
  const ports = (c: Circuit) => JSON.stringify([c.ins, c.outs].map((ps) => ps.map((p) => [p.name, p.width])));
  if (ports(yours) !== ports(model)) return { problem: `The first line should stay as it was: \`${headerOf(card)}\`.` };
  const moments = compare(yours, model, card.tries);
  if (moments) return { problem: model.remembers ? 'It goes wrong at the last of these ticks.' : 'Here it gives something else than it should.', moments };
  if (card.most && yours.nands > card.most) return { problem: `It works, but it takes ${yours.nands} NAND gates. It can be done with ${card.most}.`, works: true };
  if (card.deep && yours.depth > card.deep) return { problem: `It works, but it’s too slow: a signal goes through ${yours.depth} NAND gates one after another. It can be done with ${card.deep}.`, works: true };
  return null;
}

// ---- programs for Twig

/** Steps a program may take before it's stopped. */
export const LIMIT = 200_000;

export function load(words: readonly number[], given?: TwigGiven): Twig {
  const m = new Twig(words);
  for (const [r, v] of Object.entries(given?.regs ?? {})) m.r[Number(r.slice(1))] = v;
  for (const [at, vs] of Object.entries(given?.mem ?? {})) vs.forEach((v, i) => { m.mem[Number(at) + i] = v; });
  m.key = given?.key ?? 0;
  return m;
}

/** What stands in a place: "r1", "20", "100..104", "text", "screen" or "steps". */
export function seen(m: Twig, place: string): string {
  if (place === 'text') return m.text;
  if (place === 'screen') return m.screen().join(',');
  if (/^r[0-7]$/.test(place)) return String(signed(m.r[Number(place[1])]!));
  const [from, to = from] = place.split('..').map(Number) as [number, number?];
  return Array.from({ length: to! - from + 1 }, (_, i) => signed(m.mem[from + i]!)).join(', ');
}
export const isPlace = (p: string): boolean => /^(text|screen|r[1-7]|\d+|\d+\.\.\d+)$/.test(p);

/** A place in words. */
export const placeName = (p: string): string => (p === 'text' ? 'the text it writes' : p === 'screen' ? 'the screen' : /^r/.test(p) ? `\`${p}\`` : p.includes('..') ? `memory ${p.replace('..', ' to ')}` : `memory ${p}`);

export interface AsmTrouble {
  problem: string;
  errors?: AsmError[];
  /** What it was given, when it isn't what the card shows. */
  given?: TwigGiven;
  looks?: { place: string; got: string; want: string }[];
  works?: true;
}

export function judgeAsm(card: Pick<AsmCard, 'solution' | 'given' | 'look' | 'most' | 'size'>, text: string): AsmTrouble | null {
  const a = assemble(text);
  if (a.errors.length) return { problem: 'It can’t be turned into instructions yet.', errors: a.errors };
  if (!a.words.length) return { problem: 'There are no instructions yet.' };
  const model = assemble(card.solution.join('\n')).words;
  const starts = card.given?.length ? card.given : [undefined];
  let steps = 0;
  for (const [i, given] of starts.entries()) {
    const [yours, right] = [load(a.words, given), load(model, given)];
    yours.run(LIMIT);
    right.run(LIMIT);
    const shown = i ? { given } : {};
    if (!yours.halted) return { problem: `It was stopped after ${LIMIT.toLocaleString('en')} steps: it doesn’t come to an end.`, ...shown };
    const looks = card.look.map((place) => ({ place, got: seen(yours, place), want: seen(right, place) }));
    if (looks.some((l) => l.got !== l.want)) return { problem: i ? 'Right for what you see, but it has to work for other values too.' : 'It leaves something else than it should.', looks, ...shown };
    steps = Math.max(steps, yours.steps);
  }
  if (card.size && a.words.length > card.size) return { problem: `It works, but it has ${a.words.length} instructions. It can be done with ${card.size}.`, works: true };
  if (card.most && steps > card.most) return { problem: `It works, but it takes ${steps.toLocaleString('en')} steps. It can be done with ${card.most.toLocaleString('en')}.`, works: true };
  return null;
}

/** What a program leaves in the place that's asked for. */
export function traceOf(card: Pick<TraceCard, 'program' | 'given' | 'ask'>): string {
  const a = assemble(card.program.join('\n'));
  if (a.errors.length) throw new Error(a.errors[0]!.message);
  const m = load(a.words, card.given);
  m.run(LIMIT);
  if (!m.halted) throw new Error('it doesn’t come to an end');
  return seen(m, card.ask);
}

const tidy = (s: string) => s.trim().toLowerCase().replace(/−/g, '-').replace(/\s*([,[\]+-])\s*/g, '$1').replace(/\s+/g, ' ');
export const sameText = (a: string, b: string): boolean => tidy(a) === tidy(b) || (/^-?\d+$/.test(tidy(b)) && /^[+-]?\d+$/.test(tidy(a)) && Number(tidy(a)) === Number(tidy(b)));
