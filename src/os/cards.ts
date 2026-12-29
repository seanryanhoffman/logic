import type { CCard, CoutCard, CTest, DiskCard, EvictCard, RaceCard, ScheduleCard, SyncCard, TranslateCard } from '../engine/types';
import type { Judged } from '../meta/cards';
import { endOf, plainly, samePrint, tidy, type CJob, type CResult, type CRunResult } from './c';
import { copyOf, format, halfway, inspect, perform, readsGarbage, WRONGS, type Place, type Wrong } from './disk';
import { FAULTS, parts, translate, visits, type Visit } from './pages';
import { run, times } from './sched';
import { allFinished, blocked, crowd, explore, fact, outcomes, program, sayMemory, start, step, ThreadError, type Move, type Program, type State, type Trouble } from './threads';

const no = (says: string): Judged => ({ ok: false, says });
/** Not a failed try: it can't be read yet. */
const unread = (says: string): Judged => ({ ok: null, says });
const yes: Judged = { ok: true };

// C

const text = (l?: string[]) => l?.join('\n');
export const looks = (card: Pick<CCard, 'tests'>) => [...new Set(card.tests.flatMap((t) => Object.keys(t.leaves ?? {})))];
export const cJob = (card: CCard, answer: string): CJob => ({ given: text(card.given), program: answer, after: text(card.after), watched: card.watched, runs: card.tests.map(({ args, input, files }) => ({ args, input, files })), look: looks(card) });
export const coutJob = (card: Pick<CoutCard, 'program' | 'args' | 'input'>): CJob => ({ program: card.program.join('\n'), runs: [{ args: card.args, input: card.input }] });

const bare = (s: string) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ' ').replace(/"(\\.|[^"\\])*"/g, '""');
export function forbidden(card: Pick<CCard, 'without'>, answer: string): string | null {
  const w = card.without?.find((x) => (/^\w+$/.test(x) ? new RegExp(`\\b${x}\\b`).test(bare(answer)) : bare(answer).includes(x)));
  return w ? `Do it without \`${w}\` this time.` : null;
}

export type JudgedC = Judged & { test?: CTest; run?: CRunResult; /** The compiler didn't take it. */ unbuilt?: true };
export function judgeC(card: CCard, r: CResult): JudgedC {
  const bad = r.says.find((s) => s.kind === 'error');
  if (!r.built) return { ...unread(bad ? `${bad.line ? `Line ${bad.line}: ` : ''}${plainly(bad.text) ?? `the compiler says: ${bad.text}`}` : 'The compiler didn’t take it.'), unbuilt: true };
  for (const [i, t] of card.tests.entries()) {
    const x = r.runs[i];
    if (!x) return no('The practice Linux didn’t answer. Try again.');
    const says = wrongRun(t, x);
    if (says) return { ...no(says), test: t, run: x };
  }
  return yes;
}
export function wrongRun(t: CTest, x: CRunResult): string | null {
  const end = endOf(x);
  if (end) return `${x.reach?.line ? `Line ${x.reach.line}: ` : ''}${end}`;
  if (t.prints !== undefined && !samePrint(t.prints, x.out)) return t.says ?? (tidy(x.out) ? 'It prints something else than it should.' : 'It prints nothing.');
  if (t.exits !== undefined && t.exits !== x.code) return t.says ?? `It gives back ${x.code}, and should give back ${t.exits}.`;
  for (const [f, want] of Object.entries(t.leaves ?? {})) {
    const got = x.files[f];
    if (want === null ? got !== null && got !== undefined : got === null || got === undefined || tidy(got) !== tidy(want)) return t.says ?? (want === null ? `The file ${f} shouldn’t be there afterwards.` : got === null || got === undefined ? `There’s no file ${f} afterwards.` : `The file ${f} holds something else than it should.`);
  }
  if (x.kept) return x.kept === 1 ? 'One piece of memory from malloc is never given back.' : `${x.kept} pieces of memory from malloc are never given back.`;
  return null;
}

// Whose turn

