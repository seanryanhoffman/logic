// Sprig programs for the tests: some written by hand, and as many as wanted made at random.

/** A program that means something and ends, made from a number. The same number always gives the same one. */
export function randomProgram(seed: number): string {
  let s = (seed * 2654435761 + 12345) >>> 0;
  const r = (n: number) => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return Math.floor((s / 2 ** 32) * n); };
  const pick = <T>(x: readonly T[]): T => x[r(x.length)]!;
  type T = 'int' | 'bool' | 'list';
  interface F { name: string; inputs: T[]; gives: T }
  const fns: F[] = [];
  let n = 0;
  const expr = (t: T, names: [string, T][], deep: number): string => {
    const known = names.filter((x) => x[1] === t).map((x) => x[0]);
    if (deep <= 0 || r(5) === 0) {
      if (known.length && r(4)) return pick(known);
      return t === 'int' ? String(pick([0, 1, 2, 3, 7, 10, 100, 255, 256, 1000, 32767, r(50)])) : t === 'bool' ? pick(['true', 'false']) : `[${Array.from({ length: 1 + r(4) }, () => String(r(20))).join(', ')}]`;
    }
    const e = (x: T) => expr(x, names, deep - 1);
    const call = fns.filter((f) => f.gives === t);
    if (call.length && r(5) === 0) { const f = pick(call); return `${f.name}(${f.inputs.map(e).join(', ')})`; }
    if (t === 'int') return pick([() => `(${e('int')} ${pick(['+', '-', '*'])} ${e('int')})`, () => `(${e('int')} ${pick(['+', '-', '*', '/', '%'])} ${pick(['1', '2', '3', '-7', '10', '-1', '-32767 - 1'].map((x) => (x.includes(' ') ? `(${x})` : x)))})`, () => `-${e('int')}`, () => `len(${e('list')})`, () => `leaf(${e('int')}, ${e('int')}, ${e('int')})`, () => { const l = e('list'); return `at(${l}, ${e('int')})`; }, () => `${e('int')} / (1 + sq(${e('int')}) % 50)`.replace(/^(.*)$/, '($1)')])();
    if (t === 'bool') return pick([() => `(${e('int')} ${pick(['==', '!=', '<', '<=', '>', '>='])} ${e('int')})`, () => `(${e('bool')} ${pick(['and', 'or', '==', '!='])} ${e('bool')})`, () => `(not ${e('bool')})`])();
    return pick([() => `[${Array.from({ length: 1 + r(4) }, () => e('int')).join(', ')}]`, () => `list(${1 + r(6)}, ${e('int')})`])();
  };
  const block = (names: [string, T][], deep: number, gives: T | null, pad: string): string[] => {
    const mine = [...names];
    const out: string[] = [];
    for (let k = 1 + r(4); k > 0; k--) {
      const settable = mine.filter((x) => !x[0].startsWith('i'));
      switch (r(deep > 0 ? 9 : 5)) {
        case 0: case 1: { const t = pick(['int', 'int', 'bool', 'list'] as const); const name = `v${n++}`; out.push(`${pad}let ${name} = ${expr(t, mine, 3)};`); mine.push([name, t]); break; }
        case 2: if (settable.length) { const [a, t] = pick(settable); out.push(`${pad}${a} = ${expr(t, mine, 3)};`); } break;
        case 3: { const t = pick(['int', 'bool'] as const); out.push(`${pad}print(${expr(t, mine, 3)});`); break; }
        case 4: { const l = mine.filter((x) => x[1] === 'list'); if (l.length) { const [a] = pick(l); out.push(`${pad}${a}[sq(${expr('int', mine, 2)}) % len(${a})] = ${expr('int', mine, 2)};`); } break; }
        case 5: case 6: out.push(`${pad}if ${expr('bool', mine, 3)} {`, ...block(mine, deep - 1, gives, `${pad}  `), `${pad}}${r(2) ? ' else {' : ''}`); if (out.at(-1)!.endsWith('else {')) out.push(...block(mine, deep - 1, gives, `${pad}  `), `${pad}}`); break;
        case 7: { const i = `i${n++}`; out.push(`${pad}for ${i} in ${r(3)}..${2 + r(5)} {`, ...block([...mine, [i, 'int']], deep - 1, gives, `${pad}  `), `${pad}}`); break; }
        default: if (gives && r(2)) out.push(`${pad}if ${expr('bool', mine, 2)} {`, `${pad}  return ${expr(gives, mine, 2)};`, `${pad}}`); else out.push(`${pad}print(${expr('int', mine, 2)});`);
      }
    }
    return out;
  };
  const text: string[] = ['fn sq(x) {', '  let y = x % 181;', '  return y * y;', '}', 'fn at(l, i) {', '  return l[sq(i) % len(l)];', '}', 'fn leaf(a, b, c) {', '  if 5 < a and a != b { return 40 - c; }', '  while c > 700 { c = c - 700; a = a + 1; }', '  return a - c;', '}'];
  for (let k = r(4); k > 0; k--) {
    const f: F = { name: `f${k}`, inputs: Array.from({ length: r(6) }, () => pick(['int', 'int', 'bool', 'list'] as const)), gives: pick(['int', 'int', 'bool', 'list'] as const) };
    const names = f.inputs.map((t, i): [string, T] => [`p${i}`, t]);
    const extra = f.inputs.map((t, i) => (t === 'int' ? `p${i} = p${i} + 0;` : t === 'bool' ? `p${i} = p${i} and true;` : `p${i} = p${i}; p${i}[0] = p${i}[0];`));
    text.push(`fn ${f.name}(${names.map((x) => x[0]).join(', ')}) {`, ...extra.map((x) => `  ${x}`), ...block(names, 2, f.gives, '  '), `  return ${expr(f.gives, names, 3)};`, '}');
    fns.push(f);
  }
  text.push(...block([], 3, null, ''), ...block([], 3, null, '').map((l) => l));
  text.push(`print(${expr('int', [], 3)});`);
  return text.join('\n');
}
