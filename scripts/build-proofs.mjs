// Makes content/python/files/proofs.json for the capstone of the JavaScript course: right proofs in
// forall x's truth-functional logic, and proofs spoiled by one or two small changes, each with the
// numbers of its wrong lines as the app's own checker finds them.
// Run: node scripts/build-proofs.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const { checkProof, TFL_BASIC } = await vite.ssrLoadModule('/src/logic/proof.ts');
const { tryParse } = await vite.ssrLoadModule('/src/logic/parse.ts');
const { parseBarLine } = await vite.ssrLoadModule('/src/logic/barproof.ts');

// The same small random numbers every time, so that the file only changes when this script does.
let seed = 20261226;
const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const pick = (xs) => xs[random(xs.length)];

const SIGN = { and: '∧', or: '∨', imp: '→', iff: '↔' };
/** With every inner bracket, since the course's parser allows no chains. */
const inner = (f) => (f.k === 'pred' ? f.p : f.k === 'bot' ? '⊥' : f.k === 'not' ? `¬${inner(f.a)}` : `(${inner(f.a)} ${SIGN[f.k]} ${inner(f.b)})`);
const print = (f) => inner(f).replace(/^\((.*)\)$/s, '$1');
const isTfl = (f) => (f.k === 'pred' ? f.args.length === 0 : f.k === 'bot' ? true : f.k === 'not' ? isTfl(f.a) : f.a && f.b ? isTfl(f.a) && isTfl(f.b) : false);

/** A proof as the course writes it, or null when it isn't in the basic rules or can't be read. */
function read(rows) {
  const lines = rows.map(parseBarLine);
  const out = [];
  for (const l of lines) {
    const p = l && tryParse(l.formula);
    const [rule, ...cites] = l ? l.rule.replace(/-/g, '–').split(/[\s,]+/).filter(Boolean) : [];
    if (!p?.ok || !isTfl(p.formula) || !['PR', 'AS', ...TFL_BASIC].includes(rule)) return null;
    out.push({ depth: l.depth, f: p.formula, rule, cites: cites.map((c) => c.split('–').map(Number)) });
  }
  return out;
}
const text = (lines) => lines.map((l) => `${'|'.repeat(l.depth + 1)} ${print(l.f)} : ${l.rule}${l.cites.length ? ` ${l.cites.map((c) => c.join('–')).join(', ')}` : ''}`);
const wrong = (lines) => checkProof(text(lines).map(parseBarLine), undefined, ['PR', 'AS', ...TFL_BASIC]).lines.flatMap((l, i) => (l.ok ? [] : [i + 1]));

// Left out: the bare number of a subproof of one line, which the app also takes but the course doesn't
// teach, and an assumption in the main proof, where it isn't clear what the lines below belong to.
const loose = (lines) => lines.some((l) => (l.rule === 'AS' && l.depth === 0) || ['→I', '¬I', 'IP', '↔I'].includes(l.rule) && l.cites.some((c) => c.length === 1));

const sources = [];
let block = [];
for (const row of [...readFileSync('tests/proofs/good.txt', 'utf8').split('\n'), '## end']) {
  if (row.startsWith('##')) { sources.push(block); block = []; } else if (row.startsWith('|')) block.push(row);
}
// Every proof the logic course shows or takes as an answer.
const walk = (v) => { if (Array.isArray(v)) { if (v.length && v.every((x) => typeof x === 'string' && /^\|+ .+ : \S/.test(x))) sources.push(v); else v.forEach(walk); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
for (const d of readdirSync('content/fol')) if (d === 'course.json') walk(JSON.parse(readFileSync(`content/fol/${d}`, 'utf8')));

const good = new Map();
for (const s of sources) { const p = read(s); if (p?.length && !loose(p) && !wrong(p).length) good.set(text(p).join('\n'), p); }

const others = (f) => (f.k === 'pred' ? [{ k: 'pred', p: f.p === 'A' ? 'B' : 'A', args: [] }, { k: 'not', a: f }] : f.k === 'bot' ? [{ k: 'pred', p: 'A', args: [] }] : f.k === 'not' ? [f.a, { k: 'not', a: f }] : [f.a, f.b, { ...f, a: f.b, b: f.a }, { ...f, k: pick(Object.keys(SIGN).filter((k) => k !== f.k)) }, { k: 'not', a: f }]);
const CHANGES = [
  (l) => { if (!l.cites.length) return false; const c = pick(l.cites); const i = random(c.length); c[i] = Math.max(1, c[i] + pick([-2, -1, 1, 2])); return c.length === 1 || c[0] <= c[1]; },
  (l) => { if (l.cites.length < 2) return false; l.cites.splice(random(l.cites.length), 1); return true; },
  (l) => { if (l.rule === 'PR' || l.rule === 'AS') return false; l.rule = pick(TFL_BASIC); return true; },
  (l) => { l.f = pick(others(l.f)); return true; },
  (l) => { l.depth = Math.max(0, l.depth + pick([-1, 1])); return true; },
  (l) => { if (l.rule === 'PR') { l.rule = 'AS'; return true; } if (l.rule === 'AS') { l.rule = 'PR'; return true; } return false; },
];
const copy = (p) => p.map((l) => ({ ...l, cites: l.cites.map((c) => [...c]) }));

const out = new Map([...good].map(([t]) => [t, []]));
const base = [...good.values()];
const kinds = [0, 0, 0, 0, 0, 0];
for (let tries = 0; tries < 20_000 && out.size < 400; tries++) {
  const p = copy(pick(base));
  const k = kinds.indexOf(Math.min(...kinds));
  kinds[k]++;
  if (!CHANGES[k](pick(p)) || loose(p)) continue;
  if (random(4) === 0 && (!CHANGES[random(4)](pick(p)) || loose(p))) continue;
  const t = text(p).join('\n');
  if (!out.has(t)) out.set(t, wrong(p));
}
const all = [...out];
writeFileSync('content/python/files/proofs.json', `[\n${all.map((x) => JSON.stringify({ proof: x[0], wrong: x[1] })).join(',\n')}\n]\n`);
console.log(all.length, 'proofs,', all.filter(([, w]) => !w.length).length, 'of them right');
await vite.close();