export const scheduleOf = (card: Pick<ScheduleCard, 'plan'>) => run(card.plan).map((r) => r.name);
export function judgeSchedule(card: ScheduleCard, answer: (string | null)[]): Judged {
  const rows = run(card.plan);
  const at = rows.findIndex((r, i) => answer[i] !== r.name);
  if (at < 0 && answer.length === rows.length) return yes;
  if (at < 0) return no('It goes on longer than it needs to.');
  if (at >= answer.length) return unread('It isn’t finished yet: some jobs still need time.');
  const j = card.plan.jobs.find((x) => x.name === answer[at]);
  if (j && j.at > at) return no(`At time ${at} job ${j.name} hasn’t come yet.`);
  if (j && answer.slice(0, at).filter((n) => n === j.name).length >= j.needs) return no(`At time ${at} job ${j.name} is already done.`);
  return no(at ? `It’s right up to time ${at}. At ${at} it isn’t ${answer[at] ?? 'nobody'}’s turn.` : `The first turn isn’t ${answer[0] ?? 'nobody'}’s.`);
}
export function scheduleErrors(card: ScheduleCard): string[] {
  const { jobs, rule, draws } = card.plan;
  const rows = run(card.plan);
  const e: string[] = [];
  if (new Set(jobs.map((j) => j.name)).size !== jobs.length) e.push('two jobs have the same name');
  if (jobs.length < 2) e.push('needs two jobs or more');
  if (jobs.some((j) => j.needs < 1 || j.at < 0)) e.push('every job needs a time to come and time to run');
  if (rows.length > 24) e.push('takes more than 24 units, too many to tap');
  if (rule === 'lottery' && !draws?.length) e.push('a lottery needs draws');
  return e;
}
export { times };

// Addresses

export function judgeTranslate(card: TranslateCard, answer: number | 'fault' | null): Judged {
  const r = translate(card.space, card.address, card.access);
  if (answer === null) return unread('Write a number, such as 0x1a4, 420 or 0b110100100.');
  if ('fault' in r) return answer === 'fault' ? yes : no('This address can’t be used like that. Look again whether it’s allowed, and whether there’s anything there.');
  if (answer === 'fault') return no('There is a place for this one.');
  if (answer === r.at) return yes;
  if (r.frame !== undefined) {
    const size = 2 ** card.space.offset;
    if (answer === r.frame * size) return no('That’s where the page begins in memory. The place inside the page is still missing.');
    if (answer === r.frame + r.offset!) return no('The number of the frame has to be moved in front of the place inside the page, not added to it.');
    if (answer % size === r.offset) return no('The place inside the page is right, but it’s the wrong frame.');
    if (Math.floor(answer / size) === r.frame) return no('The frame is right, but the place inside the page isn’t: that part of the address stays as it is.');
  }
  if (answer === card.address) return no('That’s the program’s own address. In memory it stands somewhere else.');
  return no(card.space.base !== undefined ? 'Where does the program’s memory begin?' : 'First split the address into the page’s number and the place inside the page.');
}
export function readNumber(s: string): number | null {
  const t = s.replace(/[\s_]/g, '').toLowerCase();
  return /^0x[0-9a-f]+$/.test(t) ? parseInt(t.slice(2), 16) : /^0b[01]+$/.test(t) ? parseInt(t.slice(2), 2) : /^\d+$/.test(t) ? Number(t) : null;
}
export function explainTranslate(card: TranslateCard, say: (n: number, bits: number) => string): string {
  const s = card.space;
  const r = translate(s, card.address, card.access);
  if ('fault' in r) return `It’s a fault: ${FAULTS[r.fault]}.`;
  if (r.page === undefined) return `${say(s.base!, s.bits)} + ${say(card.address, s.bits)} = ${say(r.at, s.bits)}`;
  const p = parts(s, card.address);
  return `Page ${p.page}, place ${say(p.offset, s.offset)} inside it. ${p.outer !== undefined ? `Table ${p.outer}, line ${p.inner}: ` : ''}Page ${p.page} is in frame ${r.frame}, and that gives ${say(r.at, s.bits)}.`;
}
export function translateErrors(card: TranslateCard): string[] {
  const s = card.space;
  const e: string[] = [];
  if (s.base === undefined && !s.table && !s.tables) e.push('needs a table, tables, or a base');
  if (s.tables && s.inner === undefined) e.push('two levels need `inner`');
  if (s.base === undefined && s.offset >= s.bits) e.push('the place in a page can’t have as many bits as the address');
  const r = translate(s, card.address, card.access);
  if ('at' in r && r.at === card.address) e.push('the answer is the address itself');
  return e;
}

