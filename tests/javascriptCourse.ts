import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect } from 'vitest';
import type { CardDef, DeckDef, PythonTest } from '../src/engine/types';
import { asked, jobFor, judge, outputJob, outputOf, screenOf } from '../src/js/explain';
import { scriptProblem } from '../src/js/page';
import { pageOf } from '../src/ui/js/LessonPage';
import { openPage, pageProblem } from './pages';
import { proving } from './proved';
import { courseOf } from './pythonCourse';
import { javascript } from './quickjs';

export const jsCourse = courseOf('javascript');

const filled = (f?: Record<string, string>) =>
  f && Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.startsWith('@') ? readFileSync(`content/python/files/${v.slice(1)}`, 'utf8') : v]));

async function problem(c: Extract<CardDef, { kind: 'code' | 'arrange' }>, program: string): Promise<string | null> {
  const js = await javascript();
  for (const t of c.tests as PythonTest[]) {
    const job = jobFor(t, c.given, filled(t.files ?? c.files), program, 'file' in c ? c.file : undefined);
    const r = await js.run({ ...job, files: filled(job.files), without: 'without' in c ? c.without : undefined });
    const p = judge(t, r, program);
    if (p) return p === 'error' ? `${r.error!.type}: ${r.error!.text} (line ${r.error!.line})` : p;
  }
  return null;
}

export async function jsCardHolds(c: CardDef): Promise<void> {
  if (c.kind === 'page') {
    const start = pageOf(c, c.files);
    const solved = { ...start, ...pageOf(c.solution, c.files) };
    expect(scriptProblem(solved.js), `${c.id}: its script is JavaScript`).toBeNull();
    expect(await pageProblem(solved, c.tests), `${c.id}: its solution passes`).toBeNull();
    expect(scriptProblem(start.js) ?? await pageProblem(start, c.tests), `${c.id}: it isn't done before it's begun`).not.toBeNull();
    return;
  }
  if (c.kind !== 'output' && c.kind !== 'code' && c.kind !== 'arrange') return;
  expect(c.lang, `${c.id}: its language`).toBe('js');
  if (c.kind === 'output') {
    const job = outputJob(c);
    const r = await (await javascript()).run({ ...job, files: filled(job.files) });
    expect(c.answer, c.id).toBe(outputOf(c, r));
    if (r.error || r.stopped) expect(c.choices, `${c.id}: an error is picked, not typed`).toBeDefined();
  } else if (c.kind === 'code') {
    expect(await problem(c, c.solution.join('\n')), `${c.id}: its solution passes`).toBeNull();
    expect(await problem(c, (c.starter ?? []).join('\n')), `${c.id}: it isn't done before it's begun`).not.toBeNull();
  } else {
    expect(await problem(c, c.lines.join('\n')), `${c.id}: the lines pass in order`).toBeNull();
    expect(await problem(c, [...c.lines].reverse().join('\n')), `${c.id}: the order matters`).not.toBeNull();
    for (const x of c.extra ?? []) {
      for (let i = 0; i < c.lines.length; i++) {
        const swapped = [...c.lines.slice(0, i), x, ...c.lines.slice(i + 1)].join('\n');
        expect(await problem(c, swapped), `${c.id}: the extra line can't replace line ${i + 1}`).not.toBeNull();
      }
    }
  }
}

export async function jsLessonHolds(d: DeckDef): Promise<void> {
  const js = await javascript();
  for (const b of d.lesson ?? []) {
    if (typeof b === 'string') continue;
    if ('js' in b) {
      const r = await js.run({ program: [...(b.folded ?? []), ...b.js].join('\n'), files: filled(b.files), asks: b.asks?.map((a) => ({ ask: a.ask })) });
      expect(b.out ?? '', `${d.id}: what the program shows`).toBe(screenOf(r));
      (b.asks ?? []).forEach((a, i) => expect(a.gives, `${d.id}: > ${a.ask}`).toBe(asked(r.asks[i]!)));
    } else if ('page' in b) {
      const r = await openPage(pageOf(b.page, b.files));
      expect({ trouble: r?.trouble ?? null, says: b.says ?? '' }, `${d.id}: the page opens`).toEqual({ trouble: null, says: r?.said ?? 'no answer' });
    }
  }
}

/** Runs every program and opens every page of one part of the course. The parts run side by side. */
const prove = proving('javascript', ['tests/javascriptCourse.ts'], ['content/python/files']);
export function provePart(part: number, of: number): void {
  for (const [i, d] of jsCourse.decks.entries()) {
    if (i % of !== part - 1) continue;
    prove(`${d.id}: lesson and cards`, [d.lesson, d.cards], async () => {
      await jsLessonHolds(d);
      for (const c of d.cards) await jsCardHolds(c);
    }, 90_000);
  }
}

/** What the type checker says about each piece of TypeScript in the lessons: "line: number", or nothing. */
export function typeCheck(pieces: { name: string; lines: string[] }[]): Record<string, string> {
  const dir = mkdtempSync(join(tmpdir(), 'typed-'));
  try {
    for (const p of pieces) writeFileSync(join(dir, `${p.name}.ts`), `${p.lines.join('\n')}\nexport {};\n`);
    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: 'es2023', module: 'esnext', lib: ['es2023', 'dom', 'dom.iterable'], types: [] }, include: ['*.ts'] }));
    let out = '';
    try {
      execFileSync('node_modules/.bin/tsc', ['-p', dir, '--pretty', 'false'], { encoding: 'utf8' });
    } catch (e) {
      out = (e as { stdout: string }).stdout;
    }
    const found: Record<string, string> = Object.fromEntries(pieces.map((p) => [p.name, '']));
    for (const m of out.matchAll(/([\w-]+)\.ts\((\d+),\d+\): error (TS\d+)/g)) found[m[1]!] ||= `${m[2]}: ${m[3]}`;
    return found;
  } finally {
    rmSync(dir, { recursive: true });
  }
}
