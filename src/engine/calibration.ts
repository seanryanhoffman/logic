import type { PracticeRecord, Practised } from './practice';

// "How sure are you?": claims and ranges made from a table of facts, forecasts, and the scores for
// all of them. Everything is read off the practice log, which only grows: a fact that's reported as
// wrong adds a record, and its answers stop counting.

/** The id of its Wikidata entry (two of them for a distance), its name, its value, and the year it's from. */
export type Fact = [id: string, name: string, value: number, from?: number];
export interface FactTopic {
  id: string;
  title: string;
  unit: string;
  /** Sentences with {x}, {y} and {n} in them. */
  ask: string;
  more: string;
  over: string;
  under: string;
  says: string;
  /** Values are years. */
  year?: boolean;
  facts: Fact[];
}
export interface FactFile {
  source: { name: string; url: string; license: string; retrieved: string };
  topics: FactTopic[];
}

export const COURSE = 'probability';
/** The unit that explains all this. */
export const FROM_UNIT = 5;

export const showValue = (t: FactTopic, v: number): string => (t.year ? String(v) : v.toLocaleString('en-US', { maximumFractionDigits: 1 }));
const capital = (s: string) => s.replace(/^“?\p{L}/u, (c) => c.toUpperCase());
export const fill = (sentence: string, t: FactTopic, x: Fact, y?: Fact | number): string =>
  capital(sentence.replace('{x}', x[1]).replace('{y}', Array.isArray(y) ? y[1] : '').replace('{n}', typeof y === 'number' ? showValue(t, y) : '')).replace(/([^.])\.\.$/, '$1.');
/** What the table says about one thing. */
export const fact = (t: FactTopic, f: Fact): string => fill(t.says, t, f, f[2]).replace(/\.$/, f[3] ? ` (${f[3]}).` : '.');
export const sources = (f: Fact): string[] => f[0].split('-').map((q) => `https://www.wikidata.org/wiki/${q}`);

export interface Claim { ref: string; text: string; truth: boolean; topic: FactTopic; facts: Fact[] }
export interface RangeAsk { ref: string; text: string; topic: FactTopic; fact: Fact }

export const refOf = (t: FactTopic, f: Fact): string => `${t.id}:${f[0]}`;
/** The facts a claim or range was about, as `topic:id`. */
export function factsIn(ref: string): string[] {
  const [topic, rest = ''] = ref.split(':');
  return rest.split('/').filter((x) => x.startsWith('Q')).map((x) => `${topic}:${x}`);
}

const pick = <T>(list: readonly T[], random: () => number): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;
/** Two figures, or a whole year. */
const round = (t: FactTopic, n: number): number => {
  if (t.year || n < 1) return Math.round(n);
  const unit = 10 ** Math.max(t.unit.startsWith('million') ? -1 : 0, Math.floor(Math.log10(n)) - 1);
  return Number((Math.round(n / unit) * unit).toFixed(1));
};
/** Whether two values are so close that a small error in the table could turn the answer round. */
export const tooClose = (t: FactTopic, a: number, b: number): boolean => (t.year ? Math.abs(a - b) < 2 : t.id === 'element' ? a === b : Math.abs(a - b) < 0.08 * Math.max(a, b));
/** Whether they're so far apart that nobody would have to think. */
const tooFar = (t: FactTopic, a: number, b: number): boolean => (t.year ? Math.abs(a - b) > (t.id === 'film' ? 40 : 90) : Math.max(a, b) > 5 * Math.min(a, b));

/** Topics take turns; facts reported as wrong and those just asked about stay out. */
function open(topics: readonly FactTopic[], avoid: ReadonlySet<string>, random: () => number): { topic: FactTopic; facts: Fact[] } {
  const topic = pick(topics, random);
  const facts = topic.facts.filter((f) => !avoid.has(refOf(topic, f)));
  return { topic, facts: facts.length > 6 ? facts : topic.facts };
}

