import type { AnttCard } from '../engine/types';
import type { AnttRun, AnttSays } from './engine';
import { USUAL } from './usual';

// What AnTT says, for someone who has just begun: which line, what kind of thing is wrong, and AnTT's own words under it.

const KINDS: Record<string, string> = {
  Parse: 'This can’t be read as AnTT.',
  Layout: 'Something that was opened isn’t closed, such as a bracket, or a line stands too far to the left.',
  Scope: 'A name is used that nothing here defines or brings in.',
  TypeMismatch: 'Something of one type stands where another type is needed.',
  MissingCases: 'Not every case has its line.',
  NotStructural: 'It calls itself on something that isn’t smaller, so it might never end.',
  Unreachable: 'This line can never be used.',
  ResourceLimit: 'This takes more steps than the app allows.',
  NotStrictlyPositive: 'This type would be made from functions that take it apart, and that opens the door to a proof of anything.',
  NoProofFound: 'The search found no proof.',
  TacticRefused: 'This way of proving doesn’t work here.',
  CannotInfer: 'AnTT can’t tell what type is meant here.',
  UnsolvedMeta: 'Something was left out that AnTT can’t work out by itself. Write it in.',
  Undetermined: 'Something was left out that AnTT can’t work out by itself. Write it in.',
};
export const kindSays = (k: string): string | null => KINDS[k] ?? null;

export interface Verdict { ok: boolean; says: string | null }
/** The first thing to put right in a card's answer, in a sentence. `skip`: how many lines stand above the learner's own. */
export function firstProblem(run: AnttRun, skip = 0): string | null {
  if (run.stopped) return run.stopped;
  if (run.errors.length) { const e = run.errors[0]; return `${e.at ? (e.at.line > skip ? `Line ${e.at.line - skip}: ` : 'Above your part: ') : ''}${kindSays(e.kind) ?? 'AnTT doesn’t accept this.'}`; }
  if (run.axioms.length) return `It rests on ${run.axioms.map((a) => `\`${a}\``).join(', ')}, which nothing proves.`;
  if (run.holes.length) return run.holes.length === 1 ? 'There’s still a hole to fill.' : `There are still ${run.holes.length} holes to fill.`;
  if (run.waiting.length) return 'There’s still something to fill in.';
  return null;
}
export const place = (s: AnttSays) => (s.at ? `line ${s.at.line}` : '');

export const fileOf = (card: Pick<AnttCard, 'given' | 'usual'>, mine: string) => [...(card.usual ? USUAL : []), ...(card.given ?? []), mine].join('\n');
/** AnTT lets a file give its built-in names another meaning. With an inhabited `⊥` everything could be “proved”, so these have to hold still. */
export const GUARDS = ['still-empty : (A : Type 0) → ⊥ → A', 'still-empty A h = absurd h', 'still-not : (A : Type 0) → ¬ A → A → ⊥', 'still-not A f x = f x', 'still-one : Unit {0}', 'still-one = tt'];
export const GUARDED = 'Your answer gives `⊥`, `¬`, `Unit`, `tt` or `absurd` another meaning. Leave these signs as they are.';
/** The file with a line for each thing that's asked for, so that AnTT itself says whether it's there with its type. */
export function withWants(file: string, wants: readonly string[]): string {
  return `${file}\n\n${GUARDS.join('\n')}\n${wants.map((w, i) => { const at = w.indexOf(' : '); return `asked${i + 1} : ${w.slice(at + 3)}\nasked${i + 1} = ${w.slice(0, at).trim()}`; }).join('\n')}\n`;
}
const bare = (text: string) => text.replace(/--.*$/gm, '');
/** The first of these words that the text uses, comments aside. */
export const uses = (text: string, words: readonly string[] = []): string | null => words.find((w) => bare(text).split(/[\s(){}\[\],;|]+/).includes(w)) ?? null;

/** Judges an answer; `check` runs AnTT. */
export async function judgeAntt(card: AnttCard, mine: string, check: (file: string) => Promise<AnttRun>): Promise<{ run: AnttRun | null; says: string | null }> {
  const no = uses(mine, [...(card.without ?? []), 'axiom']);
  if (no) return { run: null, says: `Do it without \`${no}\`.` };
  const file = fileOf(card, mine);
  const run = await check(file);
  const says = firstProblem(run, fileOf(card, '').split('\n').length - 1);
  if (says) return { run, says };
  const asked = await check(withWants(file, card.wants));
  if (asked.ok) return { run, says: null };
  const wantsAt = file.split('\n').length + 1 + GUARDS.length;
  const line = asked.errors.find((e) => e.at && e.at.line > wantsAt - GUARDS.length)?.at?.line ?? 0;
  if (line && line <= wantsAt) return { run, says: GUARDED };
  // Something that the answer has to give, tried out: not a matter of its first line.
  const failed = card.wants[Math.floor((line - wantsAt - 1) / 2)];
  const tried = /^(?:refl|grind\b.*?|omega) : (.+)$/.exec(failed ?? '');
  if (tried) return { run, says: `It doesn’t do what it should. This has to hold: \`${tried[1]}\`` };
  const names = card.wants.map((w) => w.slice(0, w.indexOf(' : ')).trim());
  return { run, says: `Your file is right as it stands, but ${names.length === 1 ? `\`${names[0]}\` isn’t` : `${names.map((n) => `\`${n}\``).join(', ')} aren’t all`} there with the type that was asked for. Put the first line back as it was.` };
}
