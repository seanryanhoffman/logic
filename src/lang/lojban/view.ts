import type { Entry, Language, Word } from '../pack';
import { childrenOf, findAll, labelOf, parts, textOf, type Tree } from '../tree';
import { splitLujvo } from './lujvo';

// Turns a camxes parse into plain language: which word is the predicate, what fills each of its
// places, and what every other piece is doing. The rules for places are the reference grammar's
// (The Complete Lojban Language, chapters 5, 8 and 9); packs/lojban/suite/structure.txt holds its
// own worked examples, and tests/lojban-view.test.ts checks them.

/** A piece of the sentence: what part it plays, its text, and what it says in English. */
export interface Bit {
  kind: 'bit';
  role: string;
  text: string;
  say: string;
  inner: Item[];
}

/** Something put in one of a predicate's numbered places. */
export interface Place {
  /** The place's number as the sentence counts it: after any «se», «te» and so on. */
  n: number;
  text: string;
  say: string;
  inner: Item[];
  /** Not said, but understood (an unspoken «ke'a»). */
  implied?: boolean;
}

/** What a predicate says, as the dictionary's definition with this sentence's words in its places. */
export interface Meaning {
  /** The dictionary word, such as `klama`. */
  word: string;
  text: string;
  gloss: string;
  /** The definition cut at its places: `n` is the dictionary's place number, `text` what fills it here. */
  definition: (string | { n: number; text?: string })[];
  /** False when the word isn't in the dictionary and the definition is worked out from its parts, or missing. */
  listed: boolean;
  notes: string[];
}

/** One claim: a predicate and everything attached to it. */
export interface Claim {
  kind: 'claim';
  text: string;
  /** The predicate as written, with any tanru words but without tense or negation. */
  predicate: string;
  meanings: Meaning[];
  places: Place[];
  /** Everything else: when, where, how, negation, tanru modifiers. */
  bits: Bit[];
  notes: string[];
}

export type Item = Claim | Bit;

export interface View {
  items: Item[];
  /** What kind of thing was said, in a sentence each: a question, a request, no main predicate. */
  remarks: string[];
  /** Words that have the right shape but aren't in the dictionary. */
  unknown: { word: string; near: string[] }[];
  /** Attitudes, greetings and comments: said on the side of the claims, in order. */
  asides: Bit[];
}

type Conv = number[]; // conv[i] is the dictionary place behind place i + 1

interface Head {
  word: string;
  text: string;
  conv: Conv;
  linked: { n: number; node: Tree }[];
  notes: string[];
  inner: Item[];
  /** Set for predicates with no dictionary entry of their own. */
  definition?: string;
}

interface Unit {
  text: string;
  heads: Head[];
  bits: Bit[];
  /** The part after «co», whose places the sentence's later pieces fill. */
  co?: Unit;
}

const PLACES = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const FA: Record<string, number> = { fa: 1, fe: 2, fi: 3, fo: 4, fu: 5 };
const SE: Record<string, number> = { se: 2, te: 3, ve: 4, xe: 5 };
const NUMBER: Record<string, string> = { ro: 'every', no: 'zero', "su'o": 'at least one' };
const DIGITS: Record<string, string> = { no: '0', pa: '1', re: '2', ci: '3', vo: '4', mu: '5', xa: '6', ze: '7', bi: '8', so: '9' };

const clean = (s: string) => s.replace(/[\s.]+$/g, '').replace(/^[\s.]+/g, '').replace(/\s+/g, ' ');
/** Text without attitudes and other asides, which are listed separately («kau» and subscripts stay: they change what's said). */
const said = (n: Tree): string => {
  if (typeof n === 'string') return n;
  if (is(n, 'indicators') && !/kau/.test(textOf(n))) return ' ';
  if (is(n, 'free') && !childrenOf(n).some((c) => is(c, 'xi_clause'))) return ' ';
  return childrenOf(n).map(said).join('');
};
const text = (n: Tree | Tree[]) => clean(Array.isArray(n) && !labelOf(n) ? (n as Tree[]).map(said).join('') : said(n as Tree));
const is = (n: Tree, ...labels: string[]) => labels.includes(labelOf(n));
const bit = (role: string, t: string, say: string, inner: Item[] = []): Bit => ({ kind: 'bit', role, text: t, say, inner });

/** A node's parts without spoken asides (vocatives, attitudes, comments), which are gathered separately. */
const kids = (n: Tree) => parts(n).filter((c) => typeof c !== 'string' && !is(c, 'free', 'indicators', 'spaces', 'initial_spaces', 'post_clause', 'pre_clause', 'su_clause', 'si_clause') && !isElided(c));
const isElided = (n: Tree) => /^[A-Z][A-Za-z]*$/.test(labelOf(n)) && parts(n).length === 0;

/** Goes down through nodes that only wrap one thing, until one of the named rules or a branch. */
function open(n: Tree, ...stop: string[]): Tree {
  let at = n;
  for (;;) {
    if (is(at, ...stop)) return at;
    const k = kids(at);
    if (k.length !== 1) return at;
    at = k[0]!;
  }
}

export class LojbanViewer {
  constructor(private lang: Language) {}

  view(tree: Tree): View {
    const items = this.text(tree);
    return { items, remarks: this.remarks(tree, items), unknown: this.unknown(tree), asides: this.asides(tree) };
  }

  // Words

  private words = (n: Tree): Word[] => this.lang.words(n);
  private bare = (n: Tree) => this.words(n).filter((w) => w.cls !== 'UI' && w.cls !== 'CAI');

  gloss(w: string): string {
    if (/^\d+$/.test(w)) return w;
    return this.lang.gloss(w) ?? this.compound(w) ?? 'not in the dictionary';
  }

  private compound(w: string): string | undefined {
    const zei = w.split(' zei ');
    if (zei.length > 1) return `built from ${zei.map((x) => `«${x}» (${this.gloss(x)})`).join(' + ')}`;
    const split = splitLujvo(this.lang, w);
    return split ? `built from ${split.map((e) => `«${e.word}» (${this.lang.gloss(e.word)})`).join(' + ')}` : undefined;
  }

  /** Little words in a row: whole compounds the dictionary lists (sepi'o), else each word's gloss. */
  private say(words: Word[]): string {
    const out: string[] = [];
    for (let i = 0; i < words.length; ) {
      let len = Math.min(3, words.length - i);
      for (; len > 1; len--) {
        const known = this.lang.gloss(words.slice(i, i + len).map((w) => w.text).join(''));
        if (known) {
          out.push(known);
          break;
        }
      }
      if (len === 1) {
        const w = words[i]!;
        if (w.text === 'nai' && out.length) out.push('(reversed: not that)');
        else out.push(this.gloss(w.text));
      }
      i += len;
    }
    return out.join(', ');
  }

