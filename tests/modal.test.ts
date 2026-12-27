import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseBarLine } from '../src/logic/barproof';
import { parse, tryParse } from '../src/logic/parse';
import { print } from '../src/logic/print';
import { ALL_RULES, checkProof, MODAL_RULES, normalizeRuleName, type ProofLineInput } from '../src/logic/proof';
import type { Formula } from '../src/logic/syntax';
import { grow, readOff, TREE_SYSTEMS, type TreeSystem } from '../src/modal/tree';
import { counterRow, LOGICS, rowsOf, valueOf, type Values } from '../src/modal/values';
import { breaks, close, counterWorld, LAWS_OF, readArrows, tellApart, trueAt, type System, type WorldsDef } from '../src/modal/worlds';

const m = (s: string) => parse(s, 'modal');

describe('the language', () => {
  it('reads and writes □, ◇ and the arrows of “if it were so”', () => {
    for (const s of ['□A → A', '□(A → B) → (□A → □B)', '¬◇¬A', '□◇□A', '∀x□F(x) → □∀x F(x)', '∃x□F(x)', 'A □→ B', '(A ∧ B) □→ ¬C', '¬(A ◇→ B)', '□(A □→ B)']) expect(print(m(s))).toBe(s);
    expect(print(m('[]'.replace('[]', '□') + '(A -> <>B)'.replace('<>', '◇')))).toBe('□(A → ◇B)');
    expect(tryParse('□A')).toMatchObject({ ok: false });
    expect(tryParse('A □→ B ∧ C', 'modal')).toMatchObject({ ok: false, error: expect.stringContaining('Add brackets') });
    expect(tryParse('A ∧ B □→ C', 'modal')).toMatchObject({ ok: false, error: expect.stringContaining('Add brackets') });
  });
  it('reads tenses and runs', () => {
    for (const s of ['F B → ¬G ¬B', 'P H B', 'B U C', 'AG(B → AF C)', 'E(B U C)', '¬EF(C ∧ D)', 'X B', 'AX ¬B', '(B S C) ∨ D', 'F A', 'AG A', '¬(A U B)', 'A(A U E)', 'G(A → E)']) expect(print(parse(s, 'time')).replace(/ /g, '')).toBe(s.replace(/ /g, ''));
    for (const s of ['A B', 'U B', 'B U', 'A(B ∧ C)']) expect(tryParse(s, 'time').ok).toBe(false);
  });
  it('reads who knows what', () => {
    for (const s of ['Ka A', 'Ka Kb A', '¬Ka ¬A', 'C(A → D)', 'E A', '[A]Kb A', '[¬Ka A]Kb A', 'Ba A ∧ ¬Ka A']) expect(print(parse(s, 'agents')).replace(/ /g, '')).toBe(s.replace(/ /g, ''));
    expect(tryParse('K A', 'agents')).toMatchObject({ ok: false, error: expect.stringContaining('who knows') });
  });
});

