import { clipName } from '../audio';
import type { Language } from '../pack';
import { diagnose, missingCu, repairs, type Diagnosis, type Repair } from './diagnose';
import type { Item, LojbanViewer, View } from './view';

// Grades a written sentence by what it says: which predicate, and which words fill which of its
// places. So «mi prami do», «do se prami mi» and «prami fa mi fe do» all count as the same answer.
// Two sentences can differ and still both be good translations, and the parser can't judge meaning,
// so a grammatical sentence that isn't a known answer is "different", for the learner to judge.

export type WritingGrade =
  | { verdict: 'right' }
  | { verdict: 'different'; view: View }
  /** It parses, but only names things, where the answer makes a claim: usually a missing «cu». */
  | { verdict: 'no claim'; fix?: Repair }
  | { verdict: 'ungrammatical'; diagnosis: Diagnosis; fixes: Repair[] };

const OPTIONAL = new Set(['ku', 'kei', 'vau', "ku'o", "be'o", "ge'u", "ke'e", "do'u", "zo'e", 'cu']);

/** A phrase without its dots, capitals and the small words that may be left out at its end. */
const plain = (text: string): string => clipName(text).split(' ').filter((w) => !OPTIONAL.has(w)).join(' ');

function essence(item: Item): string {
  if (item.kind === 'bit') return `${item.role}:${plain(item.text)}`;
  const meanings = item.meanings.map((m) => {
    const fill = m.definition.flatMap((d) => (typeof d !== 'string' && d.text ? [`${d.n}=${plain(d.text)}`] : []));
    return `${m.word}(${fill.filter((f) => !f.endsWith('=')).sort().join(', ')})`;
  });
  // How many places are filled at all, so that a word in a place the predicate doesn't have counts.
  const filled = item.places.filter((p) => !p.implied && plain(p.text)).length;
  return `${meanings.join('+')}#${filled}[${item.bits.map(essence).sort().join('; ')}]`;
}

/** What a text says, as one string: the same for two sentences that differ only in word order or optional words. */
export function whatItSays(view: View): string {
  return [...view.items.map(essence), ...view.asides.map((a) => `aside ${plain(a.text)}`).sort()].join(' | ');
}

const hasClaim = (v: View): boolean => v.items.some((i) => i.kind === 'claim');

export function gradeWriting(text: string, answers: readonly string[], lang: Language, viewer: LojbanViewer): WritingGrade {
  const mine = lang.parse(text.replace(/^[\s.]*i\s+(?![jb])/i, '')); // a leading «.i» adds nothing
  if (!mine.ok) return { verdict: 'ungrammatical', diagnosis: diagnose(mine.text, mine.at, lang), fixes: repairs(mine.text, mine.at, lang) };
  const view = viewer.view(mine.tree);
  const says = whatItSays(view);
  let claims = false;
  for (const a of answers) {
    if (clipName(a) === clipName(text)) return { verdict: 'right' };
    const r = lang.parse(a);
    if (!r.ok) continue;
    const theirs = viewer.view(r.tree);
    if (whatItSays(theirs) === says) return { verdict: 'right' };
    claims ||= hasClaim(theirs);
  }
  if (claims && !hasClaim(view)) return { verdict: 'no claim', fix: missingCu(mine.tree, mine.text, lang) };
  return { verdict: 'different', view };
}

/** How two spellings differ: the number of letters to add, drop or change. */
export function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}
