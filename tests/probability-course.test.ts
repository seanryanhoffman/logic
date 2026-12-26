import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CourseDef, ModelCard } from '../src/engine/types';
import { chancesProblem, gradeNumber, modelProgram, networkProblem, numberAnswer, readProblog, readWebppl, runTests } from '../src/prob/cards';
import { ask, networkProblems, readEvidence, toProblog, toWebppl, type Network } from '../src/prob/network';
import { evaluate, show, type Num } from '../src/prob/num';
import { createWebppl, WEBPPL_FILE } from '../src/prob/webppl';
import { problog } from './pyodide';
import { cardHolds, lessonHolds } from './pythonCourse';

// Everything the probability course claims is worked out again here: sums, networks (three ways),
// and every program in ProbLog, WebPPL and Python.

const course = JSON.parse(readFileSync('content/probability/course.json', 'utf8')) as CourseDef;
const py = await problog();
const webppl = createWebppl(readFileSync(`public/webppl/${WEBPPL_FILE}`, 'utf8'));
const run = (lang: ModelCard['lang']) => async (p: string) => (lang === 'problog' ? readProblog(py.problog(p)) : readWebppl(webppl(p)));
const cards = course.decks.flatMap((d) => d.cards);

async function gives(where: string, lang: ModelCard['lang'], program: string, said: Record<string, string>): Promise<void> {
  const { gave } = await run(lang)(program);
  expect(gave, `${where}: it runs`).toBeTruthy();
  expect(Object.keys(gave!).sort(), where).toEqual(Object.keys(said).sort());
  for (const [k, v] of Object.entries(said)) expect(evaluate(v).x, `${where}: ${k}`).toBeCloseTo(gave![k]!.x, 9);
}

describe('Probability course: number cards', () => {
  it('counts to the same answer wherever there is a program for it', () => {
    let counted = 0;
    for (const c of cards) {
      if (c.kind !== 'number') continue;
      const answer = numberAnswer(c);
      if (c.check) {
        const r = py.run({ program: c.check.slice(0, -1).join('\n'), asks: [{ ask: `float(${c.check.at(-1)})` }] });
        expect(r.error, c.id).toBeFalsy();
        expect(Number(r.asks[0]!.value), c.id).toBeCloseTo(answer.x, 9);
        counted++;
      }
    }
    expect(counted).toBeGreaterThan(40);
  });
  it('takes the answer as it is shown, rounded or exact, and no other', () => {
    for (const c of cards) {
      if (c.kind !== 'number') continue;
      const answer = numberAnswer(c);
      const right = (t: string) => { const g = gradeNumber(c, t); return g.ok && g.right; };
      for (const part of show(answer, c.as).replace(/about /g, '').split(/ = |, or |, /)) expect(right(part), `${c.id}: ${part}`).toBe(true);
      const other = answer.x === 0 ? '0.2' : String(answer.x * 1.2);
      expect(right(other), `${c.id}: ${other}`).toBe(false);
    }
  });
});

describe('Probability course: networks', () => {
  const nets: { where: string; net: Network; asks: string[] }[] = [
    ...course.decks.flatMap((d) => (d.lesson ?? []).flatMap((b) => (typeof b !== 'string' && 'net' in b ? [{ where: `${d.id} lesson`, net: b.net, asks: b.asks ?? [] }] : []))),
    ...cards.flatMap((c) => (c.kind === 'number' && c.net ? [{ where: c.id, net: c.net, asks: [c.answer] }] : [])),
    ...cards.flatMap((c) => (c.kind === 'network' ? [{ where: c.id, net: c.answer, asks: [] }] : c.kind === 'independent' ? [{ where: c.id, net: c.net, asks: [`${c.about[1]} | ${[...(c.given ?? []), c.about[0]].join(', ')}`] }] : [])),
  ];
  it('come out the same in the app, in ProbLog and in WebPPL', async () => {
    expect(nets.length).toBeGreaterThan(25);
    for (const { where, net, asks } of nets) {
      expect(networkProblems(net), where).toEqual([]);
      for (const q of asks.length ? asks : [net.vars.at(-1)!.id]) {
        const mine: Num | null = ask(net, q);
        const [about, given = ''] = q.split('|');
        const known = [...readEvidence(given, net)];
        const asked = [...readEvidence(about!, net)];
        const p = [toProblog(net), ...known.map(([k, v]) => `evidence(${v ? '' : '\\+'}${k}).`), `asked :- ${asked.map(([k, v]) => `${v ? '' : '\\+'}${k}`).join(', ')}.`, 'query(asked).'].join('\n');
        const w = `Infer({method: "enumerate"}, function() {\n${toWebppl(net)}\n${known.map(([k, v]) => `condition(${v ? '' : '!'}${k});`).join('\n')}\nreturn ${asked.map(([k, v]) => `${v ? '' : '!'}${k}`).join(' && ')};\n})`;
        expect((await run('problog')(p)).gave!.asked!.x, `${where}: ${q} in ProbLog`).toBeCloseTo(mine!.x, 9);
        expect((await run('webppl')(w)).gave!.true!.x, `${where}: ${q} in WebPPL`).toBeCloseTo(mine!.x, 9);
      }
    }
  }, 60_000);
  it('are right as answers to their own cards', () => {
    for (const c of cards) {
      if (c.kind === 'network') expect(networkProblem(c, c.answer), c.id).toBeNull();
      if (c.kind === 'chances') expect(chancesProblem(c, c.solution), c.id).toBeNull();
    }
  });
});

describe('Probability course: programs', () => {
  for (const d of course.decks) {
    it(`${d.id}: lesson and cards`, async () => {
      await lessonHolds(d);
      for (const b of d.lesson ?? []) {
        if (typeof b === 'string') continue;
        if ('problog' in b) await gives(`${d.id} lesson`, 'problog', b.problog.join('\n'), b.gives);
        if ('webppl' in b) await gives(`${d.id} lesson`, 'webppl', b.webppl.join('\n'), b.gives);
      }
      for (const c of d.cards) {
        await cardHolds(c);
        if (c.kind !== 'model') continue;
        for (const t of c.tests) await gives(c.id, c.lang, modelProgram(t, c.given, c.solution.join('\n')), t.gives);
        expect((await runTests(c, (c.starter ?? []).join('\n'), run(c.lang))).problem, `${c.id}: it isn't done before it's begun`).not.toBeNull();
      }
    }, 60_000);
  }
});
