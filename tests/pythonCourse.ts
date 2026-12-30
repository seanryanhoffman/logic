import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import type { Board, BoardState } from '../src/algo/board';
import type { CardDef, CourseDef, DeckDef, PythonTest } from '../src/engine/types';
import { asked, jobFor, judge, outputJob, outputOf, screenOf } from '../src/python/explain';
import { numberAnswer } from '../src/prob/cards';
import { proving } from './proved';
import { python } from './pyodide';
import prelude from '../src/algo/prelude.py?raw';

export const courseOf = (id: string) => JSON.parse(readFileSync(`content/${id}/course.json`, 'utf8')) as CourseDef;
export const pythonCourse = courseOf('python');

/** Files as the app hands them over, with the shared ones filled in. */
const filled = (f?: Record<string, string>) =>
  f && Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.startsWith('@') ? readFileSync(`content/python/files/${v.slice(1)}`, 'utf8') : v]));

async function problem(c: Extract<CardDef, { kind: 'code' | 'arrange' }>, program: string): Promise<string | null> {
  const py = await python();
  for (const t of c.tests as PythonTest[]) {
    const job = jobFor(t, c.given, c.files, program);
    const p = judge(t, py.run({ ...job, files: filled(job.files), without: 'without' in c ? c.without : undefined }));
    if (p) return p;
  }
  return null;
}

/** What the program of a drawing makes. */
async function made(by: readonly string[]) {
  const r = (await python()).run({ given: prelude, program: `${by.join('\n')}\nmade()`, files: {} });
  if (r.error || r.stopped) throw new Error(`the drawing's program: ${r.error?.type ?? 'stopped'} ${r.error?.text ?? ''}`);
  return JSON.parse(r.files!['made.json']!) as { board: Board; state: BoardState; states: BoardState[]; answers: string[][] };
}

export async function cardHolds(c: CardDef): Promise<void> {
  if (c.kind === 'tap') {
    const m = await made(c.by);
    expect({ board: c.board, state: c.state ?? {}, answers: c.answers }, `${c.id}: what its program makes`).toEqual({ board: m.board, state: m.state, answers: m.answers });
  } else if (c.kind === 'growth') {
    const py = await python();
    const r = py.run({ program: c.program.join('\n'), asks: c.measured.map(([n]) => ({ ask: c.call.replace(/\bn\b/g, String(n)) })) });
    expect(c.measured, `${c.id}: the steps`).toEqual(r.asks.map((a, i) => [c.measured[i]![0], a.error || a.stopped ? null : a.steps]));
  }
  if (c.kind === 'number' && c.check) {
    const r = (await python()).run({ program: c.check.slice(0, -1).join('\n'), asks: [{ ask: `float(${c.check.at(-1)})` }] });
    expect(Number(r.asks[0]?.value), `${c.id}: the sum ${r.error?.text ?? r.asks[0]?.error ?? ''}`).toBeCloseTo(numberAnswer(c).x, 6);
  }
  if (c.kind === 'output') {
    const job = outputJob(c);
    const r = (await python()).run({ ...job, files: filled(job.files) });
    expect(c.answer, c.id).toBe(outputOf(c, r));
    if (r.error || r.stopped) expect(c.choices, `${c.id}: an error is picked, not typed`).toBeDefined();
  } else if (c.kind === 'code') {
    expect(await problem(c, c.solution.join('\n')), `${c.id}: its solution passes`).toBeNull();
    expect(await problem(c, (c.starter ?? []).join('\n')), `${c.id}: it isn't done before it's begun`).not.toBeNull();
  } else if (c.kind === 'arrange') {
    expect(await problem(c, c.lines.join('\n')), `${c.id}: the lines pass in order`).toBeNull();
    expect(await problem(c, [...c.lines].reverse().join('\n')), `${c.id}: the order matters`).not.toBeNull();
    for (const x of c.extra ?? []) {
      for (let i = 0; i <= c.lines.length; i++) {
        const swapped = [...c.lines.slice(0, i), x, ...c.lines.slice(i + 1)].join('\n');
        if (i < c.lines.length) expect(await problem(c, swapped), `${c.id}: the extra line can't replace line ${i + 1}`).not.toBeNull();
      }
    }
  }
}

export async function lessonHolds(d: DeckDef): Promise<void> {
  const py = await python();
  for (const b of d.lesson ?? []) {
    if (typeof b !== 'string' && 'watch' in b) {
      const m = await made(b.by);
      expect({ watch: b.watch, states: b.states }, `${d.id}: what the drawing shows`).toEqual({ watch: m.board, states: m.states });
    }
    if (typeof b === 'string' || !('python' in b)) continue;
    const r = py.run({ program: [...(b.folded ?? []), ...b.python].join('\n'), input: b.input, files: filled(b.files), asks: b.asks?.map((a) => ({ ask: a.ask })) });
    expect(b.out ?? '', `${d.id}: what the program shows`).toBe(screenOf(r));
    (b.asks ?? []).forEach((a, i) => expect(a.gives, `${d.id}: >>> ${a.ask}`).toBe(asked(r.asks[i]!)));
  }
}

const prove = proving('python', ['tests/pythonCourse.ts'], ['content/python/files', 'public/problog']);
/** Runs every program of one part of the course in the real Python. The parts run side by side. */
export function provePart(part: number, of: number, course = pythonCourse): void {
  for (const [i, d] of course.decks.entries()) {
    if (i % of !== part - 1) continue;
    prove(`${d.id}: lesson and cards`, [d.lesson, d.cards], async () => {
      await lessonHolds(d);
      for (const c of d.cards) await cardHolds(c);
    }, 60_000);
  }
}