  /** Looks a word's definition up, or works out what it can from the word's parts. */
  private define(word: string): { definition: string; listed: boolean; notes: string[] } {
    const e: Entry | undefined = this.lang.lookup(word);
    if (e) {
      const notes = e.type.startsWith('experimental') ? ['An experimental word: not part of the official language.'] : [];
      return { definition: trimDefinition(e), listed: true, notes };
    }
    const built = this.compound(word);
    return { definition: '', listed: false, notes: [built ? `Not in the dictionary, but it's a compound ${built}.` : 'Not in the dictionary. Check the spelling.'] };
  }

  // Texts and sentences

  private text(n: Tree): Item[] {
    const out: Item[] = [];
    for (const c of parts(n)) {
      if (typeof c === 'string' || isElided(c)) continue;
      const l = labelOf(c);
      if (l === 'CMEVLA_clause') out.push(bit('called out', this.plain(c), `the name ${capital(this.plain(c))}`));
      else if (l === 'I_clause' || l === 'NIhO_clause') out.push(...this.link(c, parts(n)));
      else if (['text', 'text_part_2', 'text_1', 'paragraphs', 'paragraph', 'statement', 'statement_1', 'statement_2', 'statement_3'].includes(l)) out.push(...this.text(c));
      else if (l === 'prenex') out.push(this.prenex(c));
      else if (l === 'sentence') out.push(...this.sentence(c));
      else if (l === 'fragment') out.push(...this.fragment(c));
      else if (l === 'TUhE_clause' || l === 'TUhU_clause') out.push(bit('grouping', text(c), this.say(this.bare(c))));
      else if (l === 'tag') out.push(bit('for the whole group', text(c), this.say(this.bare(c))));
      else if (/^(joik_jek|joik|jek)$/.test(l)) out.push(bit('joins to what came before', text(c), this.say(this.bare(c))));
      else if (l === 'NAI_clause') out.push(bit('grouping', text(c), this.gloss('nai')));
    }
    return out;
  }

  /** What joins a sentence to the one before it: «.i» alone says nothing, «.ije» and «.i ki'u bo» do. */
  private link(i: Tree, siblings: Tree[]): Item[] {
    const at = siblings.indexOf(i);
    const joiners: Tree[] = [];
    for (const s of siblings.slice(at + 1)) {
      if (!is(s, 'jek', 'joik', 'joik_jek', 'stag', 'tag', 'BO_clause', 'JA_clause', 'JOI_clause', 'NA_clause', 'SE_clause', 'NAI_clause', 'interval') && !/_clause$/.test(labelOf(s))) break;
      if (is(s, 'I_clause', 'NIhO_clause')) break;
      joiners.push(s);
    }
    const words = joiners.flatMap(this.bare).filter((w) => w.cls !== 'BO');
    if (is(i, 'NIhO_clause')) return [bit('new topic', this.plain(i), this.gloss(this.words(i)[0]!.text))];
    return [bit('next sentence', clean(`.${this.words(i)[0]?.text ?? 'i'} ${joiners.map(textOf).join('')}`), words.length ? this.linkSay(words, joiners.some((j) => findAll(j, (l) => l === 'BO_clause').length > 0)) : 'new sentence')];
  }

  /** «.i ba bo» puts the next sentence later; «.i mu'i bo» makes the next sentence the motive (CLL 9.7, 10.16). */
  private linkSay(words: Word[], bo: boolean): string {
    const w = words[0]!;
    if (bo && words.length === 1 && THEN[w.text]) return THEN[w.text]!;
    const say = this.say(words);
    return bo && words.some((x) => x.cls === 'BAI') ? `${say}: what comes next` : say;
  }

  /** The word itself, without attitudes that follow it. */
  private wordNode(n: Tree): Tree {
    return parts(n).find((c) => /_pre$/.test(labelOf(c))) ?? n;
  }

  /** A word's own text, without attitudes that follow it. */
  private plain(n: Tree): string {
    return text(this.wordNode(n));
  }

  private prenex(n: Tree): Bit {
    const terms = this.terms(kids(n).filter((c) => !is(c, 'ZOhU_clause')));
    return bit('up front', text(n), 'said before the claim: what it’s about, or which things it ranges over', terms.map((t) => this.termBit(t)));
  }

  private fragment(n: Tree): Item[] {
    return kids(n).flatMap((c): Item[] => {
      if (is(c, 'prenex')) return [this.prenex(c)];
      if (is(c, 'terms')) return this.terms([c]).map((t) => this.termBit(t, 'thing named'));
      if (is(c, 'relative_clauses')) return this.relatives(c);
      if (is(c, 'quantifier')) return [bit('number', text(c), this.number(c))];
      if (is(c, 'VAU_clause')) return [];
      return [bit('piece', text(c), this.say(this.bare(c)))];
    });
  }

  /** A sentence, or the inside of an abstraction or a relative clause. */
  private sentence(n: Tree, implied?: { text: string; say: string }): Item[] {
    if (is(n, 'subsentence', 'statement') || (is(n, 'sentence') && kids(n).some((c) => is(c, 'prenex')))) {
      return kids(n).flatMap((c) => (is(c, 'prenex') ? [this.prenex(c)] : this.sentence(c, implied)));
    }
    const k = kids(n);
    const tail = k.find((c) => is(c, 'bridi_tail', 'gek_sentence'));
    const head = this.terms(k.filter((c) => is(c, 'terms')));
    return tail ? this.tails(tail, head, [], implied) : [];
  }

  /** A bridi tail: one predicate with what follows it, or several joined by «gi'e» and the like sharing what came before. */
  private tails(n: Tree, head: Term[], after: Term[], implied?: { text: string; say: string }): Item[] {
    const k = kids(n);
    if (is(n, 'gek_sentence')) {
      const gek = k.findIndex((c) => is(c, 'gek'));
      if (gek < 0) {
        const pre = k.filter((c) => is(c, 'tag', 'NA_clause'));
        const inner = k.find((c) => is(c, 'gek_sentence'));
        return [...pre.map((c) => this.prefix(c)), ...(inner ? this.tails(inner, head, after, implied) : [])];
      }
      const gik = k.findIndex((c) => is(c, 'gik'));
      const shared = [...this.terms(k.filter((c) => is(c, 'tail_terms'))), ...after];
      const side = (from: number, to: number) => k.slice(from, to).flatMap((c) => (is(c, 'subsentence', 'sentence') ? this.withTerms(c, head, shared, implied) : []));
      return [bit('joins two claims', text(k[gek]!), this.say(this.bare(k[gek]!))), ...side(gek + 1, gik), bit('joins two claims', text(k[gik]!), this.gloss('gi')), ...side(gik + 1, k.length)];
    }
    if (!k.some((c) => is(c, 'gihek', 'gihek_1'))) {
      if (k.some((c) => is(c, 'selbri'))) return [this.claim(k.find((c) => is(c, 'selbri'))!, head, this.terms(k.filter((c) => is(c, 'tail_terms'))), after, implied)];
      const only = k.find((c) => /^bridi_tail|^gek_sentence/.test(labelOf(c)));
      return only ? this.tails(only, head, after, implied) : [];
    }
    // One tail after another; places given after a joined tail belong to every tail before them too (CLL 14.9).
    const isTail = (c: Tree) => /^bridi_tail/.test(labelOf(c));
    const segments: { link: Tree[]; tail?: Tree; terms: Term[] }[] = [{ link: [], terms: [] }];
    for (const c of k) {
      if (is(c, 'gihek', 'gihek_1')) segments.push({ link: [c], terms: [] });
      else if (isTail(c)) segments.at(-1)!.tail = c;
      else if (is(c, 'tail_terms')) segments.at(-1)!.terms.push(...this.terms([c]));
      else segments.at(-1)!.link.push(c);
    }
    return segments.flatMap((seg, i) => {
      const shared = [...segments.slice(Math.max(i, 1)).flatMap((x) => x.terms), ...after];
      const words = seg.link.flatMap(this.bare).filter((w) => !['BO', 'KE', 'KEhE'].includes(w.cls));
      return [
        ...(i ? [bit('joins two claims', text(seg.link.filter((c) => !is(c, 'KEhE_clause'))), this.say(words))] : []),
        ...(seg.tail ? this.tails(seg.tail, head, shared, implied) : []),
      ];
    });
  }

