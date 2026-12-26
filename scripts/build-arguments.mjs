// Makes content/python/files/arguments.json for the capstone of the metalogic course: arguments in
// first-order logic without identity, each with whether it's valid. The ones from the logic course
// come with the app's own proof or counterexample; the made-up ones are decided by the app's
// resolution prover (src/meta/resolution.ts) and its search for counterexamples (src/logic/models.ts).
// Run: node scripts/build-arguments.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const { tryParse } = await vite.ssrLoadModule('/src/logic/parse.ts');
const { findCounterModel } = await vite.ssrLoadModule('/src/logic/models.ts');
const { argumentClauses, refutation } = await vite.ssrLoadModule('/src/meta/cards.ts');

let seed = 20261226;
const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const parseOrThrow = (s) => { const p = tryParse(s); if (!p.ok) throw new Error(`${s}: ${p.message}`); return p.formula; };
const pick = (xs) => xs[random(xs.length)];

const SIGN = { and: '∧', or: '∨', imp: '→', iff: '↔' };
const plain = (f) => (f.k === 'pred' ? true : f.k === 'not' || f.k === 'all' || f.k === 'ex' ? plain(f.a) : SIGN[f.k] ? plain(f.a) && plain(f.b) : false);
/** With every inner bracket, since the course's reader allows no chains. */
const inner = (f) => {
  if (f.k === 'pred') return f.args.length ? `${f.p}(${f.args.map((t) => t.s).join(',')})` : f.p;
  if (f.k === 'not') return `¬${inner(f.a)}`;
  if (f.k === 'all' || f.k === 'ex') return `${f.k === 'all' ? '∀' : '∃'}${f.v}${inner(f.a)}`;
  return `(${inner(f.a)} ${SIGN[f.k]} ${inner(f.b)})`;
};
const print = (f) => inner(f).replace(/^\((.*)\)$/s, '$1');

/** true or false, with a reason that has been checked, or null when neither was found. */
function verdict(premises, conclusion) {
  const s = refutation(argumentClauses([...premises, conclusion]));
  const m = findCounterModel(premises.map((p) => parseOrThrow(p)), parseOrThrow(conclusion), 3);
  if (s.found && m) throw new Error(`the app contradicts itself: ${premises} / ${conclusion}`);
  return s.found ? true : m || s.closed ? false : null;
}

const all = new Map();
const add = (premises, conclusion, valid) => all.set([...premises, conclusion].join(' / '), { premises, conclusion, valid });
for (const d of JSON.parse(readFileSync('content/fol/course.json', 'utf8')).decks) for (const c of d.cards) {
  if (c.kind !== 'proof' && c.kind !== 'countermodel') continue;
  const fs = [...c.premises, c.conclusion].map((s) => parseOrThrow(s));
  if (!fs.every(plain)) continue;
  const [conclusion, ...rest] = fs.map(print).reverse();
  const valid = c.kind === 'proof';
  if (verdict(rest.reverse(), conclusion) !== valid) throw new Error(`the prover disagrees with the logic course: ${c.id}`);
  add(rest, conclusion, valid);
}
const fromCourse = all.size;

const ATOMS = ['F(x)', 'G(x)', 'H(x)', '¬F(x)', '¬G(x)', 'R(x,a)', '∃y R(x,y)', '∀y R(x,y)', '∃y R(y,x)'];
const SHAPES = [
  () => `∀x (${pick(ATOMS)} → ${pick(ATOMS)})`, () => `∃x (${pick(ATOMS)} ∧ ${pick(ATOMS)})`, () => `∀x (${pick(ATOMS)} ∨ ${pick(ATOMS)})`,
  () => `∀x ${pick(ATOMS)}`, () => `∃x ${pick(ATOMS)}`, () => `¬∃x (${pick(ATOMS)} ∧ ${pick(ATOMS)})`, () => pick(ATOMS).replace(/x/g, 'a'), () => `∃x ${pick(ATOMS)} → ∀x ${pick(ATOMS)}`,
];
const count = { true: 0, false: 0 };
for (let tries = 0; tries < 20_000 && count.true + count.false < 60; tries++) {
  const [a, b, c] = [0, 0, 0].map(() => print(parseOrThrow(pick(SHAPES)())));
  if (a === b || b === c || a === c) continue;
  const v = verdict([a, b], c);
  // Not worth asking if one premise is enough, or if the premises contradict each other.
  if (v === null || count[v] >= 30 || (v && (verdict([a], c) || verdict([b], c) || verdict([a, b], '∃x (F(x) ∧ ¬F(x))')))) continue;
  if (!all.has([a, b, c].join(' / '))) { add([a, b], c, v); count[v]++; }
}
const out = [...all.values()];
writeFileSync('content/python/files/arguments.json', `[\n${out.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`);
console.log(out.length, 'arguments,', fromCourse, 'from the logic course,', out.filter((x) => x.valid).length, 'valid');
await vite.close();
