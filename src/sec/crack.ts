import type { PageFiles, Target } from '../engine/types';
import type { RunJob, RunResult } from '../python/engine';
import type { Cell, SqlJob, SqlRun } from '../sql/engine';
import { put } from './cards';

// Trying what somebody typed on a thing that's made to be broken (Course 18). The app and the tests share what's here;
// who runs Python, SQLite or the page is different in the two.

export const pythonOf = (t: Target, typed: readonly string[]): RunJob => ({ program: t.program.join('\n'), input: [...typed], files: t.files });
export const sqlOf = (t: Target, typed: readonly string[], setup: string): SqlJob => ({ setup, sql: put(t.program, t.fields, typed), then: t.after ? [t.after] : [] });
export const pageOf = (t: Target, typed: readonly string[]): PageFiles => ({ html: put(t.program, t.fields, typed), css: t.css?.join('\n'), js: t.js?.join('\n'), files: t.files });

export const hitPython = (t: Target, r: RunResult): boolean => r.said.split('\n').some((l) => l.trimEnd() === t.wins);
export const hitSql = (t: Target, r: SqlRun): boolean => (t.after ? r.then : [r]).some((x) => x.tables.some((y) => y.rows.some((row) => row.some((c: Cell) => String(c) === t.wins))));