  private withTerms(n: Tree, head: Term[], after: Term[], implied?: { text: string; say: string }): Item[] {
    const k = kids(n);
    if (is(n, 'subsentence')) return k.flatMap((c) => (is(c, 'prenex') ? [this.prenex(c)] : this.withTerms(c, head, after, implied)));
    const tail = k.find((c) => is(c, 'bridi_tail', 'gek_sentence'));
    return tail ? this.tails(tail, [...head, ...this.terms(k.filter((c) => is(c, 'terms')))], after, implied) : [];
  }

  private prefix(c: Tree): Bit {
    return is(c, 'NA_clause') ? bit('denial', text(c), `${this.say(this.bare(c))} …`) : bit('when, where or how', text(c), this.say(this.bare(c)));
  }

  // Terms: things in places, tagged things, and bare tags

  private terms(nodes: Tree[]): Term[] {
    const out: Term[] = [];
    const walk = (n: Tree) => {
      const l = labelOf(n);
      if (l === 'sumti') return void out.push({ kind: 'sumti', node: n });
      if (l === 'term_1' || l === 'nonabs_term' || l === 'term') {
        const k = kids(n);
        const tag = k.find((c) => is(c, 'tag', 'FA_clause', 'NA_clause'));
        const sumti = k.find((c) => is(c, 'sumti'));
        if (!tag) return k.forEach(walk);
        if (is(tag, 'NA_clause')) return void out.push({ kind: 'na', node: n });
        const word = this.bare(tag)[0]?.text ?? '';
        if (is(tag, 'FA_clause')) return void out.push({ kind: 'fa', node: n, place: FA[word], word, sumti });
        return void out.push({ kind: 'tag', node: n, tag, sumti });
      }
      if (l === 'termset') return void out.push({ kind: 'set', node: n });
      if (l === 'VAU_clause' || l === 'CEhE_clause' || l === 'PEhE_clause' || l === 'CU_clause' || l === 'joik_jek') return;
      kids(n).forEach(walk);
    };
    nodes.forEach(walk);
    return out;
  }

  /** A term outside any numbered place: a tagged thing, a denial, or a thing just named. */
  private termBit(t: Term, plain = 'thing'): Bit {
    if (t.kind === 'na') return bit('denial', text(t.node), 'it’s false that … (from this point on)');
    if (t.kind === 'set') return bit('grouped places', text(t.node), 'several places filled together, joined as a group', findAll(t.node, (l) => l === 'sumti').map((s) => this.sumtiBit(s, 'thing')));
    if (t.kind === 'sumti') return this.sumtiBit(t.node, plain);
    if (t.kind === 'fa') return t.sumti ? { ...this.sumtiBit(t.sumti, t.place ? `place ${t.place}` : t.word === 'fai' ? 'displaced place 1' : 'which place?'), text: text(t.node) } : bit('place tag', text(t.node), this.gloss(t.word!));
    const how = this.tag(t.tag!, !!t.sumti);
    if (!t.sumti) return bit(this.tagRole(t.tag!), text(t.node), how);
    const s = this.sumti(t.sumti);
    return bit(this.tagRole(t.tag!), text(t.node), `${how}: ${s.say}`, s.inner);
  }

  private tagRole(tag: Tree): string {
    const cls = new Set(this.bare(tag).map((w) => w.cls));
    if (cls.has('BAI') || cls.has('FIhO')) return 'how, why or with what';
    if (cls.has('CUhE')) return 'question about when, where or how';
    if ([...cls].some((c) => ['VA', 'FAhA', 'VEhA', 'VIhA', 'MOhI', 'FEhE'].includes(c))) return [...cls].some((c) => ['PU', 'ZI', 'ZEhA', 'ZAhO'].includes(c)) ? 'when and where' : 'where';
    if (cls.has('CAhA')) return 'actual or possible';
    return 'when';
  }

  private tag(n: Tree, thing = false): string {
    const fiho = findAll(n, (l) => l === 'selbri')[0];
    if (fiho) return `with the role given by «${text(fiho)}» (${this.selbriGloss(fiho)})`;
    const words = this.bare(n);
    const only = words.length === 1 ? (thing ? AT : ALONE)[words[0]!.text] : undefined;
    if (only) return only;
    const early = words.slice(0, -1);
    const last = words.at(-1)!;
    // In a longer tag each word speaks for itself, and only the last one relates to the thing that follows.
    if (early.length && early.every((w) => ALONE[w.text]) && (thing ? AT : ALONE)[last.text]) return [...early.map((w) => ALONE[w.text]), (thing ? AT : ALONE)[last.text]].join(', ');
    return this.say(words);
  }

  // Predicates

