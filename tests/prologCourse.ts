import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import type { CardDef, CourseDef, DeckDef } from '../src/engine/types';
import type { PrologEngine } from '../src/prolog/engine';
import { askFor, changesItself, judge, notesOf, sameReply, summary } from '../src/prolog/explain';
import { proving } from './proved';
import { freshProlog } from './swipl';

export const prologCourse = JSON.parse(readFileSync('content/prolog/course.json', 'utf8')) as CourseDef;

/** Answers shown at most in a lesson or a "what will it say" card; more than that ends in "…". */
const SHOWN = 8;

async function loaded(program: readonly string[], where: string, allowNotes = false): Promise<PrologEngine> {
  const engine = await freshProlog();
  const r = engine.load(program.join('\n'));
  if (!allowNotes) expect(notesOf(r), `${where}: loads without complaints`).toEqual([]);
  expect(r.stopped, where).toBe('none');
  return engine;
}

async function cardHolds(c: CardDef): Promise<void> {
  if (c.kind === 'predict') {
    expect(c.choices[c.answer], c.id).toBe(summary((await loaded(c.program ?? [], c.id)).ask(c.ask, SHOWN)));
  } else if (c.kind === 'query') {
    const engine = await loaded(c.program, c.id);
    const r = engine.ask(c.answer, 50);
    expect(r.error, c.id).toBeNull();
    expect(r.stopped, c.id).toBe('none');
    expect(r.answers.length, `${c.id} has an answer`).toBeGreaterThan(0);
    expect(sameReply(r, r, c.about), c.id).toBe(true);
  } else if (c.kind === 'program') {
    /** The first thing wrong with a program, tried the way the app tries it. */
    const problem = async (program: readonly string[], allowNotes: boolean): Promise<string | null> => {
      let engine: PrologEngine | null = null;
      let last: string | null = null;
      for (const t of c.tests) {
        const lines = [...program, ...(t.with ?? c.given ?? [])];
        const text = lines.join('\n');
        if (text !== last || changesItself(text)) engine = await loaded(lines, c.id, allowNotes);
        last = text;
        const p = judge(t, engine!.ask(t.ask, askFor(t)));
        if (p) return p;
      }
      return null;
    };
    // Rules added to a grammar that's already there make Prolog remark that they're apart.
    expect(await problem(c.solution, Boolean(c.given)), `${c.id}: its solution passes`).toBeNull();
    expect(await problem(c.starter ?? [], true), `${c.id}: it isn't done before it's begun`).not.toBeNull();
  }
}

async function lessonHolds(d: DeckDef): Promise<void> {
  for (const b of d.lesson ?? []) {
    if (typeof b === 'string' || !('prolog' in b)) continue;
    const engine = await loaded(b.prolog, d.id);
    for (const a of b.asks ?? []) expect(summary(engine.ask(a.ask, SHOWN)), `${d.id}: ?- ${a.ask}`).toBe(a.gives);
  }
}

/** Runs every program of one part of the course in the real Prolog. The parts run side by side. */
const prove = proving('prolog', ['tests/prologCourse.ts'], ['public/prolog']);
export function provePart(part: number, of: number, course = prologCourse): void {
  for (const d of course.decks.filter((_, i) => i % of === part - 1)) {
    if (course !== prologCourse && !d.lesson?.some((b) => typeof b !== 'string' && 'prolog' in b) && !d.cards.some((c) => ['program', 'predict', 'query'].includes(c.kind))) continue;
    prove(`${d.id}: every program and reply is what Prolog says`, [d.lesson, d.cards], async () => {
      await lessonHolds(d);
      for (const c of d.cards) await cardHolds(c);
    }, 60_000);
  }
}