// Which page goes

export const evictOf = (card: Pick<EvictCard, 'trace' | 'frames' | 'rule'>): Visit[] => visits(card.trace, card.frames, card.rule);
/** What the learner says about one visit: it's there, there's room, or this page has to go. */
export function judgeVisit(card: EvictCard, i: number, says: 'hit' | 'room' | { out: string }): Judged {
  const v = evictOf(card)[i]!;
  if (v.hit) return says === 'hit' ? yes : no(`${v.page} is in memory already.`);
  if (says === 'hit') return no(`${v.page} isn’t in memory now.`);
  if (v.out === undefined) return says === 'room' ? yes : no('There’s still a free place, so nothing has to go.');
  if (says === 'room') return no('All places are taken.');
  return says.out === v.out ? yes : no(says.out === v.also?.[0] || v.also?.includes(says.out) ? `That would be as good, but on a tie the one further up in the table goes.` : `${says.out} isn’t the one that goes under this rule.`);
}
export function evictErrors(card: EvictCard): string[] {
  const v = evictOf(card);
  const e: string[] = [];
  if (!v.some((x) => x.out !== undefined)) e.push('nothing ever has to go');
  if (card.trace.length > 14) e.push('more than 14 visits are too many to tap');
  return e;
}

// Threads

export const threadsOf = (card: { shared: RaceCard['shared']; threads: Record<string, string[]> }): Program => program({ shared: card.shared, threads: card.threads });
export function aimed(card: RaceCard, p: Program, s: State): boolean {
  if ('crowd' in card.aim) return crowd(s) > 1;
  if ('stuck' in card.aim) return !allFinished(p, s) && p.names.every((_, i) => blocked(p, s, i));
  return allFinished(p, s) && fact(p, card.aim.end)(s);
}
/** An order that gets there, as short as possible. */
export function wayTo(card: RaceCard): Move[] | null {
  const p = threadsOf(card);
  if ('end' in card.aim) {
    const t = explore(p, { ends: [`!(${card.aim.end})`] }).trouble;
    return t?.k === 'end' ? t.trace : null;
  }
  const t = explore(p).trouble;
  return t?.k === ('stuck' in card.aim ? 'stuck' : 'crowd') ? t.trace : null;
}
export function raceErrors(card: RaceCard): string[] {
  const p = threadsOf(card);
  const w = wayTo(card);
  if (!w) return ['no order of steps gets there'];
  if (w.length > 24) return ['the shortest way there has more than 24 steps'];
  // One thread after the other, whichever way round, mustn't do it.
  for (const order of permutations(p.names.map((_, i) => i))) {
    let s = start(p);
    if (aimed(card, p, s)) return ['it’s there from the start'];
    for (const i of order) for (let n = 0; n < 200 && !blocked(p, s, i); n++) { s = step(p, s, i).state; if (aimed(card, p, s)) return ['one thread after the other already gets there']; }
  }
  return [];
}
const permutations = (xs: number[]): number[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])));

