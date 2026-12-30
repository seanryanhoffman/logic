import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import { read, script, tidy, endOf, type CJob } from '../src/os/c';
import { cJob, coutJob, forbidden, judgeC } from '../src/os/cards';
import { boxes, pictureJob } from '../src/os/memory';
import type { CCard, CoutCard, CourseDef } from '../src/engine/types';
import { proving } from './proved';
import { m, useSandbox } from './sandboxTasks';

// Runs every C program of the operating systems and networking courses on the practice Linux: model answers have to pass their tests and
// an empty answer has to fail, and what lessons and cards say a program prints is what it prints.

const run = async (job: CJob) => { const r = await m.run(script(job), 60_000); return read(r.output, job); };
const said = (r: Awaited<ReturnType<typeof run>>) => r.says.map((s) => `${s.line}: ${s.text}`).join(' | ');

type Job = [name: string, subject: unknown, go: () => Promise<void>];
const jobsOf = (id: string): Job[] => (JSON.parse(readFileSync(`content/${id}/course.json`, 'utf8')) as CourseDef).decks.flatMap((d) => [
  ...(d.lesson ?? []).flatMap((b, i): Job[] => {
    if (typeof b !== 'object') return [];
    if ('c' in b) return [[`${d.id}, block ${i + 1}`, b, async () => {
      const r = await run({ given: b.folded?.join('\n'), program: b.c.join('\n'), watched: b.watched, runs: [{ args: b.args, input: b.input, files: b.files }] });
      const x = r.runs[0];
      const trouble = !r.built || !!r.says.length || (!!x && (!!endOf(x) || !!x.kept));
      // A program that goes wrong without a crash has to show it in what it prints.
      if (b.bad) return trouble ? undefined : expect(tidy(x!.out), 'nothing goes wrong here').toBe(tidy(b.out || 'something that shows it'));
      expect(r.built, said(r)).toBe(true);
      expect(endOf(x!) ?? '').toBe('');
      if (!b.varies) expect(tidy(x!.out)).toBe(tidy(b.out ?? ''));
    }]];
    if ('memory' in b) return [[`${d.id}, block ${i + 1}`, b, async () => {
      const r = await run(pictureJob(b.memory));
      expect(r.built, said(r)).toBe(true);
      expect(boxes(r.runs[0]!.out)).toEqual(b.boxes);
    }]];
    return [];
  }),
  ...d.cards.flatMap((card): Job[] => {
    if (card.kind === 'c') return [[card.id, card, async () => {
      const c = card as CCard, answer = c.solution.join('\n');
      expect(forbidden(c, answer)).toBeNull();
      const r = await run(cJob(c, answer));
      expect(judgeC(c, r), said(r)).toMatchObject({ ok: true });
      expect(judgeC(c, await run(cJob(c, ''))).ok, 'an empty answer passes').not.toBe(true);
    }]];
    if (card.kind === 'cout') return [[card.id, card, async () => {
      const c = card as CoutCard;
      const r = await run(coutJob(c));
      expect(r.built, said(r)).toBe(true);
      if (!endOf(r.runs[0]!)) expect(tidy(r.runs[0]!.out)).toBe(c.answer);
      else expect(c.choices, 'it ends in trouble, so there have to be choices').toBeDefined();
    }]];
    return [];
  }),
]);

const prove = proving('c', ['tests/osCourse.ts'], ['public/sandbox']);
/** Every `of`-th program, starting from `part`. */
export function proveC(part: number, of: number, course = 'os'): void {
  useSandbox();
  for (const [name, subject, go] of jobsOf(course).filter((_, i) => i % of === part - 1)) prove(name, subject, go);
}
