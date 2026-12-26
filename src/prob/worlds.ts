import { parse } from '../logic/parse';
import { isTFL, type Formula } from '../logic/syntax';
import { evalTFL, lettersOf, valuations } from '../logic/truth';
import { add, div, evaluate, ONE, same, show, sub, ZERO, type Num } from './num';

// Chances for sentences. A "world" is a row of the truth table: one way for every letter to be true
// or false. A table gives each world a chance, and a sentence's chance is the sum over the worlds
// where it's true.

export interface Worlds {
  letters: string[];
  /** One chance per row, in the order of `valuations(letters)`: all true first. */
  p: Num[];
}

function sentence(text: string, letters: readonly string[]): Formula {
  const f = parse(text);
  if (!isTFL(f)) throw new Error(`“${text}” isn’t a sentence of TFL.`);
  const extra = lettersOf([f]).filter((l) => !letters.includes(l));
  if (extra.length) throw new Error(`The table has no letter ${extra.join(', ')}.`);
  return f;
}

export function chanceOf(f: Formula, w: Worlds): Num {
  return valuations(w.letters).reduce((sum, v, i) => (evalTFL(f, v) ? add(sum, w.p[i]!) : sum), ZERO);
}

/** P(…), where a single `|` outside brackets reads as "given". Null when what's given has no chance at all. */
export function chanceFor(inside: string, w: Worlds): Num | null {
  let open = 0;
  let bar = -1;
  for (let i = 0; i < inside.length; i++) {
    if ('(['.includes(inside[i]!)) open++;
    else if (')]'.includes(inside[i]!)) open--;
    else if (inside[i] === '|' && !open) { bar = i; break; }
  }
  if (bar < 0) return chanceOf(sentence(inside, w.letters), w);
  const [a, b] = [sentence(inside.slice(0, bar), w.letters), sentence(inside.slice(bar + 1), w.letters)];
  const given = chanceOf(b, w);
  return given.x === 0 ? null : div(chanceOf({ k: 'and', a, b }, w), given);
}

const SIGNS = ['!=', '≠', '<=', '≤', '>=', '≥', '<', '>', '='] as const;
type Sign = (typeof SIGNS)[number];
const holds: Record<Sign, (a: Num, b: Num) => boolean> = {
  '=': same, '!=': (a, b) => !same(a, b), '≠': (a, b) => !same(a, b),
  '<': (a, b) => a.x < b.x && !same(a, b), '>': (a, b) => a.x > b.x && !same(a, b),
  '<=': (a, b) => a.x <= b.x || same(a, b), '≤': (a, b) => a.x <= b.x || same(a, b),
  '>=': (a, b) => a.x >= b.x || same(a, b), '≥': (a, b) => a.x >= b.x || same(a, b),
};

/** Splits "P(A ∧ B) != P(A) * P(B)" at its sign, which stands outside every bracket (a formula may hold an = or a >). */
export function splitCondition(c: string): [string, Sign, string] {
  let open = 0;
  for (let i = 0; i < c.length; i++) {
    if (c[i] === '(' || c[i] === '[') open++;
    else if (c[i] === ')' || c[i] === ']') open--;
    else if (!open) {
      const s = SIGNS.find((x) => c.startsWith(x, i));
      if (s) return [c.slice(0, i), s, c.slice(i + s.length)];
    }
  }
  throw new Error(`“${c}” has no =, < or > in it.`);
}

/** Works out one side of a condition. */
export function valueIn(text: string, w: Worlds): Num {
  return evaluate(text, (inside) => {
    const p = chanceFor(inside, w);
    if (!p) throw new Error(`P(${inside.trim()}) has no value, because what’s given has chance 0.`);
    return p;
  });
}

export interface ConditionResult { ok: boolean; say: string }

/** Whether a table meets a condition, with what the two sides come to. */
export function checkCondition(c: string, w: Worlds): ConditionResult {
  const [l, sign, r] = splitCondition(c);
  try {
    const [a, b] = [valueIn(l, w), valueIn(r, w)];
    const plain = (t: string) => /^[\s\d./%-]*$/.test(t);
    const say = [l, r].map((t, i) => (plain(t) ? '' : `\`${pretty(t)}\` is ${show([a, b][i]!)}`)).filter(Boolean).join(' and ');
    return { ok: holds[sign](a, b), say };
  } catch (e) {
    return { ok: false, say: e instanceof Error ? e.message : String(e) };
  }
}

const pretty = (t: string) => t.trim().replace(/&/g, '∧').replace(/~/g, '¬').replace(/<->/g, '↔').replace(/->/g, '→').replace(/\*/g, '×').replace(/!=/g, '≠');
/** A condition as it's shown: with the signs of logic. */
export const showCondition = (c: string): string => pretty(c).replace(/<=/g, '≤').replace(/>=/g, '≥');

/** What's wrong with the chances themselves, or null: each from 0 to 1, together 1. */
export function tableProblem(p: readonly Num[]): string | null {
  if (p.some((x) => x.x < 0 || x.x > 1)) return 'Every chance has to be between 0 and 1.';
  const sum = p.reduce(add, ZERO);
  if (same(sum, ONE)) return null;
  const off = sub(ONE, sum);
  return `Together they come to ${show(sum, 'number')}, not 1: ${show(off.x < 0 ? sub(sum, ONE) : off, 'number')} ${off.x < 0 ? 'too much' : 'is missing'}.`;
}
