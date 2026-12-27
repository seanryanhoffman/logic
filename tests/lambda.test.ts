import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseBarLine } from '../src/logic/barproof';
import { normalizeRuleName, type ProofLineInput } from '../src/logic/proof';
import { parseTerm } from '../src/lambda/parse';
import { checkHol } from '../src/lambda/proof';
import { search } from '../src/lambda/models';
import { print, type Term } from '../src/lambda/terms';
import { TooBig } from '../src/lambda/models';

const s = (text: string) => parseTerm(text, true);

interface Block { title: string; lines: ProofLineInput[]; expect?: { line: number; re: RegExp } }
function read(file: string): Block[] {
  const out: Block[] = [];
  for (const raw of readFileSync(new URL(`./proofs/${file}`, import.meta.url), 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || /^#(?!#)/.test(line)) continue;
    const b = out[out.length - 1]!;
    if (line.startsWith('## ')) out.push({ title: line.slice(3), lines: [] });
    else if (line.startsWith('expect:')) { const x = /^expect:\s*(\d+)\s*\/(.*)\/$/.exec(line)!; b.expect = { line: Number(x[1]), re: new RegExp(x[2]!) }; }
    else b.lines.push(parseBarLine(line)!);
  }
  return out;
}
const word = (l: ProofLineInput) => normalizeRuleName(l.rule.trim().split(/[\s:]/)[0]!);
const imp = (a: Term, b: Term): Term => ({ k: 'imp', a, b });
/** What each line claims, as one sentence that has to be true in every standard model. */
function claims(lines: readonly ProofLineInput[], read: readonly (Term | null)[]): Term[] {
  const stack: Term[] = [];
  const premises: Term[] = [];
  return lines.map((l, i) => {
    const f = read[i]!;
    if (word(l) === 'PR') premises.push(f);
    if (word(l) === 'AS') { stack.length = l.depth - 1; stack.push(f); } else stack.length = Math.min(stack.length, l.depth);
    return [...premises].reverse().reduce((g, p) => imp(p, g), [...stack].reverse().reduce((g, a) => imp(a, g), f));
  });
}
const seen = new Map<string, boolean>();
function refuted(f: Term, given: Parameters<typeof search>[2]): boolean {
  const k = print(f, true);
  if (!seen.has(k)) {
    let bad = false;
    try { bad = !!search([f], ([x]) => !x, { ...given, maxSize: 2, budget: 3000, samples: 300 }).found; } catch (e) { if (!(e instanceof TooBig)) throw e; }
    seen.set(k, bad);
  }
  return seen.get(k)!;
}
function unsound(lines: readonly ProofLineInput[]): string[] {
  const res = checkHol(lines);
  const to = res.lines.findIndex((r) => !r.ok);
  return claims(to < 0 ? lines : lines.slice(0, to), res.read).flatMap((f, i) => (refuted(f, { given: res.types }) ? [`line ${i + 1}: ${lines[i]!.formula} : ${lines[i]!.rule}`] : []));
}

const good = read('hol-good.txt');
describe('proofs in higher-order logic', () => {
  for (const b of good) it(b.title, () => {
    const premises = b.lines.filter((l) => word(l) === 'PR').map((l) => s(l.formula));
    const res = checkHol(b.lines, { premises, conclusion: s(b.lines[b.lines.length - 1]!.formula) });
    expect(res.lines.flatMap((r, i) => r.messages.map((x) => `line ${i + 1}: ${x}`))).toEqual([]);
    expect(res.complete, res.status).toBe(true);
    expect(unsound(b.lines)).toEqual([]);
  });
  for (const b of read('hol-bad.txt')) it(`refuses: ${b.title}`, () => {
    const r = checkHol(b.lines).lines[b.expect!.line - 1]!;
    expect(r.messages.join(' | ')).toMatch(b.expect!.re);
    expect(unsound(b.lines)).toEqual([]);
  });
  it('never accepts a step that doesn’t follow', () => {
    const failures = new Set<string>();
    let tried = 0;
    let accepted = 0;
    const lines = good.flatMap((b) => b.lines.map((l) => l.formula));
    for (const b of good) for (let i = 0; i < b.lines.length; i++) {
      const put = (patch: Partial<ProofLineInput>) => b.lines.map((l, j) => (j === i ? { ...l, ...patch } : l));
      const l = b.lines[i]!;
      const [cited, extra] = l.rule.split(':');
      const numbers = cited!.trim().split(/\s+/).slice(1).join(' ');
      const all = [
        ...[...b.lines.map((x) => x.formula), ...lines.filter((_, j) => (j + i) % 5 === 0)].map((formula) => put({ formula })),
        ...['∀E', '∀I', '∃I', '∃E', '=E', 'β', 'Ext', '→I', '→E', 'R', '¬E'].map((r) => put({ rule: `${r} ${numbers}${extra ? `:${extra}` : ''}` })),
        ...Array.from({ length: i }, (_, n) => put({ rule: `${word(l)} ${n + 1}${extra ? `:${extra}` : ''}` })),
        ...Array.from({ length: i }, (_, n) => put({ rule: `=E ${n + 1}, ${i}` })),
        ...['F', 'a', 'λx. F(x)', 'λx. ¬F(x)', 'λx. x = a', 'λx. ⊥'].map((x) => put({ rule: `${cited!.trim()}: ${x}` })),
        put({ depth: l.depth + 1 }), put({ depth: Math.max(0, l.depth - 1) }),
      ];
      for (const x of all) {
        tried++;
        const res = checkHol(x);
        if (!res.lines[i]!.ok) continue;
        accepted++;
        unsound(x).forEach((u) => failures.add(`${b.title}: ${u}`));
      }
    }
    expect([...failures]).toEqual([]);
    expect(tried).toBeGreaterThan(1500);
    expect(accepted).toBeGreaterThan(100);
  }, 120_000);
});