describe('worlds', () => {
  const at = (s: string, def: WorldsDef, tongue: 'modal' | 'time' | 'agents' = 'modal') => trueAt(parse(s, tongue), def).join(' ');
  const three: WorldsDef = { worlds: { 1: 'A', 2: 'A B', 3: '' }, arrows: '1>2 1>3 2>2' };
  it('gives sentences their truth at each world', () => {
    expect(at('□A', three)).toBe('2 3');
    expect(at('◇A', three)).toBe('1 2');
    expect(at('□◇A', three)).toBe('2 3');
    expect(at('◇¬A', three)).toBe('1');
    expect(at('□⊥', three)).toBe('3');
    expect(at('□A', { ...three, closed: 'T' })).toBe('2');
  });
  it('tells the time', () => {
    const line: WorldsDef = { worlds: { 1: 'B', 2: 'B', 3: 'C', 4: '' }, arrows: '1>2 2>3 3>4' };
    expect(at('F C', line, 'time')).toBe('1 2');
    expect(at('P B', line, 'time')).toBe('2 3 4');
    expect(at('G ¬B', line, 'time')).toBe('2 3 4');
    expect(at('H B', line, 'time')).toBe('1 2 3');
    expect(at('B U C', line, 'time')).toBe('1 2');
    expect(at('¬B S B', line, 'time')).toBe('2 3 4');
    expect(at('X C', line, 'time')).toBe('2 4');
  });
  it('follows the runs of a machine', () => {
    const light: WorldsDef = { worlds: { r: 'R', g: 'V', b: '' }, arrows: 'r>g g>r g>b b>b' };
    expect(at('EF V', light, 'time')).toBe('r g');
    expect(at('AF V', light, 'time')).toBe('r g');
    expect(at('AG EF R', light, 'time')).toBe('');
    expect(at('EG ¬B', light, 'time')).toBe('r g b');
    expect(at('EG(R ∨ V)', light, 'time')).toBe('r g');
    expect(at('AF ¬(R ∨ V)', light, 'time')).toBe('b');
    expect(at('A(R U V)', light, 'time')).toBe('r g');
    expect(at('AX R', light, 'time')).toBe('');
  });
  it('knows who knows what, and what an announcement does', () => {
    // Three children: 100 means that only the first is muddy. Each sees the others.
    const names = ['000', '001', '010', '011', '100', '101', '110', '111'];
    const arrows = Object.fromEntries(['a', 'b', 'c'].map((p, i) => [p, names.flatMap((w) => (w[i] === '0' ? [`${w}-${w.slice(0, i)}1${w.slice(i + 1)}`] : [])).join(' ')]));
    const mud: WorldsDef = { worlds: Object.fromEntries(names.map((w) => [`w${w}`, [...w].flatMap((c, i) => (c === '1' ? ['LMN'[i]!] : [])).join(' ')])), arrows: Object.fromEntries(Object.entries(arrows).map(([k, s]) => [k, s.replace(/(\d+)-(\d+)/g, 'w$1-w$2')])), closed: 'S5' };
    const some = '(L ∨ M ∨ N)';
    const none = '(¬Ka L ∧ ¬Ka ¬L ∧ ¬Kb M ∧ ¬Kb ¬M ∧ ¬Kc N ∧ ¬Kc ¬N)';
    expect(at(`[${some}]Ka L`, mud, 'agents').split(' ')).toContain('w100');
    expect(at(`[${some}]Ka L`, mud, 'agents').split(' ')).not.toContain('w110');
    expect(at(`[${some}][${none}](Ka L ∧ Kb M)`, mud, 'agents').split(' ')).toContain('w110');
    expect(at(`[${some}][${none}](Ka L ∨ Kb M ∨ Kc N)`, mud, 'agents').split(' ')).not.toContain('w111');
    expect(at(`[${some}][${none}][${none}](Ka L ∧ Kb M ∧ Kc N)`, mud, 'agents').split(' ')).toContain('w111');
    expect(at(some, mud, 'agents').split(' ')).toHaveLength(7);
    expect(at(`E ${some}`, mud, 'agents').split(' ')).toContain('w110');
    expect(at(`C ${some}`, mud, 'agents')).toBe('');
  });
  it('looks at the nearest worlds', () => {
    const near: WorldsDef = { worlds: { 1: '', 2: 'A B', 3: 'A C' }, near: { 1: ['2', '3'], 2: ['1', '3'], 3: ['1', '2'] } };
    expect(at('A □→ B', near)).toBe('1 2');
    expect(at('C □→ ¬B', near)).toBe('1 2 3');
    expect(at('A ◇→ B', near)).toBe('1 2');
  });
  it('lets what is known grow', () => {
    const grow2: WorldsDef = { worlds: { 1: '', 2: 'A' }, arrows: '1>2', grows: true };
    expect(at('A ∨ ¬A', grow2)).toBe('2');
    expect(at('¬¬A', grow2)).toBe('1 2');
    expect(at('¬¬A → A', grow2)).toBe('2');
    expect(at('¬¬(A ∨ ¬A)', grow2)).toBe('1 2');
  });
  it('has things at worlds', () => {
    const def: WorldsDef = { worlds: { 1: 'F(Ann)', 2: 'F(Bo)' }, arrows: '1>2 1>1', things: { 1: 'Ann', 2: 'Ann Bo' }, names: { a: 'Ann', b: { 1: 'Ann', 2: 'Bo' } } };
    expect(at('□∃xF(x)', def)).toBe('1 2');
    expect(at('∃x□F(x)', def)).toBe('2');
    expect(at('□F(b)', def)).toBe('1 2');
    expect(at('□F(a)', def)).toBe('2');
    expect(at('a = b', def)).toBe('1');
  });
  it('adds the arrows that a system asks for, and says which are missing', () => {
    const r = readArrows('1>2 2>3', ['1', '2', '3']);
    for (const s of Object.keys(LAWS_OF) as System[]) for (const law of LAWS_OF[s]) expect(breaks(close(r, s), law, ['1', '2', '3'])).toBeNull();
    expect(breaks(r, 'transitive', ['1', '2', '3'])).toMatch(/1 sees 2 and 2 sees 3/);
    expect(breaks(r, 'serial', ['1', '2', '3'])).toMatch(/3 sees no world/);
  });
});