export function makeClaim(topics: readonly FactTopic[], avoid: ReadonlySet<string>, random: () => number = Math.random): Claim {
  for (;;) {
    const { topic: t, facts } = open(topics, avoid, random);
    const x = pick(facts, random);
    if (random() < 0.5) {
      const near = facts.filter((f) => f !== x && !tooClose(t, x[2], f[2]) && !tooFar(t, x[2], f[2]));
      if (!near.length) continue;
      const y = pick(near, random);
      return { ref: `${t.id}:${x[0]}/${y[0]}`, text: fill(t.more, t, x, y), truth: x[2] > y[2], topic: t, facts: [x, y] };
    }
    const by = t.year ? 3 + random() * (t.id === 'film' ? 17 : 35) : 1.1 + random() * 0.9;
    const up = random() < 0.5;
    const n = round(t, t.year ? x[2] + (up ? by : -by) : t.id === 'element' ? x[2] + (up ? 1 : -1) * Math.ceil(random() * 9) : up ? x[2] * by : x[2] / by);
    // “Higher than 11,000 metres” would give itself away.
    const all = t.facts.map((f) => f[2]);
    if (n < 1 || n > Math.max(...all) || n < Math.min(...all) * 0.8 || n === x[2] || tooClose(t, n, x[2])) continue;
    const over = random() < 0.5;
    return { ref: `${t.id}:${x[0]}/${over ? '>' : '<'}${n}`, text: fill(over ? t.over : t.under, t, x, n), truth: over ? x[2] > n : x[2] < n, topic: t, facts: [x] };
  }
}

export function makeRange(topics: readonly FactTopic[], avoid: ReadonlySet<string>, random: () => number = Math.random): RangeAsk {
  const { topic, facts } = open(topics.filter((t) => t.id !== 'element'), avoid, random);
  const x = pick(facts, random);
  return { ref: refOf(topic, x), text: fill(topic.ask, topic, x), topic, fact: x };
}

/** Facts reported as wrong, and those in the last few dozen questions. */
export function toAvoid(practice: readonly PracticeRecord[]): Set<string> {
  const asked = practice.filter((r) => r.kind === 'claim' || r.kind === 'range').slice(-60);
  return new Set([...doubted(practice), ...asked.flatMap((r) => factsIn(r.ref))]);
}
export const doubted = (practice: readonly PracticeRecord[]): Set<string> => new Set(practice.filter((r) => r.kind === 'doubt').map((r) => r.ref));

// ---------- forecasts ----------

export interface Forecast { id: string; text: string; p: number; due: number; at: number; /** undefined while open; null if it couldn't be settled. */ came?: boolean | null }

export function forecasts(practice: readonly PracticeRecord[]): Forecast[] {
  // The latest word on each one counts, so a slip can be put right by settling it again.
  const settled = new Map<string, PracticeRecord>();
  for (const r of practice) if (r.kind === 'outcome' && !(settled.get(r.ref)?.at! > r.at)) settled.set(r.ref, r);
  return practice.filter((r) => r.kind === 'forecast' && r.p !== undefined).map((r) => {
    const o = settled.get(r.id);
    return { id: r.id, text: r.text ?? '', p: r.p!, due: r.due ?? r.at, at: r.at, ...(o ? { came: o.right === undefined ? null : o.right > 0 } : {}) };
  });
}

// ---------- scores ----------

export type From = 'claim' | 'sure' | 'forecast';
/** One "this sure" with how it turned out, always from the side that was thought likelier: 0.5 to 1. */
export interface Judged { p: number; right: boolean; at: number; from: From }

const judge = (p: number, right: boolean, at: number, from: From): Judged => (p >= 0.5 ? { p, right, at, from } : { p: 1 - p, right: !right, at, from });

