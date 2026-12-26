// Decibans in ordinary words. A belief of n decibans has odds of 10^(n/10) to 1.

export const chanceOf = (db: number): number => 1 / (1 + 10 ** (-db / 10));
export const decibansOf = (forIt: number, against: number): number => 10 * Math.log10(forIt / against);

const MINUS = '−';
export const signed = (db: number): string => `${db > 0 ? '+' : db < 0 ? MINUS : ''}${Number(Math.abs(db).toFixed(1))}`;

/** Easy odds for 0 to 9 decibans, each within 6% of exact. Every +10 multiplies the first number by ten. */
const EASY: [number, number][] = [[1, 1], [5, 4], [3, 2], [2, 1], [5, 2], [3, 1], [4, 1], [5, 1], [6, 1], [8, 1]];

/** "2 to 1", "1 to 10": rounded to something you can picture. */
export function odds(db: number): string {
  const size = Math.abs(db);
  let pair: [number, number];
  if (Number.isInteger(size)) {
    const tens = 10 ** Math.floor(size / 10);
    let [a, b] = EASY[size % 10]!;
    a *= tens;
    if (a % b === 0) [a, b] = [a / b, 1];
    pair = [a, b];
  } else pair = [Number((10 ** (size / 10)).toPrecision(2)), 1];
  const [a, b] = pair.map((n) => n.toLocaleString('en-US'));
  return db < 0 ? `${b} to ${a}` : `${a} to ${b}`;
}

export function percent(db: number): string {
  const p = 100 * chanceOf(db);
  const digits = p > 99 || p < 1 ? Math.min(4, Math.ceil(Math.abs(db) / 10) - 1) : 0;
  return `${Number(p.toFixed(digits))}%`;
}

/** "+3 dB, 2 to 1 (67%)" */
export const inWords = (db: number): string => `${signed(db)} dB, ${db === 0 ? 'even odds' : odds(db)} (${percent(db)})`;
