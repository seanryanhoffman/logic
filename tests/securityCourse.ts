import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import type { CourseDef, CrackCard, Target } from '../src/engine/types';
import { hitSql, pageOf, sqlOf } from '../src/sec/crack';
import { notAllowed } from '../src/sec/cards';
import { pageProblem } from './pages';
import { proving } from './proved';
import { sqlite } from './sqlite';

// Course 18's "crack" cards, tried for real: the model answer breaks the target, and nothing else does.
// The Python `code` and `number` cards and the lesson programs go through pythonCourse's provePart, and
// the `c` cards through osCourse's proveC; the `task` cards are run by sandboxTasks like every other course's.

export const securityCourse = JSON.parse(readFileSync('content/security/course.json', 'utf8')) as CourseDef;
const cracks = securityCourse.decks.flatMap((d) => d.cards).filter((c): c is CrackCard => c.kind === 'crack');

/** Does what's typed break the target? The same checks the app uses (src/sec/crack, src/ui/sec/Break). */
async function hit(t: Target, typed: readonly string[]): Promise<boolean> {
  if (t.lang === 'sql') {
    const engine = await sqlite();
    return hitSql(t, engine.run(sqlOf(t, typed, [t.db ?? [], t.with ?? []].flat().join('\n'))));
  }
  if (t.lang === 'page') return !(await pageProblem(pageOf(t, typed), [{ that: 'cracked', js: t.test! }]));
  throw new Error(`a python crack (${t.lang}) is proved by provePart, not here`);
}

const prove = proving('crack', ['tests/securityCourse.ts'], []);
/** Every crack card: the solution breaks it; the empty input and the near-misses don't. */
export function proveCracks(): void {
  for (const c of cracks.filter((x) => x.target.lang !== 'python')) {
    prove(`${c.id}: the break works, nothing else does`, [c.target, c.solution, c.others], async () => {
      expect(await hit(c.target, c.solution), `${c.id}: the model answer breaks it`).toBe(true);
      for (const x of [c.target.fields.map(() => ''), ...(c.others ?? [])]) {
        if (notAllowed(c, x)) continue;
        expect(await hit(c.target, x), `${c.id}: ${JSON.stringify(x)} must not break it`).toBe(false);
      }
    }, 60_000);
  }
}
