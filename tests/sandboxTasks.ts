import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setFlagsFromString } from 'node:v8';
import { V86 } from 'v86';
import { afterAll, beforeAll, expect } from 'vitest';
import type { CourseDef, TaskCard } from '../src/engine/types';
import { Machine } from '../src/sandbox/machine';
import { proving } from './proved';

// Boots the real sandbox (the kernel in public/sandbox, built by sandbox/build.sh) and proves that
// every bundled shell task works: its check fails on a fresh machine, and passes once its model
// answer has been typed at the learner's prompt, exactly as a learner would.

// Every reset throws away the compiled code, so spending three cores on optimising it only slows the tests down.
setFlagsFromString('--liftoff-only');

const buf = (p: string) => {
  const b = readFileSync(p);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

const courses = readdirSync('content', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => JSON.parse(readFileSync(join('content', d.name, 'course.json'), 'utf8')) as CourseDef);
export const tasks = courses.flatMap((c) => c.decks.flatMap((d) => d.cards)).filter((c): c is TaskCard => c.kind === 'task');
export const lessonCommands = [
  ...new Set(
    courses
      .flatMap((c) => c.decks.flatMap((d) => d.lesson ?? []))
      .flatMap((b) => (typeof b === 'object' && 'code' in b ? b.code : []))
      .filter((l) => l.startsWith('$ '))
      .map((l) => l.slice(2).trim().split(/\s+/)[0])
      // `./hello` is a program the learner has just made, not one of the image's.
      .filter((c) => !c!.startsWith('./')),
  ),
];

export let m: Machine;
export let clean: ArrayBuffer;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Types one line at the prompt and waits for the next prompt. A line for an editor spells out its
 *  keys, such as <Enter> and <Ctrl-X>, and is typed key by key. */
export async function typeLine(line: string): Promise<void> {
  const next = m.prompt();
  if (/<(Enter|Ctrl-[A-Z])>/.test(line)) {
    let first = true;
    for (const part of line.split(/(<(?:Enter|Ctrl-[A-Z])>)/).filter(Boolean)) {
      const ctrl = part.match(/^<Ctrl-([A-Z])>$/);
      m.type(part === '<Enter>' ? '\r' : ctrl ? String.fromCharCode(ctrl[1]!.charCodeAt(0) - 64) : part);
      await wait(part === '<Enter>' && first ? 1500 : 150); // the editor needs a moment to open
      if (part === '<Enter>') first = false;
    }
    return void (await next);
  }
  m.type(`${line}\r`);
  await next;
}

export const makeMachine = (state?: ArrayBuffer) =>
  new Machine({
    V86,
    wasm: 'node_modules/v86/build/v86.wasm',
    bios: buf('public/sandbox/seabios.bin'),
    vgaBios: buf('public/sandbox/vgabios.bin'),
    kernel: buf('public/sandbox/linux.bin'),
    state,
  });

/** Starts one sandbox for the test file that calls this. */
export function useSandbox(): void {
  beforeAll(async () => {
    m = makeMachine();
    await m.prompt();
    await m.run('true');
    clean = await m.save();
  }, 60_000);

  afterAll(() => m?.destroy());
}

/** The tasks are split over several test files, which run side by side. */
export const PARTS = 6;

const prove = proving('task', ['tests/sandboxTasks.ts'], ['public/sandbox']);
/** Proves every PARTS-th task, starting from `part`. */
export function proveTasks(part: number): void {
  useSandbox();
  for (const task of tasks.filter((_, i) => i % PARTS === part)) {
    prove(`${task.id}: fails untouched, then passes on its model answer`, [task.setup, task.check, task.solution], async () => {
      await m.restore(clean);
      if (task.setup) await m.setup(task.setup);
      const before = await m.check(task.check);
      expect(before.passed, 'the check passes before the learner has done anything').toBe(false);
      expect(before.output, 'a failing check should say what is missing').not.toBe('');
      for (const line of task.solution) await typeLine(line);
      const after = await m.check(task.check);
      expect(after, 'the check fails on the model answer').toEqual({ passed: true, output: expect.any(String) });
    }, 30_000);
  }
}