// ---------- proofs ----------

interface Block { title: string; lines: ProofLineInput[]; system: string; expect?: { line: number; re: RegExp } }
function read(file: string): Block[] {
  const out: Block[] = [];
  for (const raw of readFileSync(new URL(`./proofs/${file}`, import.meta.url), 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || /^#(?!#)/.test(line)) continue;
    const b = out[out.length - 1]!;
    if (line.startsWith('## ')) out.push({ title: line.slice(3), lines: [], system: 'K' });
    else if (line.startsWith('system:')) b.system = line.slice(7).trim();
    else if (line.startsWith('expect:')) { const x = /^expect:\s*(\d+)\s*\/(.*)\/$/.exec(line)!; b.expect = { line: Number(x[1]), re: new RegExp(x[2]!) }; }
    else b.lines.push(parseBarLine(line)!);
  }
  return out;
}
const RULES: Record<string, readonly string[]> = {};
for (const [s, n] of [['K', 4], ['T', 5], ['S4', 6], ['S5', 7]] as const) RULES[s] = [...ALL_RULES, ...MODAL_RULES.slice(0, n)];
const word = (l: ProofLineInput) => normalizeRuleName(l.rule.trim().split(/\s/)[0]!);

/** What a line of a proof claims, as one sentence that has to be true at every world of every model. */
function claims(lines: readonly ProofLineInput[]): Formula[] {
  const stack: (Formula | '□')[] = [];
  const premises: Formula[] = [];
  return lines.map((l) => {
    const isBox = l.formula.trim() === '□';
    const f: Formula = isBox ? { k: 'not', a: { k: 'bot' } } : m(l.formula);
    if (word(l) === 'PR') premises.push(f);
    if (word(l) === 'AS') { stack.length = l.depth - 1; stack.push(isBox ? '□' : f); } else stack.length = Math.min(stack.length, l.depth);
    let g = f;
    for (const s of [...stack].reverse()) g = s === '□' ? { k: 'mod', op: '□', a: g } : { k: 'imp', a: s, b: g };
    for (const p of premises) g = { k: 'imp', a: p, b: g };
    return g;
  });
}
const seen = new Map<string, boolean>();
const holds = (f: Formula, system: System) => { const k = `${system} ${print(f)}`; if (!seen.has(k)) seen.set(k, !counterWorld([], f, { system })); return seen.get(k)!; };
function unsound(lines: readonly ProofLineInput[], system: string): string[] {
  const res = checkProof(lines, undefined, RULES[system], 'modal');
  const to = res.lines.findIndex((r) => !r.ok);
  const good = to < 0 ? lines : lines.slice(0, to);
  return claims(good).flatMap((f, i) => (holds(f, system as System) ? [] : [`line ${i + 1}: ${lines[i]!.formula} : ${lines[i]!.rule}`]));
}

const good = read('modal-good.txt');
describe('proofs with boxes', () => {
  for (const b of good) it(b.title, () => {
    const premises = b.lines.filter((l) => word(l) === 'PR').map((l) => m(l.formula));
    const res = checkProof(b.lines, { premises, conclusion: m(b.lines[b.lines.length - 1]!.formula) }, RULES[b.system], 'modal');
    expect(res.lines.flatMap((r, i) => r.messages.map((x) => `line ${i + 1}: ${x}`))).toEqual([]);
    expect(res.complete, res.status).toBe(true);
    expect(unsound(b.lines, b.system)).toEqual([]);
  });
  for (const b of read('modal-bad.txt')) it(`refuses: ${b.title}`, () => {
    const r = checkProof(b.lines, undefined, RULES[b.system], 'modal').lines[b.expect!.line - 1]!;
    expect(r.messages.join(' | ')).toMatch(b.expect!.re);
    expect(unsound(b.lines, b.system)).toEqual([]);
  });
  it('never accepts a step that doesn’t follow', () => {
    const others = good.filter((b) => !b.lines.some((l) => /[a-z∀∃]/.test(l.formula))).flatMap((b) => b.lines.map((l) => l.formula));
    const failures = new Set<string>();
    let tried = 0;
    for (const b of good) for (let i = 0; i < b.lines.length; i++) {
      const at = (patch: Partial<ProofLineInput>) => b.lines.map((l, j) => (j === i ? { ...l, ...patch } : l));
      const rest = b.lines[i]!.rule.trim().split(/\s+/).slice(1).join(' ');
      const all = [
        ...b.lines.map((l) => at({ formula: l.formula })),
        at({ formula: b.lines[i]!.formula === '□' ? 'A' : `¬(${b.lines[i]!.formula})` }), at({ formula: '□' }), at({ formula: `□(${b.lines[i]!.formula})` }),
        ...Array.from({ length: 8 }, (_, k) => at({ formula: others[(i * 7 + k) % others.length]! })),
        at({ rule: b.lines[i]!.rule.replace(/\d+/g, (d) => String(Number(d) - 1)) }),
        ...[...ALL_RULES, ...MODAL_RULES].map((r) => at({ rule: `${r} ${rest}` })),
        at({ depth: Math.max(0, b.lines[i]!.depth - 1) }), at({ depth: b.lines[i]!.depth + 1 }),
      ].filter((x) => !(x[i]!.formula === '□(□)' || x[i]!.formula === ''));
      for (const x of all) { tried++; for (const u of unsound(x, b.system)) failures.add(`${b.title}: ${u}`); }
    }
    expect(tried).toBeGreaterThan(5000);
    expect([...failures].slice(0, 10)).toEqual([]);
  }, 120_000);
});

// ---------- trees ----------

/** Random sentences, the same ones every time. */
function sentences(count: number, seed: number, ops: readonly string[]): Formula[] {
  let s = seed;
  const roll = (n: number) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return Math.floor((s / 2 ** 32) * n); };
  const make = (d: number): Formula => {
    const p: Formula = { k: 'pred', p: 'AB'[roll(2)]!, args: [] };
    if (!d || !roll(6)) return p;
    const k = ops[roll(ops.length)]!;
    if (k === '□' || k === '◇') return { k: 'mod', op: k, a: make(d - 1) };
    if (k === 'not') return { k, a: make(d - 1) };
    return { k: k as 'and', a: make(d - 1), b: make(d - 1) };
  };
  return Array.from({ length: count }, () => make(3));
}

