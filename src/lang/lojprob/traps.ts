import type { Language } from '../pack';
import type { Tree } from '../tree';
import { compact } from './compact';
import { build, flat, isLeaf, isNode, Slip, Unsupported, type Leaf, type Node, type Part, type Translator } from './translate';

// The trap checker: patterns that parse but probably don't mean what the writer meant, and hints
// when a text doesn't parse. A port of tools/lint.py in the Lojprob repository, with its tests in
// tests/lojprob.test.ts. A finding is a hint, not a verdict: a few of the patterns can be meant.

export interface Finding {
  rule: 'no-parse' | 'end-indicator' | 'dropped-o' | 'zo-in-number' | 'fraction-decibans' | 'placeholder' | 'no-number' | 'sei-no-sehu' | 'overlap-with-e' | 'missing-kei' | 'wrong-role' | 'spelling' | 'slip';
  /** Lojban in it is in «guillemets». */
  message: string;
}

const NEW = ["la'a'o", "cu'o'o", "ja'o'o", "ku'a'o"];
const NEW_MOI = NEW.slice(1);
const DROPPED: Record<string, string> = { "la'a": "la'a'o", "cu'o": "cu'o'o", "ja'o": "ja'o'o", "ku'a": "ku'a'o" };
/** Names the words had in Lojprob's drafts. */
const DRAFTS: Record<string, string> = { "lei'a": "la'a'o", "cu'o'e": "cu'o'o", "jei'e": "ja'o'o", "nu'ei": "ku'a'o" };
const ROUGH = /^la'a(nai)?(cai|sai|ru'e|cu'i)?$/;

function sentences(text: string): string[][] {
  const out: string[][] = [[]];
  for (const raw of text.split(/\s+/)) {
    const t = raw.replace(/^\.+/, '').toLowerCase();
    if (/^i(je|ja|jo|ju)?$/.test(t)) out.push([]);
    else if (t) out.at(-1)!.push(t);
  }
  return out.filter((s) => s.length);
}

const closeTo = (a: string, b: string) => a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;

export class TrapChecker {
  private readonly numberWords: string[];

  constructor(private readonly lang: Language, private readonly translator: Translator) {
    this.numberWords = [...lang.entries()].filter((e) => e.type === 'cmavo' && /^PA/.test(e.selmaho ?? '')).map((e) => e.word).sort((a, b) => b.length - a.length);
  }

  /** The number words a written word is made of ("pano" is pa and no), or null if it isn't a number. */
  numberParts(word: string): string[] | null {
    if (!word) return [];
    for (const p of this.numberWords) {
      if (!word.startsWith(p)) continue;
      const rest = this.numberParts(word.slice(p.length));
      if (rest) return [p, ...rest];
    }
    return null;
  }

  private isNumber = (word: string | undefined): boolean => Boolean(word && this.numberParts(word)?.length);

  check(text: string): Finding[] {
    const words = this.inWords(text);
    const r = this.lang.parse(text);
    if (!r.ok) return [{ rule: 'no-parse', message: 'This isn’t grammatical.' }, ...words.filter((f) => f.rule !== 'end-indicator'), ...this.hints(text)];
    const out = [...words, ...missingKei(r.tree)];
    try {
      this.translator.clauses(r.tree);
    } catch (e) {
      if (e instanceof Slip) out.push({ rule: 'slip', message: slipMessage(e.message) });
      else if (!(e instanceof Unsupported)) throw e;
    }
    return out;
  }

  private inWords(text: string): Finding[] {
    const out: Finding[] = [];
    const add = (rule: Finding['rule'], message: string) => out.push({ rule, message });
    for (const s of sentences(text)) {
      const last = s.at(-1)!;
      if (s.length > 1 && (last === "la'a'o" || ROUGH.test(last))) {
        let j = s.length - 2;
        if (last === "la'a'o") while (j > 0 && this.isNumber(s[j])) j--;
        if (!(last === "la'a'o" && this.isNumber(s[j]))) add('end-indicator', `At the end, «${s.slice(j + 1).join(' ')}» covers only the word before it, «${s[j]}», and not the whole claim. Put it at the start of the sentence.`);
      }
      s.forEach((t, i) => {
        // The whole number in front, whether its digits are run together («pibi») or apart («pi bi»).
        let from = i;
        while (from > 0 && this.isNumber(s[from - 1])) from--;
        const prev = s.slice(from, i).join(' ') || (s[i - 1] ?? '');
        const parts = this.numberParts(prev.replaceAll(' ', '')) ?? [];
        const isNumber = from < i;
        const belowOne = parts[0] === 'pi' || (parts[0] === 'no' && parts[1] === 'pi');
        const next = s[i + 1] ?? '';
        if (DROPPED[t] && isNumber) {
          if (t === "cu'o") {
            if (!belowOne && !['no', 'pa'].includes(prev)) add('dropped-o', `«${prev} cu'o» would be a probability above 1. For decibans, it’s «${prev} cu'o'o».`);
          } else add('dropped-o', `Without its last «'o», «${prev} ${t}» is the plain Lojban word after a count. Did you mean «${prev} ${DROPPED[t]}»?`);
        }
        if (t.length > 2 && t.endsWith('zo') && this.isNumber(t.slice(0, -2))) add('zo-in-number', `In «${t}», «zo» isn’t zero: it quotes the next word. Zero is «no», so perhaps «${t.slice(0, -2)}no».`);
        else if (t === 'zo' && isNumber) add('zo-in-number', `«zo» isn’t zero: it quotes the next word. Zero is «no».`);
        if (belowOne && ["cu'o'o", "la'a'o"].includes(t)) add('fraction-decibans', `«${prev} ${t}» is less than 1 deciban, barely above even odds. For a probability, use «${prev} cu'o».`);
        if (DRAFTS[t]) add('placeholder', `“${t}” was a draft name. The word is «${DRAFTS[t]}».`);
        if (NEW.includes(t) && !isNumber) add('no-number', `«${t}» needs a number right before it${this.isNumber(next) ? ', not after it' : ''}.`);
      });
      const sei = s.indexOf('sei');
      const end = s.findIndex((t, i) => i >= sei && NEW_MOI.includes(t));
      if (sei >= 0 && !s.includes("se'u") && end >= 0 && end + 1 < s.length) add('sei-no-sehu', `Everything after «${s.slice(sei, end + 1).join(' ')}» is swallowed into the side comment. Close the comment with «se'u».`);
      if (s.includes("ku'a'o") && s.includes('e')) add('overlap-with-e', "«.e» in a «ku'a'o» sentence splits it into two overlap claims. To overlap with clues already counted, join them inside one «lo nu» with «gi'e».");
    }
    return out;
  }

