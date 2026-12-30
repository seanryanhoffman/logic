import { expect } from 'vitest';
import { judgeAntt } from '../src/antt/explain';
import type { AnttRun } from '../src/antt/engine';
import type { AnttCard, PromiseCard } from '../src/engine/types';
import { judgePromise } from '../src/rattle/promise';
import { antt } from './antt';
import { proving } from './proved';
import { courseOf } from './pythonCourse';

const said = (r: AnttRun) => [r.stopped ?? '', ...[...r.errors, ...r.holes].map((e) => `${e.kind}: ${e.text}`)].join('\n');

const prove = proving('antt', ['tests/anttCourse.ts'], ['public/antt']);
/** Every AnTT file of a third of the lessons: lessons say what they claim, solutions pass, and what a card starts with doesn't. */
export function proveAntt(part: number, of: number, course = 'hol'): void {
  const decks = courseOf(course).decks.filter((d) => [...(d.lesson ?? []), ...d.cards].some((x) => typeof x === 'object' && 'antt' in x || ['antt', 'promise'].includes((x as { kind?: string }).kind ?? '')));
  decks.forEach((d, i) => {
    if (i % of !== part - 1) return;
    prove(`${d.id}: ${d.title}`, [d.lesson, d.cards], async () => {
      const a = await antt();
      const check = (file: string) => a.check(file);
      for (const b of d.lesson ?? []) {
        if (typeof b !== 'object' || !('antt' in b)) continue;
        const r = await check([...(b.folded ?? []), ...b.antt].join('\n'));
        const text = said(r);
        expect(r.stopped, b.antt.join('\n')).toBeNull();
        if (b.says) for (const s of b.says) expect(text, b.antt.join('\n')).toContain(s); else expect(text.trim(), b.antt.join('\n')).toBe('');
      }
      for (const c of d.cards as PromiseCard[]) {
        if (c.kind !== 'promise') continue;
        // Contracts and invariants: the wrong answers each fail at the proof that's there for them.
        expect(await judgePromise(c, c.solution.join('\n'), check), `${c.id}: its solution`).toMatchObject({ ok: true });
        expect((await judgePromise(c, c.start.join('\n'), check)).ok, `${c.id}: what it starts with`).toBe(false);
        for (const w of c.others) {
          const j = await judgePromise(c, w.answer.join('\n'), check);
          expect([j.ok, j.unsure ?? false, c.proofs.indexOf(j.proof!)], `${c.id}: ${w.answer.at(-1)}`).toEqual([false, false, w.fails]);
        }
      }
      for (const c of d.cards) {
        if (c.kind !== 'antt') continue;
        const card = c as AnttCard;
        expect((await judgeAntt(card, card.solution.join('\n'), check)).says, `${c.id}: its solution`).toBeNull();
        expect((await judgeAntt(card, card.start.join('\n'), check)).says, `${c.id}: what it starts with`).not.toBeNull();
      }
    });
  });
}
