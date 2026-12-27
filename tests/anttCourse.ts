import { expect, it } from 'vitest';
import { judgeAntt } from '../src/antt/explain';
import type { AnttRun } from '../src/antt/engine';
import type { AnttCard } from '../src/engine/types';
import { antt } from './antt';
import { courseOf } from './pythonCourse';

const said = (r: AnttRun) => [r.stopped ?? '', ...[...r.errors, ...r.holes].map((e) => `${e.kind}: ${e.text}`)].join('\n');

/** Every AnTT file of a third of the lessons: lessons say what they claim, solutions pass, and what a card starts with doesn't. */
export function proveAntt(part: number, of: number): void {
  const decks = courseOf('hol').decks.filter((d) => [...(d.lesson ?? []), ...d.cards].some((x) => typeof x === 'object' && 'antt' in x || (x as { kind?: string }).kind === 'antt'));
  decks.forEach((d, i) => {
    if (i % of !== part - 1) return;
    it(d.title, async () => {
      const a = await antt();
      const check = (file: string) => a.check(file);
      for (const b of d.lesson ?? []) {
        if (typeof b !== 'object' || !('antt' in b)) continue;
        const r = await check([...(b.folded ?? []), ...b.antt].join('\n'));
        const text = said(r);
        expect(r.stopped, b.antt.join('\n')).toBeNull();
        if (b.says) for (const s of b.says) expect(text, b.antt.join('\n')).toContain(s); else expect(text.trim(), b.antt.join('\n')).toBe('');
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