export function sayTrouble(t: Trouble): string {
  switch (t.k) {
    case 'stuck': return 'There’s an order in which nobody can go on.';
    case 'crowd': return 'There’s an order in which two of them are inside at the same time.';
    case 'never': return `There’s an order in which \`${t.fact}\` stops being true: ${sayMemory(t.state.mem)}.`;
    case 'end': return `There’s an order that ends with ${sayMemory(t.state.mem)}. It should end with \`${t.fact}\`.`;
    case 'endless': return 'There’s an order after which they can never get to the end.';
    case 'error': return `${t.thread ? `Thread ${t.thread}, line ${(t.line ?? 0) + 1}: ` : ''}${t.message}`;
    case 'toomany': return `There are too many orders to try them all. Make it shorter.`;
  }
}
export type JudgedSync = Judged & { trouble?: Trouble; program?: Program; states?: number };
const squeeze = (s: string) => s.replace(/\/\/.*$/, '').replace(/&(?=[A-Za-z_])/g, '').replace(/\s+/g, '');
export function judgeSync(card: SyncCard, answer: Record<string, string[]>): JudgedSync {
  let p: Program;
  try { p = program({ shared: card.shared, threads: { ...card.threads, ...answer } }); } catch (e) {
    if (e instanceof ThreadError) return unread(`Thread ${e.thread}, line ${(e.line ?? 0) + 1}: ${e.message}`);
    throw e;
  }
  for (const k of card.keep ?? []) for (const n of card.edit ?? Object.keys(card.threads)) {
    const count = (l: string[]) => l.map(squeeze).join('\n').split(squeeze(k)).length;
    if (count(card.threads[n]!) > count(answer[n] ?? card.threads[n]!)) return no(`Thread ${n} still has to do \`${k}\`.`);
  }
  const r = explore(p, { ends: card.ends, always: card.always });
  if (r.trouble) return { ...no(sayTrouble(r.trouble)), trouble: r.trouble, program: p };
  for (const [n, tools] of Object.entries(card.uses ?? {})) for (const t of tools) {
    const some = t.split('|'), text = (answer[n] ?? card.threads[n]!).map(squeeze).join('\n');
    if (!some.some((x) => text.includes(x))) return no(`It goes right in every order, but thread ${n} has to use ${some.map((x) => `\`${x.replace('(', '')}\``).join(' or ')}.`);
  }
  return { ...yes, states: r.states, program: p };
}
export function syncErrors(card: SyncCard): string[] {
  const e: string[] = [];
  const edit = card.edit ?? Object.keys(card.threads);
  if (Object.keys(card.solution).some((n) => !edit.includes(n))) e.push('the solution changes a thread that can’t be changed');
  const s = judgeSync(card, card.solution);
  if (!s.ok) e.push(`the solution fails: ${s.says}`);
  if (judgeSync(card, {}).ok) e.push('it’s already right at the start');
  return e;
}
export { outcomes };

// The disk

export const diskOf = (card: Pick<DiskCard, 'files'>) => format(card.files);
export const touches = (card: Pick<DiskCard, 'files' | 'work'>) => perform(copyOf(diskOf(card)), card.work);
const unique = <T,>(xs: T[]) => [...new Set(xs)];
export function wrongsOf(card: DiskCard): Wrong[] {
  const before = diskOf(card);
  const d = halfway(before, card.work, card.arrived ?? []);
  return unique([...inspect(d), ...(readsGarbage(before, card.work, d) ? ['garbage' as const] : [])]);
}
export function diskAnswer(card: DiskCard): string[] {
  if (card.ask === 'wrong') return wrongsOf(card);
  return unique(touches(card).filter((t) => (card.ask === 'writes') === !!t.write).map((t) => t.place));
}
export function judgeDisk(card: DiskCard, answer: string[]): Judged {
  const want = diskAnswer(card);
  if (card.ask === 'wrong') {
    const extra = answer.find((a) => !want.includes(a)), missing = want.some((w) => !answer.includes(w));
    if (extra) return no(`This isn’t so here: ${WRONGS[extra as Wrong]}`);
    return missing ? no(answer.length ? 'Something else is wrong too.' : 'Something is wrong. Compare what the maps say with what the names lead to.') : yes;
  }
  if (card.ask === 'reads') {
    const at = want.findIndex((w, i) => answer[i] !== w);
    if (at < 0) return answer.length > want.length ? no('It’s found after fewer blocks than that.') : yes;
    if (at >= answer.length) return unread('That’s right so far, but it isn’t there yet.');
    return no(at ? `The first ${at === 1 ? 'one is' : `${at} are`} right. After ${say(want[at - 1]! as Place)} comes something else.` : 'Every way through the folders begins at the same place.');
  }
  const extra = answer.find((a) => !want.includes(a));
  if (extra) return no(`${cap(say(extra as Place))} doesn’t change.`);
  return want.length > answer.length ? no('Something else changes too.') : yes;
}
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
export const say = (p: Place) => (p === 'inode map' ? 'the map of inodes' : p === 'data map' ? 'the map of blocks' : p.replace('data', 'data block'));
export function diskErrors(card: DiskCard): string[] {
  const e: string[] = [];
  const w = touches(card).filter((t) => t.write).map((t) => t.place);
  if (card.ask === 'wrong') {
    if (!card.arrived) e.push('needs `arrived`');
    else if (card.arrived.some((p) => !w.includes(p))) e.push('something arrives that isn’t written');
    else if (card.arrived.length >= unique(w).length) e.push('everything arrives');
  } else if (!diskAnswer(card).length) e.push('there’s nothing to tap');
  return e;
}
