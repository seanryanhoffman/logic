import { describe, expect, it } from 'vitest';
import { javascript } from './quickjs';
import { asMain, guarded, uses } from '../src/js/source';
import { explain } from '../src/js/explain';

const run = async (program: string, more = {}) => (await javascript()).run({ program, ...more });
const said = async (program: string, more = {}) => { const r = await run(program, more); expect(r.error).toBeNull(); expect(r.stopped).toBe(false); return r.said; };

describe('running JavaScript', () => {
  it('shows values the way a program writes them', async () => {
    expect(await said('console.log("coi", 1, [1, "a", null], {a: 1, "b c": [undefined]})')).toBe('coi 1 [1, "a", null] {a: 1, "b c": [undefined]}\n');
    expect(await said('class Card { constructor() { this.n = 1; } }\nconsole.log(new Card(), Card, (x) => x, new Map([["a", 1]]), new Set([1, 2]), [1, , 3], -0, new TypeError("no"), /a+/g)'))
      .toBe('Card {n: 1} class Card function Map {"a" => 1} Set {1, 2} [1, <1 empty>, 3] -0 TypeError: no /a+/g\n');
    expect(await said('const a = []; a.push(a); console.log(a)')).toBe('[[circular]]\n');
  });
  it('looks at values afterwards, and compares them', async () => {
    const r = await run('let a = 2;\nconst f = async (x) => x + a;\nfunction g() { console.log("hi"); }', { asks: [{ ask: 'f(1)', gives: 'Promise {}' }, { ask: 'await f(1)', gives: '3' }, { ask: 'g()' }, { ask: '{b: 1, a: [2]}', gives: '{a: [2], b: 1}' }, { ask: '"2"', gives: '2' }, { ask: 'let q = 5; q', gives: '5' }, { ask: 'q' }] });
    expect(r.asks.map((a) => [a.value, a.said, a.same])).toEqual([['Promise {}', '', true], ['3', '', true], [null, 'hi\n', null], ['{b: 1, a: [2]}', '', true], ['"2"', '', false], ['5', '', true], ['5', '', null]]);
  });
  it('says where an error is', async () => {
    expect((await run('let x = 1;\n\nx.y.z;')).error).toMatchObject({ type: 'TypeError', line: 3 });
    expect((await run('let x = 1;\nlet y = [1, 2;')).error).toMatchObject({ type: 'SyntaxError', line: 2 });
    expect((await run('throw "no"')).error).toMatchObject({ type: 'thrown', text: '"no"' });
    expect((await run('f(1);', { given: 'function f(n) {\n  return n.a.b;\n}' })).error).toMatchObject({ type: 'TypeError', line: 1 });
    expect((await run('setTimeout(() => {\n  nope;\n}, 5);')).error).toMatchObject({ type: 'ReferenceError', line: 2 });
  });
  it('stops what never ends', async () => {
    for (const p of ['while (true) {}', 'for (;;) console.log(1);', 'setInterval(() => {}, 10);', 'const f = () => Promise.resolve().then(f); f();', 'try { for (;;) {} } catch {}', 'let s = []; for (;;) s.push([1, 2, 3]);']) {
      const r = await run(p);
      expect(r.stopped || r.error?.type === 'InternalError', p).toBe(true);
    }
    expect((await run('function f(n) { return f(n + 1); }\nf(1)')).error).toMatchObject({ type: 'RangeError', line: 1 });
    expect(await said('function sum(n) { return n === 0 ? 0 : n + sum(n - 1); }\nconsole.log(sum(1000))')).toBe('500500\n');
    expect((await run('await new Promise(() => {});')).error).toMatchObject({ type: 'waiting' });
  });
  it('plays waiting and fetching, in the browser’s order', async () => {
    expect(await said('setTimeout(() => console.log("c"), 10); setTimeout(() => console.log("b"), 0); Promise.resolve().then(() => console.log("a")); console.log("now")')).toBe('now\na\nb\nc\n');
    expect(await said('const t = Date.now(); await new Promise((ok) => setTimeout(ok, 60000)); console.log(Date.now() - t)')).toBe('60000\n');
    expect(await said('let n = 0; const id = setInterval(() => { console.log(++n); if (n === 3) clearInterval(id); }, 5);')).toBe('1\n2\n3\n');
    expect(await said('const r = await fetch("a.json"); console.log(r.ok, await r.json()); console.log((await fetch("b.json")).status); try { await fetch("https://example.com"); } catch (e) { console.log(e.name); }', { files: { 'a.json': '[1]' } })).toBe('true [1]\n404\nTypeError\n');
  });
  it('imports files, and can be one', async () => {
    const files = { 'words.js': 'export const w = "gerku";\nexport default function f() { return 1; }' };
    expect(await said('import f, { w as word } from "./words.js";\nimport * as all from "./words.js";\nconsole.log(f(), word, all.w)', { files })).toBe('1 gerku gerku\n');
    expect((await run('import { q } from "./no.js";')).error?.text).toMatch(/there is no file no\.js/);
    const r = await run('export const two = 2;', { file: 'two.js', given: 'import { two } from "./two.js";\nconsole.log(two);' });
    expect(r.said).toBe('2\n');
    expect((await run('export const a = 1;\nexport function b() { return a; }', { asks: [{ ask: 'b()', gives: '1' }] })).asks[0]!.same).toBe(true);
    expect((await run('export const a = 1;\na.b.c;', { file: 'a.js', given: 'import "./a.js";' })).error).toMatchObject({ line: 2 });
  });
  it('starts afresh each time, away from everything', async () => {
    await run('globalThis.left = 1; Array.prototype.map = null;');
    expect(await said('console.log(typeof left, [1].map((x) => x), typeof window, typeof process, typeof document)')).toBe('undefined [1] undefined undefined undefined\n');
  });
});

describe('looking at a program', () => {
  it('finds what may not be used', () => {
    expect(uses('let a = 1;\nxs.sort();', ['sort'])).toEqual({ name: 'sort', line: 2 });
    expect(uses('for (const x of xs) f(x);', ['for'])).toEqual({ name: 'for', line: 1 });
    expect(uses('a == b', ['=='])).toEqual({ name: '==', line: 1 });
    expect(uses('// sort\n"sort"', ['sort'])).toBeNull();
  });
  it('keeps lines where they were', () => {
    expect(asMain('import {\n  a,\n  b,\n} from "./x.js";\nc')).toBe('const {a: a, b: b} = await import("./x.js");\n\n\n\nc');
    expect(asMain('export default 5;\nlet q;\nexport { q };')).toBe('void 5;\nlet q;\n;');
  });
  it('guards every loop', () => {
    expect(guarded('for (;;) while (a) b();\ndo { c(); } while (d)', 'g()')).toBe('for (;;) {g();while (a) {g();b();}}\ndo {g(); c(); } while (d)');
  });
  it('explains errors the way Chrome and Safari word them, too', () => {
    const say = (type: string, text: string) => explain({ type, text, line: 0, col: 0 });
    expect(say('TypeError', "Cannot set properties of null (setting 'textContent')")).toMatch(/querySelector/);
    expect(say('TypeError', "null is not an object (evaluating 'e.textContent')")).toMatch(/querySelector/);
    expect(say('TypeError', "Cannot read properties of undefined (reading 'name')")).toMatch(/`undefined` has no `name`/);
    expect(say('ReferenceError', "Can't find variable: cuont")).toMatch(/no `cuont` here/);
    expect(say('ReferenceError', "Cannot access 'n' before initialization")).toMatch(/`n` is used before/);
    expect(say('TypeError', 'Assignment to constant variable.')).toMatch(/`let`/);
  });
});