  private claim(selbri: Tree, head: Term[], tail: Term[], after: Term[], implied?: { text: string; say: string }): Claim {
    const { unit, prefixes, node } = this.selbri(selbri);
    const bits: Bit[] = [...prefixes, ...unit.bits];
    const notes: string[] = [];
    const places: Place[] = [];
    const linked = unit.co ? [] : unit.heads.flatMap((h) => h.linked);
    const filled = new Set(linked.map((l) => l.n));

    const fill = (terms: Term[], next: number, into: Place[], taken: Set<number>, extra: Bit[]): { next: number; any: boolean } => {
      let any = false;
      for (const t of terms) {
        if (t.kind === 'sumti' || (t.kind === 'fa' && t.place && t.sumti)) {
          any = true;
          if (t.kind === 'fa') next = t.place!;
          else while (taken.has(next)) next++;
          if (taken.has(next) && t.kind === 'fa') notes.push(`Place ${next} is filled twice. That's allowed, but it makes more than one claim at once and is easy to misread.`);
          const s = this.sumti(t.sumti ?? t.node);
          into.push({ n: next, text: text(t.sumti ?? t.node), ...s });
          taken.add(next);
          next++;
        } else {
          if (t.kind === 'fa' && t.place) {
            any = true;
            next = t.place + 1;
          }
          extra.push(this.termBit(t));
        }
      }
      return { next, any };
    };

    const start = fill(head, 1, places, filled, bits);
    // With nothing before the predicate, place 1 is left out and what follows starts at place 2 (CLL 9.2).
    const next = start.any ? start.next : 2;
    if (unit.co) {
      // After «co», what follows fills the places of the part after it (CLL 5.8).
      const coPlaces: Place[] = [];
      const coBits: Bit[] = [];
      fill([...tail, ...after], 2, coPlaces, new Set(unit.co.heads.flatMap((h) => h.linked.map((l) => l.n))), coBits);
      const inner: Claim = this.finish(unit.co, coPlaces, coBits, [], unit.co.text);
      bits.push(bit('what kind', `co ${unit.co.text}`, `of the type «${unit.co.text}»; what comes after it fills this word’s places, from place 2`, [inner]));
    } else {
      fill([...tail, ...after], next, places, filled, bits);
    }
    if (implied && !places.some((p) => p.text.split(/\s+/).includes(implied.text)) && !findAll(selbri, (l) => l === 'KOhA_clause').some((k) => text(this.wordNode(k)) === implied.text)) {
      const inBits = [...head, ...tail, ...after].some((t) => this.words(t.node).some((w) => w.text === implied.text));
      if (!inBits) {
        let n = 1;
        while (filled.has(n)) n++;
        places.unshift({ n, text: implied.text, say: implied.say, inner: [], implied: true });
        filled.add(n);
      }
    }
    return this.finish(unit, places, bits, notes, text(node));
  }

  /** Puts the places into each head word's definition. */
  private finish(unit: Unit, places: Place[], bits: Bit[], notes: string[], predicate: string): Claim {
    const linkedPlaces: Place[] = unit.heads.flatMap((h) => h.linked.map((l) => ({ n: l.n, text: text(l.node), ...this.sumti(l.node) })));
    const all = [...places, ...linkedPlaces];
    const meanings = unit.heads.map((h): Meaning => {
      const d = h.definition !== undefined ? { definition: h.definition, listed: true, notes: [] } : this.define(h.word);
      const mine = [...places, ...linkedPlaces.filter((_, i) => i < h.linked.length || unit.heads.length === 1)];
      const base = (b: number) => mine.filter((p) => (h.conv[p.n - 1] ?? p.n) === b).map((p) => p.text).join(' / ') || undefined;
      const definition: Meaning['definition'] = [];
      let highest = 0;
      let at = 0;
      for (const m of d.definition.matchAll(/x(\d)/g)) {
        definition.push(d.definition.slice(at, m.index));
        const n = Number(m[1]);
        highest = Math.max(highest, n);
        definition.push({ n, text: base(n) });
        at = m.index + m[0].length;
      }
      definition.push(d.definition.slice(at));
      const extra = highest ? mine.filter((p) => (h.conv[p.n - 1] ?? p.n) > highest && h.word !== 'du') : [];
      const more = extra.map((p) => `«${h.text}» has ${highest} place${highest === 1 ? '' : 's'}, so «${p.text}», in place ${p.n}, has nothing to do there.`);
      return { word: h.word, text: h.text, gloss: this.gloss(h.word), definition: definition.filter((x) => x !== ''), listed: d.listed, notes: [...h.notes, ...d.notes, ...more] };
    });
    return { kind: 'claim', text: predicate, predicate: unit.text, meanings, places: all, bits: [...bits, ...unit.heads.flatMap((h) => h.inner as Bit[])], notes };
  }

  /** The predicate under a selbri node, with the tense and negation words that come before it. */
  private selbri(n: Tree): { unit: Unit; prefixes: Bit[]; node: Tree } {
    const prefixes: Bit[] = [];
    let at = n;
    while (is(at, 'selbri', 'selbri_1')) {
      const k = kids(at);
      for (const c of k) {
        if (is(c, 'tag')) prefixes.push(bit(this.tagRole(c), text(c), this.tag(c)));
        else if (is(c, 'NA_clause')) prefixes.push(bit(text(this.wordNode(c)) === 'na' ? 'denial' : 'confirmation', text(c), `${this.gloss(this.bare(c)[0]!.text)} …`));
      }
      const next = k.find((c) => /^selbri/.test(labelOf(c)));
      if (!next) break;
      at = next;
    }
    return { unit: this.unit(at), prefixes, node: at };
  }

  private unit(n: Tree): Unit {
    const k = kids(n);
    const l = labelOf(n);
    const t = text(n);
    if (/^selbri/.test(l) || l === 'tanru_unit') {
      const sub = k.filter((c) => /^(selbri|tanru_unit)/.test(labelOf(c)));
      if (l === 'selbri') return this.selbri(n).unit;
      if (sub.length === 1) return this.unit(sub[0]!);
      if (l === 'tanru_unit') {
        const u = this.unit(sub[0]!);
        return { ...u, text: t, bits: [...u.bits, bit('shorthand', text(k.slice(1)), 'from now on, this word stands for this predicate')] };
      }
      const co = k.some((c) => is(c, 'CO_clause'));
      if (l === 'selbri_2' && co) return { ...this.unit(sub[0]!), text: t, co: this.unit(sub[1]!) };
      const link = k.filter((c) => !sub.includes(c) && !is(c, 'BO_clause', 'KE_clause', 'KEhE_clause'));
      const units = sub.map((c) => this.unit(c));
      if (link.length) {
        const joiner = bit('joins two predicates', clean(link.map(textOf).join('')), this.say(link.flatMap(this.bare)));
        return { text: t, heads: units.flatMap((u) => u.heads), bits: [...units.flatMap((u) => u.bits), joiner] };
      }
      return { ...units.reduce((a, b) => this.tanru(a, b)), text: t };
    }
    if (l === 'tanru_unit_1') {
      const u = this.unit(k[0]!);
      const args = k.find((c) => /^linkargs/.test(labelOf(c)));
      if (!args || !u.heads[0]) return u;
      const { linked, bits } = this.linkargs(args);
      const last = u.heads.at(-1)!;
      return { ...u, text: t, heads: [...u.heads.slice(0, -1), { ...last, linked }], bits: [...u.bits, ...bits] };
    }
    return this.unit2(n);
  }

  /** Two predicates side by side: the last is the main word, and the first says what kind. Longer rows group from the left. */
  private tanru(first: Unit, last: Unit): Unit {
    return { ...last, text: `${first.text} ${last.text}`, bits: [this.modifier(first, last), ...last.bits] };
  }