export function judged(practice: readonly PracticeRecord[]): Judged[] {
  const wrong = doubted(practice);
  const said = practice.flatMap((r) => ((r.kind === 'claim' || r.kind === 'sure') && r.p !== undefined && r.right !== undefined && !(r.kind === 'claim' && factsIn(r.ref).some((f) => wrong.has(f))) ? [judge(r.p, r.right > 0, r.at, r.kind)] : []));
  return [...said, ...forecasts(practice).flatMap((f) => (typeof f.came === 'boolean' ? [judge(f.p, f.came, f.at, 'forecast')] : []))].sort((a, b) => a.at - b.at);
}

/** How many ranges held the value. */
export function rangesHeld(practice: readonly PracticeRecord[]): { held: number; asked: number } {
  const wrong = doubted(practice);
  const all = practice.filter((r) => r.kind === 'range' && !wrong.has(r.ref));
  return { held: all.filter((r) => r.right).length, asked: all.length };
}

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
export const brier = (js: readonly { p: number; right: boolean }[]): number => mean(js.map((j) => (j.p - (j.right ? 1 : 0)) ** 2));
/** Average surprise in bits. */
export const bits = (js: readonly { p: number; right: boolean }[]): number => mean(js.map((j) => -Math.log2(Math.max(1e-4, j.right ? j.p : 1 - j.p))));

export interface Bin { from: number; to: number; n: number; right: number; said: number; share: number; low: number; high: number }
const EDGES = [0.5, 0.55, 0.65, 0.75, 0.85, 0.93, 1.0001];

/** Answers grouped by how sure they were. `low` to `high` is where the true share could easily be (80%). */
export function bins(js: readonly Judged[]): Bin[] {
  return EDGES.slice(0, -1).flatMap((from, i) => {
    const mine = js.filter((j) => j.p >= from && j.p < EDGES[i + 1]!);
    if (!mine.length) return [];
    const n = mine.length;
    const right = mine.filter((j) => j.right).length;
    const share = right / n;
    const z = 1.2816;
    const mid = (share + z * z / (2 * n)) / (1 + z * z / n);
    const half = (z / (1 + z * z / n)) * Math.sqrt((share * (1 - share)) / n + z * z / (4 * n * n));
    return [{ from, to: Math.min(1, EDGES[i + 1]!), n, right, said: mean(mine.map((j) => j.p)), share, low: Math.max(0, mid - half), high: Math.min(1, mid + half) }];
  });
}

/** One plain sentence about too sure or not sure enough, once there's enough to go on. */
export function verdict(js: readonly Judged[]): string {
  const said = Math.round(mean(js.map((j) => j.p)) * 100);
  const right = Math.round((js.filter((j) => j.right).length / js.length) * 100);
  const start = `You were ${said}% sure on average, and right ${right}% of the time.`;
  if (js.length < 20) return `${start} It takes a few dozen answers before that means much.`;
  // What chance alone would do to the share: two standard deviations.
  const wobble = 200 * Math.sqrt(js.reduce((s, j) => s + j.p * (1 - j.p), 0)) / js.length;
  if (Math.abs(said - right) <= wobble) return `${start} That’s as close as ${js.length} answers can show.`;
  return `${start} ${said > right ? 'You’re surer than you should be.' : 'You know more than you give yourself credit for.'}`;
}

// ---------- on review cards ----------

export const SURE_PER_DAY = 5;
/** Whether to ask how sure you are before a card's answer: a few times a day, not for a card you've never seen, and not twice for one card. */
export function asksSure({ practice, unit, cardId, reviewed, now }: { practice: readonly PracticeRecord[]; unit: number; cardId: string; reviewed: boolean; now: Date }): boolean {
  if (unit < FROM_UNIT || !reviewed) return false;
  const today = practice.filter((r) => r.kind === 'sure' && new Date(r.at).toDateString() === now.toDateString());
  return today.length < SURE_PER_DAY && !today.some((r) => r.ref === cardId);
}

export const sureOf = (cardId: string, p: number, right: boolean): Practised => ({ kind: 'sure', course: COURSE, ref: cardId, p, right: right ? 1 : 0, asked: 1, durationMs: 0 });