describe('trees', () => {
  for (const system of TREE_SYSTEMS) it(`agree with the models of ${system}`, () => {
    let closed = 0;
    for (const f of sentences(260, 11, ['□', '◇', 'not', 'and', 'or', 'imp', '□', '◇', 'iff'])) {
      const g = grow([], f, system as TreeSystem);
      const found = counterWorld([], f, { system });
      if (g.closed) { closed++; expect(found, `${system}: ${print(f)} is proved by a tree but fails in ${JSON.stringify(found)}`).toBeNull(); } else {
        const def = readOff(g.open!, system as TreeSystem);
        expect(trueAt(f, def), `${system}: the model read off for ${print(f)} is ${JSON.stringify(def)}`).not.toContain('1');
      }
    }
    expect(closed).toBeGreaterThan(5);
  }, 60_000);
  it('know the laws of each system', () => {
    const laws: [string, readonly TreeSystem[]][] = [
      ['□(A → B) → (□A → □B)', TREE_SYSTEMS], ['□A → A', ['T', 'B', 'S4', 'S5']], ['□A → ◇A', ['D', 'T', 'B', 'S4', 'S5']],
      ['□A → □□A', ['K4', 'S4', 'S5']], ['A → □◇A', ['B', 'S5']], ['◇A → □◇A', ['S5']], ['◇□A → □A', ['S5']], ['□◇A → ◇□A', []],
    ];
    for (const [s, yes] of laws) for (const system of TREE_SYSTEMS) expect(grow([], m(s), system).closed, `${s} in ${system}`).toBe(yes.includes(system));
  });
});