  /** What «be … bei …» puts in a word's places, from place 2 (CLL 5.7). */
  private linkargs(n: Tree): { linked: Head['linked']; bits: Bit[] } {
    const terms = this.terms([n]);
    const linked: Head['linked'] = [];
    const bits: Bit[] = [];
    let next = 2;
    for (const t of terms) {
      if (t.kind === 'sumti' || (t.kind === 'fa' && t.place && t.sumti)) {
        if (t.place) next = t.place;
        linked.push({ n: next++, node: t.sumti ?? t.node });
      } else bits.push(this.termBit(t));
    }
    return { linked, bits };
  }

  private modifier(u: Unit, head: Unit): Bit {
    const words = u.heads.map((h) => `${this.gloss(h.word)}${this.swapNote(h)}`).join(' / ');
    const inner: Item[] = [...u.bits];
    if (u.heads.some((h) => h.linked.length)) inner.push(this.finish(u, [], [], [], u.text));
    return bit('what kind', u.text, `${words}: a «${u.text}» kind of «${head.text}»`, inner);
  }

  private swapNote(h: Head): string {
    return h.conv[0] !== 1 ? `, seen from its place ${h.conv[0]}` : '';
  }

  private head(word: string, t: string, extra: Partial<Head> = {}): Unit {
    return { text: t, bits: [], heads: [{ word, text: t, conv: PLACES, linked: [], notes: [], inner: [], ...extra }] };
  }

  private unit2(n: Tree): Unit {
    const t = text(n);
    if (!is(n, 'tanru_unit_2')) {
      const down = kids(n);
      return down.length === 1 ? this.unit(down[0]!) : this.head(t, t);
    }
    const k = kids(n);
    const first = k[0]!;
    const l = labelOf(first);
    const word = this.bare(first)[0]?.text ?? t;
    const rest = k.slice(1);
    const sub = rest.find((c) => /^(tanru_unit|selbri)/.test(labelOf(c)));
    if (l === 'SE_clause' && sub) {
      const u = this.unit(sub);
      const other = SE[word]!;
      const swap = (h: Head): Head => {
        const conv = [...h.conv];
        [conv[0], conv[other - 1]] = [conv[other - 1]!, conv[0]!];
        return { ...h, text: `${word} ${h.text}`, conv, notes: [`«${word}» swaps places 1 and ${other} of «${h.text}».`, ...h.notes] };
      };
      return { ...u, text: t, heads: u.heads.map(swap) };
    }
    if (l === 'NAhE_clause' && sub) {
      const u = this.unit(sub);
      return { ...u, text: t, bits: [bit('scale', text(first), `${this.gloss(word)} «${text(sub)}»`), ...u.bits] };
    }
    if (l === 'KE_clause' && sub) return { ...this.unit(sub), text: t };
    if (l === 'JAI_clause' && sub) {
      const u = this.unit(sub);
      const tag = rest.find((c) => is(c, 'tag'));
      const what = tag ? `the thing «${text(tag)}» would introduce (${this.tag(tag)})` : 'someone or something involved in the event that would normally go there';
      const heads = u.heads.map((h) => ({ ...h, conv: [0, ...h.conv.slice(1)], notes: [`«jai» makes place 1 ${what}. The old place 1 can still be named with «fai».`, ...h.notes] }));
      return { ...u, text: t, heads };
    }
    if (l === 'NU_clause') {
      const inner = k.filter((c) => is(c, 'subsentence', 'sentence')).flatMap((c) => this.sentence(c));
      const body = text(k.filter((c) => is(c, 'subsentence', 'sentence')));
      return this.head(word, t, { definition: `x1 is ${this.gloss(word)} what’s inside: «${body}»${NU2[word] ? `, ${NU2[word]}` : ''}`, inner: [bit('the claim inside', body, '', inner)] });
    }
    if (l === 'ME_clause') {
      const s = rest.find((c) => is(c, 'sumti'));
      const moi = rest.find((c) => is(c, 'MOI_clause'));
      const what = text(s ?? rest.filter((c) => !is(c, 'MEhU_clause', 'MOI_clause')));
      if (moi) return this.head(this.bare(moi)[0]!.text, t, { inner: s ? [this.sumtiBit(s, 'the number')] : [] });
      return this.head('me', t, { definition: `x1 is one of «${what}», or is particular to «${what}» in way x2`, inner: s ? [this.sumtiBit(s, 'converted')] : [] });
    }
    const moi = k.find((c) => is(c, 'MOI_clause'));
    if (moi) {
      const m = this.bare(moi)[0]!.text;
      const num = k.filter((c) => c !== moi);
      const what = this.number(num);
      return this.head(m, t, { definition: MOI[m]?.replace('N', what), inner: [bit('the number', text(num), what)] });
    }
    if (l === 'GOhA_clause') return this.head(word, t, { definition: GOhA[word] });
    if (l === 'NUhA_clause') return this.head(word, t, { definition: `x1 is the result of the math operation «${text(rest)}» applied to x2` });
    // A plain predicate word; words joined with «zei» and words turned into letters keep their full text.
    const words = this.bare(first);
    return this.head(words.length > 1 ? words.map((w) => w.text).join(' ') : word, t);
  }

  private selbriGloss(n: Tree): string {
    const { unit, prefixes } = this.selbri(n);
    const heads = unit.heads.map((h) => `${this.gloss(h.word)}${this.swapNote(h)}`);
    return [...prefixes.map((p) => p.say), ...heads].join(', ');
  }

  // Sumti: the things that fill places

  private sumtiBit(n: Tree, role: string): Bit {
    return { kind: 'bit', role, text: text(n), ...this.sumti(n) };
  }

  /** What a sumti says in English, and the pieces inside it worth opening up. */
  sumti(n: Tree): { say: string; inner: Item[] } {
    const at = open(n, 'sumti_6', 'sumti_5');
    const k = kids(at);
    const l = labelOf(at);
    if (/^sumti(_[1-4])?$/.test(l)) {
      const things = k.filter((c) => /^sumti/.test(labelOf(c)));
      const rel = k.filter((c) => is(c, 'relative_clauses'));
      const link = k.filter((c) => !/^sumti/.test(labelOf(c)) && !is(c, 'relative_clauses', 'VUhO_clause', 'BO_clause', 'KE_clause', 'KEhE_clause'));
      if (things.length > 1) {
        const how = link.map((c) => this.say(this.bare(c)));
        const says = things.map((x) => this.sumti(x).say);
        const forethought = link[0] && is(link[0], 'gek');
        const say = forethought ? `${how[0]}: ${says.join(' + ')}` : says.reduce((a, x, i) => `${a} — ${how[i - 1] ?? how.at(-1) ?? ''} — ${x}`);
        return { say, inner: [...things.map((x) => this.sumtiBit(x, 'one of them')), ...rel.flatMap((x) => this.relatives(x))] };
      }
      if (things.length === 1) {
        const s = this.sumti(things[0]!);
        return { say: s.say, inner: [...s.inner, ...rel.flatMap((r) => this.relatives(r))] };
      }
    }
    if (l === 'sumti_5') {
      const q = k.find((c) => is(c, 'quantifier'));
      const rel = k.filter((c) => is(c, 'relative_clauses')).flatMap((r) => this.relatives(r));
      const thing = k.find((c) => is(c, 'sumti_6'));
      const selbri = k.find((c) => is(c, 'selbri'));
      const num = q ? this.number(q) : '';
      if (thing) {
        const s = this.sumti(thing);
        const more = rel.map((r) => `, ${r.say}`).join('');
        const letter = { da: 'x', de: 'y', di: 'z' }[text(thing)];
        const say = !q ? s.say : letter ? `${things(num)} (${letter})` : `${num} of: ${s.say}`;
        return { say: say + more, inner: [...(q ? [bit('how many', text(q), num)] : []), ...s.inner, ...rel] };
      }
      if (selbri) {
        const d = this.description(selbri);
        const more = rel.map((r) => `, ${r.say}`).join('');
        return { say: `${things(num)} in ${d.say}${more}`, inner: [bit('how many', text(q!), num), ...d.inner, ...rel] };
      }
    }
    if (l === 'sumti_6' || /_clause$/.test(l) || l === 'li_clause') return this.sumti6(at, k);
    return { say: this.say(this.bare(at)), inner: [] };
  }

