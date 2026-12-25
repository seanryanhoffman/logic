import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { V86 } from 'v86';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CourseDef, TaskCard } from '../src/engine/types';
import { Machine } from '../src/sandbox/machine';

// Boots the real sandbox (the kernel in public/sandbox, built by sandbox/build.sh) and proves that
// every bundled shell task works: its check fails on a fresh machine, and passes once its model
// answer has been typed at the learner's prompt, exactly as a learner would.

const buf = (p: string) => {
  const b = readFileSync(p);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

const courses = readdirSync('content', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => JSON.parse(readFileSync(join('content', d.name, 'course.json'), 'utf8')) as CourseDef);
const tasks = courses.flatMap((c) => c.decks.flatMap((d) => d.cards)).filter((c): c is TaskCard => c.kind === 'task');
const lessonCommands = [
  ...new Set(
    courses
      .flatMap((c) => c.decks.flatMap((d) => d.lesson ?? []))
      .flatMap((b) => (typeof b === 'object' && 'code' in b ? b.code : []))
      .filter((l) => l.startsWith('$ '))
      .map((l) => l.slice(2).trim().split(/\s+/)[0]),
  ),
];

let m: Machine;
let clean: ArrayBuffer;

/** Types one line at the prompt and waits for the next prompt. */
async function typeLine(line: string): Promise<void> {
  const next = m.prompt();
  m.type(`${line}\r`);
  await next;
}

beforeAll(async () => {
  m = new Machine({
    V86,
    wasm: 'node_modules/v86/build/v86.wasm',
    bios: buf('public/sandbox/seabios.bin'),
    vgaBios: buf('public/sandbox/vgabios.bin'),
    kernel: buf('public/sandbox/linux.bin'),
  });
  await m.prompt();
  await m.run('true');
  clean = await m.save();
}, 60_000);

afterAll(() => m?.destroy());

describe('the sandbox', () => {
  it('logs the learner in to bash, which stays up and keeps history', async () => {
    await m.restore(clean);
    await typeLine('mkdir -p notes && cd notes');
    const r = await m.check('echo "$SHELL_CWD"; whoami; cat .bash_history');
    expect(r.output.split('\n')).toEqual(['/home/learner/notes', 'root', 'mkdir -p notes && cd notes']);
  });

  it('gives setup files to the learner', async () => {
    await m.restore(clean);
    await m.setup('mkdir -p box && echo hi > box/a.txt');
    expect((await m.run('stat -c %U box/a.txt 2>/dev/null || ls -l box/a.txt')).output).toMatch(/learner/);
  });

  it('knows every command the lessons show', async () => {
    await m.restore(clean);
    const r = await m.run(lessonCommands.map((c) => `bash -c 'type ${c}' >/dev/null 2>&1 || echo "${c}"`).join('\n'));
    expect(r.output.trim()).toBe('');
  });

  it('resets to exactly the clean state', async () => {
    await typeLine('touch leftover');
    await m.restore(clean);
    expect((await m.run('ls /home/learner')).output.trim()).toBe('README.txt');
  });
});

describe.each(tasks.map((t) => [t.id, t] as const))('task %s', (_id, task) => {
  it('fails untouched, then passes on its model answer', async () => {
    await m.restore(clean);
    if (task.setup) await m.setup(task.setup);
    const before = await m.check(task.check);
    expect(before.passed, 'the check passes before the learner has done anything').toBe(false);
    expect(before.output, 'a failing check should say what is missing').not.toBe('');
    for (const line of task.solution) await typeLine(line);
    const after = await m.check(task.check);
    expect(after, 'the check fails on the model answer').toEqual({ passed: true, output: expect.any(String) });
  }, 30_000);
});
