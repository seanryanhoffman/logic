import { describe, expect, it } from 'vitest';
import { clean, lessonCommands, m, makeMachine, typeLine, useSandbox } from './sandboxTasks';

useSandbox();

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

  it('answers a machine started from a saved state at once, before it has been loaded', async () => {
    const again = makeMachine(clean.slice(0));
    try {
      expect((await again.run('echo up', 10_000)).output.trim()).toBe('up');
    } finally {
      again.destroy();
    }
  });

  it('resets to exactly the clean state', async () => {
    await typeLine('touch leftover');
    await m.restore(clean);
    expect((await m.run('ls /home/learner')).output.trim()).toBe('README.txt');
  });
});