  private sumti6(at: Tree, k: Tree[]): { say: string; inner: Item[] } {
    const first = /_clause$/.test(labelOf(at)) && !is(at, 'li_clause') ? at : k[0]!;
    if (is(at, 'li_clause') || is(first, 'li_clause')) {
      const li = is(at, 'li_clause') ? k : kids(first);
      return { say: `${this.gloss(this.bare(li[0]!)[0]!.text)} ${this.math(li.slice(1))}`, inner: [] };
    }
    const word = this.bare(first)[0]?.text ?? '';
    const rest = first === at ? [] : k.slice(1);
    const l = labelOf(first);
    if (l === 'KOhA_clause') return { say: /\bkau\b/.test(textOf(first)) ? 'whoever or whatever it is («kau» marks the unknown part)' : this.gloss(word), inner: [] };
    if (l === 'ZO_clause') {
      const w = this.words(first)[1];
      return { say: `the word «${w?.text ?? ''}» (${w ? this.gloss(w.text) : ''})`, inner: [] };
    }
    if (l === 'ZOI_clause') {
      const quoted = this.words(first).find((w) => w.cls === 'foreign')?.text ?? '';
      return { say: word === 'la\'o' ? `the one named “${quoted}”` : `the text “${quoted}”, quoted from another language`, inner: [] };
    }
    if (l === 'LOhU_clause') return { say: 'these words, quoted as words whether or not they make a sentence', inner: [] };
    if (l === 'LU_clause') {
      const t = rest.find((c) => is(c, 'text'));
      return { say: 'what was said, quoted', inner: t ? [bit('the quotation', text(t), 'says:', this.text(t))] : [] };
    }
    if (l === 'LAhE_clause' || l === 'NAhE_clause') {
      const s = rest.find((c) => is(c, 'sumti'));
      const inner = s ? this.sumti(s) : { say: '', inner: [] };
      return { say: `${this.gloss(word)}: ${inner.say}`, inner: inner.inner };
    }
    if (is(first, 'lerfu_string') || is(at, 'lerfu_string')) {
      return { say: `the thing abbreviated «${text(first)}» (a letter standing in for a name or an earlier word)`, inner: [] };
    }
    if (l === 'LA_clause' || l === 'LE_clause') {
      const names = rest.filter((c) => is(c, 'CMEVLA_clause'));
      const rel = rest.filter((c) => is(c, 'relative_clauses')).flatMap((r) => this.relatives(r));
      if (names.length) return { say: `${this.gloss(word)} ${this.name(names)}${rel.map((r) => `, ${r.say}`).join('')}`, inner: rel };
      const tail = rest.find((c) => is(c, 'sumti_tail', 'sumti_tail_1', 'selbri'));
      if (tail) return this.sumtiTail(word, tail);
    }
    if (l === 'BY_clause') return { say: `the thing abbreviated «${text(at)}» (a letter standing in for a name or an earlier word)`, inner: [] };
    return { say: this.say(this.bare(at)), inner: [] };
  }

  /** What follows «lo», «le» or «la»: an owner, a number, relative clauses and the description itself. */
  private sumtiTail(article: string, tail: Tree): { say: string; inner: Item[] } {
    const flat: Tree[] = is(tail, 'selbri') ? [tail] : kids(tail).flatMap((c) => (is(c, 'sumti_tail_1') ? kids(c) : [c]));
    const owner = flat.find((c) => is(c, 'sumti_6'));
    const q = flat.find((c) => is(c, 'quantifier'));
    const selbri = flat.find((c) => is(c, 'selbri'));
    const sumti = flat.find((c) => is(c, 'sumti'));
    const rel = flat.filter((c) => is(c, 'relative_clauses')).flatMap((r) => this.relatives(r));
    const lead: Item[] = [];
    if (owner) lead.push(this.sumtiBit(owner, 'whose (loosely connected with)'));
    if (q) lead.push(bit('how many there are in all', text(q), this.number(q)));
    const more = [...(owner ? [`, connected with ${this.sumti(owner).say}`] : []), ...rel.map((r) => `, ${r.say}`)].join('');
    const num = q ? this.number(q) : '';
    if (!selbri) {
      const s = sumti ? this.sumti(sumti) : { say: '', inner: [] };
      return { say: `${this.gloss(article)} ${num ? `${num} of ` : ''}${s.say}${more}`, inner: [...lead, ...s.inner, ...rel] };
    }
    const d = this.description(selbri);
    let say: string;
    if (article === 'la') say = `the one named «${text(selbri)}» (${this.selbriGloss(selbri)})`;
    else if (d.whole) say = article === 'lo' || article === 'le' ? d.say : `${this.gloss(article)} ${d.say}`;
    else if (article === 'lo') say = `${num ? things(num) : 'something'} in ${d.say}`;
    else if (article === 'le') say = `${num ? `the ${things(num)}` : 'the thing'} I have in mind, in ${d.say}`;
    else say = `${ARTICLE[article] ?? this.gloss(article)} ${num ? `${things(num)} ` : ''}in ${d.say}`;
    return { say: say + more, inner: [...lead, ...d.inner, ...rel] };
  }

