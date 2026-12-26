import type { ProgramTest } from '../engine/types';
import type { AskResult, LoadResult, Note } from './engine';

// Prolog's replies and complaints in plain English, and the grading of the Prolog cards.

/** A reply on one line, the way lessons and the "what will it say" cards write it. */
export function summary(r: AskResult): string {
  const found = r.answers.join(' ; ');
  // Endless recursion runs out of steps or of memory, whichever comes first. It's one mistake, so one reply.
  if (r.error && r.error.type !== 'memory') return found ? `${found} ; error` : 'error';
  if (r.error || r.stopped !== 'none') return found ? `${found} ; never stops` : 'never stops';
  if (!r.answers.length) return 'false';
  return r.more ? `${found} ; …` : found;
}

const list = (xs: string) => xs.split(', ').map((x) => `\`${x}\``).join(', ');
const arity = (pi: string) => {
  const m = /^(.*)\/(\d+)$/s.exec(pi);
  if (!m) return `\`${pi}\``;
  const n = Number(m[2]);
  return n === 0 ? `\`${m[1]}\`` : `\`${m[1]}\` with ${n} ${n === 1 ? 'argument' : 'arguments'}`;
};

const SYNTAX: Record<string, string> = {
  operator_expected: 'Something is missing here, or just before here: often the full stop at the end of the clause before, or a comma.',
  end_of_clause_expected: 'Prolog expected the clause to end here. Look for an extra bracket or a missing comma.',
  end_of_clause: 'The clause ends too early. Look for a comma just before the full stop, or something unfinished.',
  end_of_file: 'The program ends in the middle of a clause. The last clause probably has no full stop, or a bracket is still open.',
  cannot_start_term: 'Nothing can start with this sign. Look for a doubled comma or an extra bracket.',
  illegal_number: 'This doesn’t read as a number.',
  undefined_char_escape: 'A backslash inside quotes means something special. Write two for a real one.',
  quoted_punctuation: 'A comma or bracket is in a place where a name should be.',
};

/** What went wrong, in a sentence or two of lesson markup. */
export function explain(n: Omit<Note, 'kind'>): string {
  switch (n.type) {
    case 'syntax': {
      if (/end_of_file/.test(n.about)) return SYNTAX.end_of_file!;
      const known = Object.keys(SYNTAX).find((k) => n.about.startsWith(k));
      return known ? SYNTAX[known]! : `Prolog can’t read this: ${n.text.replace(/^.*Syntax error:\s*/, '')}`;
    }
    case 'unknown': return `There’s no predicate ${arity(n.about)}. Check the spelling and how many arguments you gave it.`;
    case 'builtin': return `${arity(n.about)} is already built into Prolog, so you can’t define your own. Pick another name.`;
    case 'private': return `${arity(n.about)} is part of Prolog itself and can’t be looked into.`;
    case 'unbound': return 'Prolog needed a value here, but the variable has none yet. With `is` and the comparisons, everything on the right has to be known already.';
    case 'notnumber': return `${arity(n.about)} isn’t something Prolog can calculate with. Only numbers and sums can go there.`;
    case 'type': {
      const [want, got] = n.about.split('|');
      return `Prolog wanted ${/^[aeio]/.test(want!) ? 'an' : 'a'} ${want!.replace(/_/g, ' ')} here and got \`${got}\`.`;
    }
    case 'arithmetic': return n.about === 'zero_divisor' ? 'That divides by zero.' : `The sum can’t be worked out: ${n.about.replace(/_/g, ' ')}.`;
    case 'memory': return 'It ran out of memory. A rule probably keeps calling itself without getting any closer to an end.';
    case 'singleton': return `${list(n.about)} appears only once in this clause. If that’s a slip of the pen, fix it. If you don’t need the value, write \`_\` instead.`;
    case 'scattered': return `The clauses for ${arity(n.about)} aren’t next to each other. Put them together.`;
    case 'directive': return `The instruction \`:- ${n.about}\` didn’t succeed.`;
    case 'halt': return 'That stopped Prolog. It’s been started again.';
    case 'empty': return 'Type a question first.';
    default: return `Prolog says: ${n.text}`;
  }
}

/** The notes worth showing after loading: a failed instruction adds nothing when the same line already has an error. */
export function notesOf(r: LoadResult): Note[] {
  return r.notes.filter((n) => n.type !== 'directive' || !r.notes.some((m) => m !== n && m.line === n.line));
}

const sameAnswers = (got: readonly string[], want: readonly string[], ordered: boolean): boolean =>
  ordered ? got.join('\n') === want.join('\n') : [...new Set(got)].sort().join('\n') === [...new Set(want)].sort().join('\n');

/** A program that changes its own facts has to start afresh for each test question. */
export const changesItself = (program: string): boolean => /\b(assert[az]?|retract(all)?)\(/.test(program);

/** How many answers to ask for: one more than expected, to notice extra ones, allowing for repeats. */
export const askFor = (t: ProgramTest): number => (t.first ? t.gives.length : t.gives.length * 3 + 5);

/** Null when a test's reply is right; otherwise what was wrong with it, in lesson markup. */
export function judge(t: ProgramTest, r: AskResult): string | null {
  const q = `\`?- ${t.ask}.\``;
  if (r.error && !(t.first && sameAnswers(r.answers, t.gives, Boolean(t.ordered)))) return `${q} ended in an error. ${explain(r.error)}`;
  const want = t.gives.length ? t.gives.map((g) => `\`${g}\``).join(', then ') : '`false`';
  const got = r.answers.slice(0, 6).map((g) => `\`${g}\``).join(', then ') + (r.answers.length > 6 || r.more ? ' and more' : '');
  if (!sameAnswers(r.answers, t.gives, Boolean(t.ordered))) {
    const never = r.stopped !== 'none' ? ' and then never stopped' : '';
    if (!r.answers.length) return `${q} should give ${want}, but ${never ? 'it never stopped' : 'it gave `false`'}.`;
    if (t.ordered && sameAnswers(r.answers, t.gives, false)) return `${q} gives the right answers in the wrong order: ${got}. It should be ${want}.`;
    return `${q} should give ${want}, but it gave ${got}${never}.`;
  }
  if (!t.first && r.stopped !== 'none') return `${q} finds the right answers, but then goes on searching and never stops.`;
  if (!t.first && r.more) return `${q} keeps giving answers after the right ones.`;
  if (t.prints !== undefined && r.output.trim() !== t.prints.trim()) return `${q} should print \`${t.prints}\`, but it printed ${r.output.trim() ? `\`${r.output.trim()}\`` : 'nothing'}.`;
  return null;
}

/** An answer's variables and their values: "X = a, L = [1, 2]" is X with a, and L with [1, 2]. */
function bindings(answer: string): [string, string][] {
  return answer.split(/, (?=[A-Z_]\w* = )/).map((b) => {
    const m = /^([A-Z_]\w*) = (.*)$/s.exec(b);
    return m ? [m[1]!, m[2]!] : ['', b];
  });
}

/** Whether two questions got the same answers. With `about`, only those variables count, by name;
 *  otherwise all values do, whatever the variables are called. */
export function sameReply(got: AskResult, want: AskResult, about?: readonly string[]): boolean {
  if (got.error || want.error || got.stopped !== want.stopped || got.more !== want.more) return false;
  const values = (r: AskResult) => r.answers.map((a) => {
    const all = bindings(a);
    return (about ? about.map((v) => all.find(([n]) => n === v)?.[1] ?? '?') : all.map(([, v]) => v).sort()).join('\n');
  });
  return sameAnswers(values(got), values(want), false);
}
