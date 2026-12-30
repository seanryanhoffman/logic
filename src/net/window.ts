// How much a sender may have on the way (Course 17, unit 6). Time goes in rounds: one round is as long as a packet
// and its acknowledgement take.

export type Style = 'reno' | 'tahoe';
/** What goes wrong at the end of a round: a packet is missing (three acknowledgements for the same byte come), or nothing comes at all. */
export interface Trouble { round: number; what: 'missing' | 'silence' }
export interface Round { window: number; /** From here on it grows by one a round instead of doubling. */ limit: number; slow: boolean }

export function windows(n: number, limit: number, trouble: readonly Trouble[], style: Style = 'reno', start = 1): Round[] {
  const out: Round[] = [];
  let w = start, s = limit;
  for (let k = 1; k <= n; k++) {
    out.push({ window: w, limit: s, slow: w < s });
    const t = trouble.find((x) => x.round === k);
    if (t) { s = Math.max(2, Math.floor(w / 2)); w = t.what === 'silence' || style === 'tahoe' ? 1 : s; } else w = w < s ? Math.min(2 * w, s) : w + 1;
  }
  return out;
}

/** Two senders on one line that carries `room` packets a round. Each grows by `add`; when they send more than fits, both go back. */
export function sharing(a: number, b: number, room: number, n: number, back: 'half' | 'one less' = 'half', add = 1): [number, number][] {
  const out: [number, number][] = [[a, b]];
  for (let k = 0; k < n; k++) {
    if (a + b > room) [a, b] = back === 'half' ? [a / 2, b / 2] : [Math.max(0, a - 1), Math.max(0, b - 1)];
    else [a, b] = [a + add, b + add];
    out.push([a, b]);
  }
  return out;
}
/** Jain's measure of fairness: 1 if all get the same, 1/n if one gets everything. */
export const fairness = (x: readonly number[]) => x.reduce((s, v) => s + v, 0) ** 2 / (x.length * x.reduce((s, v) => s + v * v, 0));