  private hints(text: string): Finding[] {
    const out: Finding[] = [];
    for (const s of sentences(text)) {
      if (s.length >= 2 && this.isNumber(s[0]) && NEW_MOI.includes(s[1]!)) out.push({ rule: 'wrong-role', message: `«${s[1]}» makes a predicate, so it can’t open a sentence like an attitude. To give your own belief first, use «${s[0]} la'a'o».` });
      if (s.length >= 3 && s.at(-1) === "la'a'o" && this.isNumber(s.at(-2)) && s.includes('cu')) out.push({ rule: 'wrong-role', message: `«la'a'o» can’t be the predicate. To say an event has these odds, use «${s.at(-2)} cu'o'o».` });
      for (const t of s) {
        const near = NEW.find((w) => closeTo(t, w));
        if (near && !NEW.includes(t) && !DRAFTS[t]) out.push({ rule: 'spelling', message: `“${t}”: did you mean «${near}»?` });
      }
    }
    return out;
  }
}

function slipMessage(m: string): string {
  const rough = /^(la'a\S*) and (\S+) la'a'o disagree$/.exec(m);
  if (rough) return `«${rough[1]}» doesn’t cover ${rough[2]!.replace('-', '−')} dB, so the rough word and the number disagree.`;
  if (/^two different/.test(m)) return 'Two different exact numbers on one claim contradict each other.';
  return "A probability with «cu'o» has to be between 0 and 1.";
}

function* walk(x: Part): Generator<Node> {
  if (Array.isArray(x)) for (const k of x) yield* walk(k);
  else if (isNode(x)) {
    yield x;
    yield* walk(x.kids);
  }
}

/** For a sumti that is «lo nu» or the like: the phrase inside the article. */
function abstraction(n: Node): Node | undefined {
  const sel = flat(n.kids).find((x) => isNode(x, 'SELBRI')) as Node | undefined;
  const first = sel && flat(sel.kids)[0];
  return isLeaf(first) && first.cls === 'NU' ? sel : undefined;
}

/** A «lo nu» inside a Lojprob claim that swallowed the claim's next place, for lack of a «kei». */
function missingKei(tree: Tree): Finding[] {
  const out = new Map<string, Finding>();
  for (const b of walk(build(compact(tree) ?? []))) {
    if (b.label !== 'BRIDI') continue;
    const items = flat(b.kids);
    const sel = items.find((x) => isNode(x, 'SELBRI')) as Node | undefined;
    const moi = sel && (flat(sel.kids).find((x) => isLeaf(x) && x.cls === 'MOI') as Leaf | undefined)?.word;
    if (!moi || !NEW_MOI.includes(moi)) continue;
    for (const su of walk(items)) {
      const ab = su.label === 'SUMTI' ? abstraction(su) : undefined;
      if (!ab) continue;
      const inside = flat(ab.kids);
      const inner = inside.find((x) => isNode(x, 'BRIDI')) as Node | undefined;
      if (!inner || inside.some((x) => isLeaf(x) && x.cls === 'KEI')) continue;
      const parts = flat(inner.kids);
      const at = parts.findIndex((x) => isNode(x, 'SELBRI'));
      if (at < 0) continue;
      const took = parts.slice(at + 1).some((x) => (isLeaf(x) ? x.cls === 'FA' && ['fi', 'fo', 'fu'].includes(x.word) : x.label === 'SUMTI' && abstraction(x) !== undefined));
      if (took) out.set(moi, { rule: 'missing-kei', message: `A «lo nu» in the «${moi}» sentence took the next place for itself. If that place belongs to «${moi}», close the «lo nu» with «kei».` });
    }
  }
  return [...out.values()];
}
