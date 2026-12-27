import { parseTerm } from './parse';
import { unfold, type Defs } from './reduce';

// The terms of Unit 2 that later lessons and cards use by name. Each may use the ones above it.

const SOURCE: [string, string][] = [
  ['true', 'λt f. t'],
  ['false', 'λt f. f'],
  ['not', 'λp. p false true'],
  ['and', 'λp q. p q false'],
  ['or', 'λp q. p true q'],
  ['pair', 'λa b s. s a b'],
  ['first', 'λp. p true'],
  ['second', 'λp. p false'],
  ['succ', 'λn f x. f (n f x)'],
  ['plus', 'λm n f x. m f (n f x)'],
  ['times', 'λm n f. m (n f)'],
  ['iszero', 'λn. n (λx. false) true'],
  ['shift', 'λp. pair (second p) (succ (second p))'],
  ['pred', 'λn. first (n shift (pair 0 0))'],
  ['Y', 'λg. (λx. g (x x)) (λx. g (x x))'],
];
export const SAID: Record<string, string> = Object.fromEntries(SOURCE);
export const LIBRARY: Defs = {};
for (const [name, text] of SOURCE) LIBRARY[name] = unfold(parseTerm(text), LIBRARY);

/** The library's terms with these names, and a card's own definitions, each of which may use the ones before it. */
export function definitions(names: readonly string[] = [], own: Record<string, string> = {}): Defs {
  const out: Defs = {};
  for (const n of names) { if (!LIBRARY[n]) throw new Error(`the library has no “${n}”`); out[n] = LIBRARY[n]; }
  for (const [n, text] of Object.entries(own)) out[n] = unfold(parseTerm(text), { ...LIBRARY, ...out });
  return out;
}