  /**
   * What a description picks out: whatever fits place 1 of its predicate, so «zarci» gives place 1 of
   * «zarci» and «se klama» gives place 2 of «klama». `whole` means the words already name the thing
   * itself, as with «nu do cliva», the event of you leaving.
   */
  private description(selbri: Tree): { say: string; inner: Item[]; whole: boolean } {
    const { unit, prefixes } = this.selbri(selbri);
    const inner: Item[] = [...prefixes, ...unit.bits];
    if (unit.co) inner.push(bit('what kind', `co ${unit.co.text}`, `of the type «${unit.co.text}»: ${unit.co.heads.map((h) => this.gloss(h.word)).join(' / ')}`));
    let whole = false;
    const says = unit.heads.map((h) => {
      inner.push(...h.inner);
      const d = h.definition ?? this.define(h.word).definition;
      const place = h.conv[0]!;
      if (place === 1 && h.inner.some((i) => i.kind === 'bit' && i.role === 'the claim inside')) {
        whole = true;
        return `${this.gloss(h.word)} «${h.inner[0]!.text}»`;
      }
      if (place === 0) return `place 1 of «${h.text}»`;
      return `place ${place} of «${h.definition ? h.text.replace(/^(se|te|ve|xe) /, '') : h.word}» (${(place > 1 && placeName(d, place)) || this.gloss(h.word)})`;
    });
    // Linked places («be …») and swapped places are worth seeing in the definition itself.
    if (unit.heads.some((h) => h.linked.length || h.conv[0] !== 1)) {
      const c = this.finish(unit, [{ n: 1, text: 'this thing', say: 'the thing described', inner: [], implied: true }], [], [], unit.text);
      inner.push({ ...c, bits: [] });
    }
    return { say: says.join(' / '), inner, whole };
  }

  private name(names: Tree[]): string {
    return names.map((c) => capital(this.words(c)[0]?.text ?? '')).join(' ');
  }

  private relatives(n: Tree): Bit[] {
    return findAll(n, (l) => l === 'relative_clause_1' || l === 'relative_clause').map((c) => {
      const r = open(c, 'relative_clause_1');
      const k = kids(r);
      const word = this.bare(k[0]!)[0]?.text ?? '';
      const term = this.terms(k.slice(1).filter((x) => /term|sumti/.test(labelOf(x))))[0];
      if (is(k[0]!, 'GOI_clause')) {
        const t = term ? this.termBit(term) : undefined;
        return bit('more about it', text(c), `${this.gloss(word)} ${t?.say ?? ''}`, t?.inner ?? []);
      }
      const body = k.filter((x) => is(x, 'subsentence', 'sentence'));
      const inner = body.flatMap((x) => this.sentence(x, { text: "ke'a", say: this.gloss("ke'a") }));
      const says: Record<string, string> = { noi: 'and by the way «…» is true of it', poi: 'narrowed down to what «…» is true of', voi: 'which I’m describing with «…»' };
      return bit(word === 'noi' ? 'extra detail' : 'which one', text(c), (says[word] ?? this.gloss(word)).replace('…', text(body)), inner);
    });
  }

  // Numbers and math

  private number(n: Tree | Tree[]): string {
    const words = (Array.isArray(n) && !labelOf(n) ? n.flatMap(this.bare) : this.bare(n)).filter((w) => !['BOI', 'VEI', 'VEhO'].includes(w.cls));
    if (words.length === 1) return NUMBER[words[0]!.text] ?? this.gloss(words[0]!.text);
    if (words.every((w) => DIGITS[w.text] || w.text === 'pi')) return words.map((w) => (w.text === 'pi' ? '.' : DIGITS[w.text])).join('');
    // Runs of digits read as one number; the rest word by word.
    const out: string[] = [];
    let run = '';
    for (const w of words) {
      const d = DIGITS[w.text] ?? (w.text === 'pi' && run ? '.' : '');
      if (d) run += d;
      else {
        if (run) out.push(run);
        run = '';
        out.push(w.cls === 'BY' ? w.text : this.gloss(w.text).replace(/ \(.*\)$/, ''));
      }
    }
    if (run) out.push(run);
    return out.join(' ');
  }

  private math(nodes: Tree[]): string {
    return this.number(nodes.filter((c) => !is(c, 'LOhO_clause')));
  }

  // Asides: attitudes, vocatives, comments

  /** Every aside in a text, in order, as they'd be explained on their own. */
  asides(tree: Tree): Bit[] {
    const at = (l: string) => l === 'indicators' || l === 'free';
    return findAll(tree, at).flatMap((n) => [...this.aside(n), ...parts(n).flatMap((c) => (is(n, 'indicators') || is(n, 'free') && isTo(n) ? [] : findAll(c, at)).flatMap((x) => this.aside(x)))]);
  }

  private aside(n: Tree): Bit[] {
    if (is(n, 'indicators')) {
      return parts(n)
        .filter((c) => typeof c !== 'string')
        .map((c) => {
          const words = this.words(c);
          const first = words[0]?.text ?? '';
          const role = first === 'xu' ? 'question' : EVIDENTIAL.has(first) ? 'how you know' : words[0]?.cls === 'UI' ? 'feeling or comment' : 'strength';
          return bit(role, words.map((w) => w.text).join(' '), this.say(words));
        })
        .filter((b) => b.text);
    }
    const k = kids(n);
    const words = this.bare(n);
    const cls = words[0]?.cls;
    const inner = k.find((c) => is(c, 'sumti'));
    const selbri = k.find((c) => is(c, 'selbri'));
    const names = k.filter((c) => is(c, 'CMEVLA_clause'));
    if (cls === 'COI' || cls === 'DOI') {
      const greet = words.filter((w, i) => (w.cls === 'COI' || w.cls === 'DOI' || w.cls === 'NAI') && i < 4);
      const who = inner ? this.sumti(inner).say : names.length ? this.name(names) : selbri ? this.selbriGloss(selbri) : '';
      return [bit('speaking to someone', words.map((w) => w.text).join(' '), [this.say(greet), who].filter(Boolean).join(' → '))];
    }
    if (cls === 'TO') {
      const t = k.find((c) => is(c, 'text'));
      return [bit('aside', clean(textOf(n)), 'said in passing', t ? this.text(t) : [])];
    }
    if (cls === 'SEI') return [bit('comment on the sentence', clean(textOf(n)), 'said about the sentence, not as part of it', selbri ? [this.claim(selbri, this.terms(k.filter((c) => is(c, 'terms'))), [], [])] : [])];
    if (cls === 'SOI') return [bit('and the other way round', clean(textOf(n)), 'the claim also holds with these swapped', k.filter((c) => is(c, 'sumti')).map((c) => this.sumtiBit(c, 'swapped')))];
    if (cls === 'XI') return [];
    const mai = k.find((c) => is(c, 'MAI_clause'));
    if (mai && this.bare(mai)[0]?.text === "la'a'o") return [bit('how sure', clean(textOf(n)), `I give this ${this.number(k.filter((c) => c !== mai))} decibans`)];
    if (mai) return [bit('numbering', clean(textOf(n)), `point number ${this.number(k.filter((c) => c !== mai))}`)];
    return [bit('note', clean(textOf(n)), this.say(words))];
  }

  // The whole text

