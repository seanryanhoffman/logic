// What a password is worth: how many there are of its kind, and how long it takes to try them (Course 18).

export interface Kind { /** How many signs, or words, there are to choose from. */ from: number; long: number }
/** Guesses a second. The figures for stolen hashes are orders of magnitude; docs/RESEARCH.md says where they're from. */
export const all = (k: Kind) => k.from ** k.long;
export const bits = (k: Kind) => k.long * Math.log2(k.from);
/** On average half of them have to be tried. */
export const seconds = (k: Kind, speed: number) => all(k) / 2 / speed;
const UNITS: [number, string][] = [[1, 'second'], [60, 'minute'], [3600, 'hour'], [86400, 'day'], [365.25 * 86400, 'year']];
export function sayTime(s: number): string {
  if (s < 1) return 'less than a second';
  const [n, name] = [...UNITS].reverse().find(([u]) => s >= u)!;
  const x = s / n;
  if (x >= 1e15) return `10^${Math.floor(Math.log10(x))} years`;
  const big = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']].find(([u]) => x >= (u as number)) as [number, string] | undefined;
  const r = big ? x / big[0] : x, short = r < 10 ? Math.round(r * 10) / 10 : Math.round(r);
  return `${short.toLocaleString('en-US')}${big ? ` ${big[1]}` : ''} ${name}${short === 1 && !big ? '' : 's'}`;
}
