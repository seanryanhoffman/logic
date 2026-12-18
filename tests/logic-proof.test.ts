import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findCounterModel } from '../src/logic/models';
import { parse } from '../src/logic/parse';
import { print } from '../src/logic/print';
import { ALL_RULES, checkProof, normalizeRuleName, TFL_BASIC, type ProofLineInput } from '../src/logic/proof';
import { isTFL, type Formula } from '../src/logic/syntax';
import { entailsTFL } from '../src/logic/truth';

// The proof files use one line per proof line: "<bars> formula : rule". One bar is the main proof,
// two bars a subproof, and so on. A block starts with "## title" and may say "rules: basic-tfl" or
// (in bad.txt) "expect: <line> /<regex>/".

interface Block {
  title: string;
  lines: ProofLineInput[];
  basicOnly: boolean;
  expect?: { line: number | 'incomplete'; re: RegExp };
}

function readBlocks(file: string): Block[] {
  const text = readFileSync(new URL(`./proofs/${file}`, import.meta.url), 'utf8');
  const blocks: Block[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#') && !line.startsWith('##')) continue;
    if (line.startsWith('## ')) {
      blocks.push({ title: line.slice(3), lines: [], basicOnly: false });
      continue;
    }
    const b = blocks[blocks.length - 1];
    if (line === 'rules: basic-tfl') b.basicOnly = true;
    else if (line.startsWith('expect:')) {
      const m = /^expect:\s*(\d+|incomplete)\s*\/(.*)\/$/.exec(line);
      if (!m) throw new Error(`Bad expect line: ${line}`);
      b.expect = { line: m[1] === 'incomplete' ? 'incomplete' : Number(m[1]), re: new RegExp(m[2]) };
    } else {
      const m = /^(\|+)\s*(.*)\s+:\s+(.*)$/.exec(line);
      if (!m) throw new Error(`Bad proof line in "${b.title}": ${line}`);
      b.lines.push({ depth: m[1].length - 1, formula: m[2], rule: m[3] });
    }
  }
  return blocks;
}

const ruleOf = (l: ProofLineInput) => normalizeRuleName(l.rule.trim().split(/\s/)[0]);

/** For each line, the indices of the premises and open assumptions it may rely on. */
function context(lines: readonly ProofLineInput[]): number[][] {
  const stack: number[] = [];
  const premises: number[] = [];
  return lines.map((l, idx) => {
    const rule = ruleOf(l);
    if (rule === 'AS') {
      stack.length = Math.max(0, l.depth - 1);
      stack.push(idx);
    } else stack.length = Math.min(stack.length, l.depth);
    const out = [...premises, ...stack];
    if (rule === 'PR') premises.push(idx);
    return out;
  });
}

const entailCache = new Map<string, boolean>();
/** False only when a countermodel shows the conclusion doesn't follow. */
function follows(premises: Formula[], conclusion: Formula): boolean {
  const key = `${premises.map((f) => print(f)).join(' ; ')} ⊢ ${print(conclusion)}`;
  let v = entailCache.get(key);
  if (v === undefined) {
    v = [...premises, conclusion].every(isTFL) ? entailsTFL(premises, conclusion).valid : findCounterModel(premises, conclusion, 3, 50_000) === null;
    entailCache.set(key, v);
  }
  return v;
}

/** Every line before the first rejected one must follow from its premises and open assumptions. */
function unsoundLines(lines: readonly ProofLineInput[], allowed: readonly string[] = ALL_RULES): string[] {
  const res = checkProof(lines, undefined, allowed);
  const ctx = context(lines);
  const bad: string[] = [];
  for (let i = 0; i < lines.length && res.lines[i].ok; i++) {
    const rule = ruleOf(lines[i]);
    if (rule === 'PR' || rule === 'AS') continue;
    const prem = ctx[i].map((j) => parse(lines[j].formula));
    if (!follows(prem, parse(lines[i].formula))) bad.push(`line ${i + 1}: ${lines[i].formula} : ${lines[i].rule}`);
  }
  return bad;
}

const good = readBlocks('good.txt');
const bad = readBlocks('bad.txt');

describe('known-good proofs', () => {
  it('has a real suite', () => {
    expect(good.length).toBeGreaterThanOrEqual(20);
  });
  for (const b of good) {
    it(b.title, () => {
      const premises = b.lines.filter((l) => ruleOf(l) === 'PR').map((l) => parse(l.formula));
      const conclusion = parse(b.lines[b.lines.length - 1].formula);
      const res = checkProof(b.lines, { premises, conclusion }, b.basicOnly ? TFL_BASIC : ALL_RULES);
      const problems = res.lines.flatMap((r, i) => r.messages.map((m) => `line ${i + 1}: ${m}`));
      expect(problems).toEqual([]);
      expect(res.status).toBe('');
      expect(res.complete).toBe(true);
      expect(unsoundLines(b.lines)).toEqual([]);
    });
  }
});

describe('known-bad proofs', () => {
  for (const b of bad) {
    it(b.title, () => {
      const res = checkProof(b.lines, undefined, b.basicOnly ? TFL_BASIC : ALL_RULES);
      expect(res.complete).toBe(false);
      const e = b.expect!;
      if (e.line === 'incomplete') {
        expect(res.status).toMatch(e.re);
      } else {
        const r = res.lines[e.line - 1];
        expect(r.ok, `line ${e.line} should be flagged`).toBe(false);
        expect(r.messages.join(' | ')).toMatch(e.re);
      }
      // A rejected proof may still be sound up to the mistake.
      expect(unsoundLines(b.lines)).toEqual([]);
    });
  }
});

describe('soundness under mutation', () => {
  // Change one thing in a correct proof. Whatever the checker still accepts must still follow.
  function* mutations(lines: readonly ProofLineInput[]): Generator<ProofLineInput[]> {
    const others = good.flatMap((b) => b.lines.map((l) => l.formula));
    for (let i = 0; i < lines.length; i++) {
      const at = (patch: Partial<ProofLineInput>) => lines.map((l, j) => (j === i ? { ...l, ...patch } : l));
      for (let j = 0; j < lines.length; j++) if (j !== i) yield at({ formula: lines[j].formula });
      yield at({ formula: `¬(${lines[i].formula})` });
      for (let k = i * 7; k < i * 7 + 12; k++) yield at({ formula: others[k % others.length] });
      const shifted = lines[i].rule.replace(/\d+/g, (d) => String(Number(d) - 1));
      if (shifted !== lines[i].rule) yield at({ rule: shifted });
      const rest = lines[i].rule.trim().split(/\s+/).slice(1).join(' ');
      for (const r of ALL_RULES) if (r !== ruleOf(lines[i])) yield at({ rule: `${r} ${rest}` });
      if (lines[i].depth > 0) yield at({ depth: lines[i].depth - 1 });
      yield at({ depth: lines[i].depth + 1 });
    }
  }

  it('never accepts a step that does not follow', () => {
    let tried = 0;
    const failures: string[] = [];
    for (const b of good) {
      for (const m of mutations(b.lines)) {
        tried++;
        for (const u of unsoundLines(m)) failures.push(`${b.title}: ${u}`);
      }
    }
    expect(tried).toBeGreaterThan(2000);
    expect([...new Set(failures)].slice(0, 10)).toEqual([]);
  }, 120_000);
});
