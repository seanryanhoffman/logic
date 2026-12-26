import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import parser from '../packs/lojban/parser.js';
import { courseOf, provePart } from './pythonCourse';

describe('automata course, part 3 of 3: its programs', () => provePart(3, 3, courseOf('automata')));

describe('the rows of words that camxes judged', () => {
  const data = JSON.parse(readFileSync('content/python/files/camxes.json', 'utf8')) as { words: string[]; upto: number; yes: string[]; longer: [string, boolean][] };
  const takes = (text: string) => { try { parser.parse(text); return true; } catch { return false; } };
  it('are judged as camxes judges them', () => {
    let rows: string[][] = [[]];
    const yes: string[] = [];
    for (let n = 1; n <= data.upto; n++) {
      rows = rows.flatMap((r) => data.words.map((w) => [...r, w]));
      yes.push(...rows.map((r) => r.join(' ')).filter(takes));
    }
    expect(data.yes).toEqual(yes);
    expect(yes).toHaveLength(458);
    for (const [text, right] of data.longer) expect(takes(text), text).toBe(right);
    expect(data.longer.filter(([, right]) => right)).toHaveLength(150);
  }, 120_000);
});