describe('more than two values', () => {
  const v = (s: string) => parse(s);
  it('keeps the old tables where the values are 0 and 1', () => {
    for (const l of ['K3', 'L3', 'LP', 'G3'] as Values[]) for (const f of sentences(80, 5, ['not', 'and', 'or', 'imp', 'iff'])) for (const r of rowsOf(['A', 'B'], 'two')) expect(valueOf(f, r, l), `${l} ${print(f)}`).toBe(valueOf(f, r, 'two'));
    const four = { 0: 'F', 1: 'T' } as Record<string, string>;
    for (const f of sentences(80, 5, ['not', 'and', 'or', 'imp', 'iff'])) for (const r of rowsOf(['A', 'B'], 'two')) expect(valueOf(f, { A: four[r.A!]!, B: four[r.B!]! }, 'FDE')).toBe(four[valueOf(f, r, 'two')]);
  });
  it('knows what each logic gives up', () => {
    const ok = (l: Values, premises: string[], c: string) => !counterRow(premises.map(v), v(c), l);
    const table: [string[], string, Partial<Record<Values, boolean>>][] = [
      [[], 'A ∨ ¬A', { K3: false, L3: false, LP: true, G3: false, FDE: false }],
      [['A', '¬A'], 'B', { K3: true, L3: true, LP: false, G3: true, FDE: false }],
      [['A', 'A → B'], 'B', { K3: true, L3: true, LP: false, G3: true, FDE: false }],
      [[], 'A → A', { K3: false, L3: true, LP: true, G3: true, FDE: false }],
      [['¬¬A'], 'A', { K3: true, L3: true, LP: true, G3: false, FDE: true }],
      [['A', 'B'], 'A ∧ B', { K3: true, L3: true, LP: true, G3: true, FDE: true }],
      [['¬(A ∧ B)'], '¬A ∨ ¬B', { K3: true, L3: true, LP: true, G3: true, FDE: true }],
    ];
    for (const [p, c, want] of table) for (const [l, w] of Object.entries(want)) expect(ok(l as Values, p, c), `${p.join(', ')} ⊨ ${c} in ${l}`).toBe(w);
    expect(Object.keys(LOGICS)).toHaveLength(6);
  });
});

describe('comparing two sentences', () => {
  it('tells apart what differs, and only that', () => {
    expect(tellApart(m('¬□A'), m('◇¬A'))).toBeNull();
    expect(tellApart(m('□(A → B)'), m('A → □B'))).not.toBeNull();
    expect(tellApart(m('A □→ B'), m('□(A → B)'))).not.toBeNull();
    expect(tellApart(m('A ◇→ B'), m('¬(A □→ ¬B)'))).toBeNull();
    expect(tellApart(m('∃x□F(x)'), m('□∃xF(x)'))).not.toBeNull();
    expect(tellApart(m('∀x□F(x)'), m('□∀xF(x)'))).toBeNull();
    const t = (s: string) => parse(s, 'time');
    expect(tellApart(t('¬F B'), t('G ¬B'))).toBeNull();
    expect(tellApart(t('F P B'), t('P F B'))).not.toBeNull();
    expect(tellApart(t('¬EF B'), t('AG ¬B'))).toBeNull();
    expect(tellApart(t('AF AG B'), t('AG AF B'))).not.toBeNull();
    const k = (s: string) => parse(s, 'agents');
    expect(tellApart(k('Ka Kb A'), k('Kb Ka A'))).not.toBeNull();
    expect(tellApart(k('Ka(A ∧ B)'), k('Ka A ∧ Ka B'))).toBeNull();
    expect(tellApart(k('E A'), k('C A'))).not.toBeNull();
  });
  it('tries growing models for intuitionistic logic', () => {
    const bad = (p: string[], c: string) => counterWorld(p.map((s) => parse(s)), parse(c), { grows: true });
    for (const [p, c] of [[[], 'A ∨ ¬A'], [['¬¬A'], 'A'], [['¬(A ∧ B)'], '¬A ∨ ¬B'], [['A → B'], '¬A ∨ B'], [[], '((A → B) → A) → A']] as [string[], string][]) expect(bad(p, c), c).not.toBeNull();
    for (const [p, c] of [[['A'], '¬¬A'], [['¬¬¬A'], '¬A'], [['¬(A ∨ B)'], '¬A ∧ ¬B'], [['A → B'], '¬B → ¬A'], [[], '¬¬(A ∨ ¬A)']] as [string[], string][]) expect(bad(p, c), c).toBeNull();
  });
});