  private remarks(tree: Tree, items: Item[]): string[] {
    const out: string[] = [];
    const words = this.words(tree).map((w) => w.text);
    const has = (w: string) => words.includes(w);
    const kau = has('kau');
    if (words.some((w, i) => w === 'xu' && words[i + 1] !== 'kau')) out.push('This is a yes-or-no question («xu»). Answer with «go\'i» for yes or «na go\'i» for no.');
    if (!kau) {
      const blanks = ['ma', 'mo', 'xo', "fi'a", "cu'e", 'ji', "ge'i", "gi'i", "gu'i", "je'i"].filter(has);
      if (blanks.length) out.push(`This is a question: the listener fills in the blank at ${blanks.map((b) => `«${b}»`).join(' and ')}.`);
    }
    if (has('ko')) out.push('This is a request or a command: «ko» means “you”, and asks you to make the sentence true.');
    const claims = items.some((i) => i.kind === 'claim');
    if (!claims && items.length && findAll(tree, (l) => l === 'fragment').length) {
      const named = findAll(tree, (l) => l === 'fragment').some((f) => findAll(f, (l) => l === 'sumti').length);
      if (named) out.push('There’s no main predicate here, so this names things without saying anything about them. That’s fine as an answer to a question, but it isn’t a full sentence.');
    }
    return out;
  }

  private unknown(tree: Tree): View['unknown'] {
    const out = new Map<string, string[]>();
    for (const w of this.words(tree)) {
      if (['foreign', 'cmevla'].includes(w.cls) || /^\d+$/.test(w.text) || this.lang.gloss(w.text) || this.lang.lookup(w.text)) continue;
      if (w.cls === 'lujvo' && splitLujvo(this.lang, w.text)) continue;
      out.set(w.text, this.near(w.text));
    }
    return [...out].map(([word, near]) => ({ word, near }));
  }

  /** Dictionary roots one letter away: likely what was meant. */
  near(word: string): string[] {
    const out: string[] = [];
    for (const e of this.lang.entries()) {
      if (e.type !== 'gismu' && e.type !== 'cmavo') continue;
      if (Math.abs(e.word.length - word.length) <= 1 && oneApart(e.word, word)) out.push(e.word);
    }
    return out.slice(0, 5);
  }
}

interface Term {
  kind: 'sumti' | 'fa' | 'tag' | 'na' | 'set';
  node: Tree;
  sumti?: Tree;
  place?: number;
  word?: string;
  tag?: Tree;
}

/** Tense and place words on their own, and before a thing they relate to. */
const ALONE: Record<string, string> = { pu: 'in the past', ca: 'now', ba: 'in the future', vi: 'here', va: 'a little way off', vu: 'far away' };
const AT: Record<string, string> = {
  pu: 'before', ca: 'at the time of', ba: 'after', vi: 'right by', va: 'near', vu: 'far from',
  "pu'o": 'leading up to', "co'a": 'at the start of', "ca'o": 'during', "co'i": 'at the moment of', "mo'u": 'at the completion of',
  "co'u": 'at the end of', "za'o": 'on past the end of', "ba'o": 'in the aftermath of',
};
const THEN: Record<string, string> = { ba: 'then, later', pu: 'and before that', ca: 'and at the same time' };

/** A parenthesis («to … toi») shows its own contents, asides included. */
const isTo = (n: Tree) => parts(n).some((c) => is(c, 'TO_clause'));

const things = (num: string) => (num === 'one' || num === 'at least one' ? `${num} thing` : num === 'every' ? 'everything' : num === 'zero' ? 'nothing' : `${num} things`);

const ARTICLE: Record<string, string> = {
  loi: 'a group acting together, of things',
  lei: 'the group I have in mind, of things',
  "lo'i": 'the set of all things',
  "le'i": 'the set I have in mind, of things',
  "lo'e": 'the typical thing',
  "le'e": 'the stereotypical thing',
};

const EVIDENTIAL = new Set(["za'a", "pe'i", "ti'e", "ja'o", "ka'u", "se'o", "su'a", "ru'a", "ju'a", "ca'e", "ba'a"]);

/** Second places of the abstraction words that have one. */
const NU2: Record<string, string> = {
  nu: '', "mu'e": '', "pu'u": 'with stages x2', "za'i": '', "zu'o": 'made up of the repeated actions x2',
  ka: '', ni: 'measured on scale x2', "du'u": 'put into words as x2', "si'o": 'in the mind of x2', "li'i": 'as lived by x2', jei: 'judged by standard x2', "su'u": 'an abstraction of type x2',
};

const MOI: Record<string, string> = {
  moi: 'x1 is number N in the set x2, in the order x3',
  mei: 'x1 is a group of N, made from the set x2, with members x3',
  "si'e": 'x1 is N as a portion of the whole x2',
  "cu'o": 'the event x1 has probability N under conditions x2',
  "va'e": 'x1 is at position N on scale x2',
  // Lojprob's (packs/lojprob).
  "cu'o'o": 'the event x1 has odds of N decibans under conditions x2, by the judgment of x3',
  "ja'o'o": 'x1 is N decibans of evidence for x2 over x3, given x4',
  "ku'a'o": 'x1 and x2 overlap by N decibans as evidence for x3 over x4',
};

const GOhA: Record<string, string> = {
  du: 'x1 is the same thing as x2',
  mo: 'x1 … what? The answer is a predicate that makes this true.',
  "go'i": 'The last claim over again, with its places kept unless you fill them. As an answer, it means yes.',
  "go'e": 'The claim before last over again, with its places kept unless you fill them.',
  "go'a": 'A recent claim over again, with its places kept unless you fill them.',
  "go'u": 'A claim from much earlier over again, with its places kept unless you fill them.',
  "go'o": 'A claim still to come.',
  nei: 'This very claim.',
  "no'a": 'The claim this one sits inside.',
  "co'e": 'x1 stands in some unstated relation to x2, x3 and so on',
  "bu'a": 'some relation or other holds of x1, x2 and so on',
  "bu'e": 'some relation or other holds of x1, x2 and so on',
  "bu'i": 'some relation or other holds of x1, x2 and so on',
};

const capital = (s: string) => s.replace(/(^|\s)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

/** Little words' entries describe the word before giving its places; keep the part with the places. */
function trimDefinition(e: Entry): string {
  if (!e.type.includes('cmavo')) return e.definition;
  const part = e.definition.split(/;\s*/).find((p) => /x1/.test(p));
  return part ?? e.definition;
}

/** The words around a place in a definition: for place 2 of klama, "destination". */
export function placeName(definition: string, n: number): string | undefined {
  const m = definition.match(new RegExp(`((?:[\\w/'’()\\[\\]-]+ ){0,4})x${n}(?!\\d)`));
  if (!m) return undefined;
  const words = m[1]!.trim().split(' ').slice(-3);
  while (words.length > 1 && /^(x\d.*|to|the|a|an|of|and|or|by|from|via|with|using|for|in|on|at|is|as|goes|comes\/goes)$/i.test(words[0]!)) words.shift();
  const name = words.join(' ').replace(/[()[\]]/g, '').trim();
  return name && !/^x\d/.test(name) ? name : undefined;
}

function oneApart(a: string, b: string): boolean {
  if (a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  if (a.length === b.length) return ra.slice(1) === rb.slice(1) || (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
  return a.length > b.length ? ra.slice(1) === rb : ra === rb.slice(1);
}
