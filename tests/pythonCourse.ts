import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { CardDef, CourseDef, DeckDef, PythonTest } from '../src/engine/types';
import { asked, jobFor, judge, outputJob, outputOf, screenOf } from '../src/python/explain';
import { python } from './pyodide';

export const pythonCourse = JSON.parse(readFileSync('content/python/course.json', 'utf8')) as CourseDef;

/** Files as the app hands them over, with the shared ones filled in. */
const filled = (f?: Record<string, string>) =>
  f && Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.startsWith('@') ? readFileSync(`content/python/files/${v.slice(1)}`, 'utf8') : v]));

async function problem(c: Extract<CardDef, { kind: 'code' | 'arrange' }>, program: string): Promise<string | null> {
  const py = await python();
  for (const t of c.tests as PythonTest[]) {
    const job = jobFor(t, c.given, c.files, program);
    const p = judge(t, py.run({ ...job, files: filled(job.files) }));
    if (p) return p;
  }
  return null;
}

export async function cardHolds(c: CardDef): Promise<void> {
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
    if (typeof b === 'string' || !('python' in b)) continue;
    const r = py.run({ program: b.python.join('\n'), input: b.input, files: filled(b.files), asks: b.asks?.map((a) => ({ ask: a.ask })) });
    expect(b.out ?? '', `${d.id}: what the program shows`).toBe(screenOf(r));
    (b.asks ?? []).forEach((a, i) => expect(a.gives, `${d.id}: >>> ${a.ask}`).toBe(asked(r.asks[i]!)));
  }
}

/** Runs every program of one part of the course in the real Python. The parts run side by side. */
export function provePart(part: number, of: number): void {
  for (const [i, d] of pythonCourse.decks.entries()) {
    if (i % of !== part - 1) continue;
    it(`${d.id}: lesson and cards`, async () => {
      await lessonHolds(d);
      for (const c of d.cards) await cardHolds(c);
    }, 60_000);
  }
}
