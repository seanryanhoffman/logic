// Exact numbers. Sums are worked out in fractions of whole numbers of any size, so 1/3 stays a third;
// only a root or a logarithm that doesn't come out even turns into a decimal.

export interface Num {
  /** The exact fraction (lowest terms, d > 0), or null when it isn't one we know. */
  f: { n: bigint; d: bigint } | null;
  x: number;
}

const gcd = (a: bigint, b: bigint): bigint => {
  let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
  while (y) [x, y] = [y, x % y];
  return x;
};

/** n / d as a decimal, also when both are too large for a plain division. */
function toNumber(n: bigint, d: bigint): number {
  const [a, b] = [Number(n), Number(d)];
  if (Number.isSafeInteger(a) && Number.isSafeInteger(b)) return a / b;
  const size = (v: bigint) => (v < 0n ? -v : v).toString(2).length;
  const shift = 64 - (size(n) - size(d));
  const q = shift >= 0 ? (n << BigInt(shift)) / d : n / (d << BigInt(-shift));
  return Number(q) * 2 ** -shift;
}

export function frac(n: bigint | number, d: bigint | number = 1n): Num {
  let [a, b] = [BigInt(n), BigInt(d)];
  if (b === 0n) throw new Error('That divides by zero.');
  if (b < 0n) [a, b] = [-a, -b];
  const g = gcd(a, b) || 1n;
  [a, b] = [a / g, b / g];
  return { f: { n: a, d: b }, x: toNumber(a, b) };
}
export const real = (x: number): Num => ({ f: null, x });
export const ZERO = frac(0);
export const ONE = frac(1);

export const add = (a: Num, b: Num): Num => (a.f && b.f ? frac(a.f.n * b.f.d + b.f.n * a.f.d, a.f.d * b.f.d) : real(a.x + b.x));
export const mul = (a: Num, b: Num): Num => (a.f && b.f ? frac(a.f.n * b.f.n, a.f.d * b.f.d) : real(a.x * b.x));
export const neg = (a: Num): Num => (a.f ? frac(-a.f.n, a.f.d) : real(-a.x));
export const sub = (a: Num, b: Num): Num => add(a, neg(b));
export function div(a: Num, b: Num): Num {
  if (b.x === 0) throw new Error('That divides by zero.');
  return a.f && b.f ? frac(a.f.n * b.f.d, a.f.d * b.f.n) : real(a.x / b.x);
}
export function pow(a: Num, b: Num): Num {
  if (a.f && b.f && b.f.d === 1n && Math.abs(b.x) <= 2000) {
    const k = b.f.n < 0n ? -b.f.n : b.f.n;
    if (b.f.n < 0n) return div(ONE, frac(a.f.n ** k, a.f.d ** k));
    return frac(a.f.n ** k, a.f.d ** k);
  }
  return real(a.x ** b.x);
}
export const isWhole = (a: Num): boolean => a.f?.d === 1n;
export const same = (a: Num, b: Num): boolean => (a.f && b.f ? a.f.n === b.f.n && a.f.d === b.f.d : Math.abs(a.x - b.x) <= 1e-9 * Math.max(1, Math.abs(a.x)));

function whole(a: Num, what: string): bigint {
  if (!a.f || a.f.d !== 1n || a.f.n < 0n || a.f.n > 2000n) throw new Error(`${what} needs whole numbers from 0 to 2000.`);
  return a.f.n;
}
function factorial(n: bigint): bigint {
  let r = 1n;
  for (let i = 2n; i <= n; i++) r *= i;
  return r;
}
function root(a: Num): Num {
  if (a.x < 0) throw new Error('A number below zero has no square root here.');
  if (a.f) {
    const r = (v: bigint) => { const g = BigInt(Math.round(Math.sqrt(Number(v)))); return g * g === v ? g : null; };
    const [p, q] = [r(a.f.n), r(a.f.d)];
    if (p !== null && q !== null) return frac(p, q);
  }
  return real(Math.sqrt(a.x));
}

const FUNCTIONS: Record<string, { n: number; f: (...a: Num[]) => Num }> = {
  sqrt: { n: 1, f: root },
  log2: { n: 1, f: (a) => { if (a.x <= 0) throw new Error('Only a number above zero has a logarithm.'); const l = Math.log2(a.x); return Number.isInteger(l) && a.f ? frac(l) : real(l); } },
  c: { n: 2, f: (n, k) => { const [a, b] = [whole(n, 'C(n, k)'), whole(k, 'C(n, k)')]; return b > a ? ZERO : frac(factorial(a) / (factorial(b) * factorial(a - b))); } },
};

/** Works out a sum such as `3/8`, `37.5%`, `1 - (5/6)^4`, `C(5, 2) / 2^5` or `4!`. `chance` reads P(…), where that's allowed. */
export function evaluate(text: string, chance?: (inside: string) => Num): Num {
  const s = text.replace(/[−–—]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/½/g, '(1/2)').replace(/¼/g, '(1/4)').replace(/¾/g, '(3/4)');
  let i = 0;
  const skip = () => { while (/\s/.test(s[i] ?? '')) i++; };
  const eat = (c: string): boolean => { skip(); if (s[i] !== c) return false; i++; return true; };
  const bad = (): Error => new Error(i < s.length ? `I can’t read “${s.slice(i).trim().slice(0, 12)}”.` : 'The sum stops too soon.');

  function sum(): Num {
    let a = product();
    for (;;) {
      if (eat('+')) a = add(a, product());
      else if (eat('-')) a = sub(a, product());
      else return a;
    }
  }
  function product(): Num {
    let a = signed();
    for (;;) {
      if (eat('*')) a = mul(a, signed());
      else if (eat('/')) a = div(a, signed());
      else return a;
    }
  }
  function signed(): Num { return eat('-') ? neg(signed()) : power(); }
  function power(): Num {
    const a = after(atom());
    return eat('^') ? pow(a, signed()) : a;
  }
  function after(a: Num): Num {
    for (;;) {
      if (eat('%')) a = div(a, frac(100));
      else if (eat('!')) a = frac(factorial(whole(a, 'A factorial')));
      else return a;
    }
  }
  function atom(): Num {
    skip();
    if (eat('(')) {
      const a = sum();
      if (!eat(')')) throw new Error('A bracket is still open.');
      return a;
    }
    const num = /^(\d+(?:,\d{3})+(?!\d)|\d+)?(?:\.(\d+))?/.exec(s.slice(i))!;
    if (num[0]) {
      i += num[0].length;
      const [w, d] = [(num[1] ?? '0').replace(/,/g, ''), num[2] ?? ''];
      return frac(BigInt(w + d), 10n ** BigInt(d.length));
    }
    const word = /^[A-Za-z]\w*/.exec(s.slice(i))?.[0];
    if (!word) throw bad();
    if (word === 'P' && chance) {
      i += 1;
      if (!eat('(')) throw new Error('P needs brackets: P(A).');
      const from = i;
      for (let open = 1; open; i++) {
        if (i >= s.length) throw new Error('A bracket is still open.');
        if (s[i] === '(') open++;
        else if (s[i] === ')') open--;
      }
      return chance(s.slice(from, i - 1));
    }
    const fn = FUNCTIONS[word.toLowerCase()];
    if (!fn) throw bad();
    i += word.length;
    if (!eat('(')) throw new Error(`${word} needs brackets after it.`);
    const args = [sum()];
    while (eat(',')) args.push(sum());
    if (!eat(')')) throw new Error('A bracket is still open.');
    if (args.length !== fn.n) throw new Error(`${word} takes ${fn.n === 1 ? 'one number' : `${fn.n} numbers`}.`);
    return fn.f(...args);
  }

  const r = sum();
  skip();
  if (i < s.length) throw bad();
  return r;
}

/** Rounded to a number of decimals, without trailing zeros. */
export const decimal = (x: number, places = 4): string => {
  const t = x.toFixed(places);
  return places ? t.replace(/\.?0+$/, '') || '0' : t;
};
export const fraction = (a: Num): string | null => (a.f ? (a.f.d === 1n ? String(a.f.n) : `${a.f.n}/${a.f.d}`) : null);

/** Enough decimals to show a small number too. */
const placesFor = (x: number): number => {
  const near = x > 0.99 && x < 1 ? 1 - x : Math.abs(x); // 0.99997 isn't 1
  return near === 0 || near >= 0.1 ? 4 : Math.min(12, (near === Math.abs(x) ? 3 : 1) - Math.floor(Math.log10(near)));
};

/** An answer as the app shows it: the fraction, if it's a readable one, then the decimal and the percentage. */
export function show(a: Num, as: 'chance' | 'number' = 'chance'): string {
  const f = fraction(a);
  const short = f !== null && f.length <= 11 ? f : null;
  if (a.f?.d === 1n) return String(a.f.n);
  const d = decimal(a.x, placesFor(a.x));
  const exact = a.f !== null && same(evaluate(d), a);
  const parts = [...(short ? [short] : []), `${exact ? '' : 'about '}${d}`];
  if (as === 'chance' && a.x > 0 && a.x < 1) parts.push(`${decimal(a.x * 100, a.x < 0.01 || a.x > 0.99 ? placesFor(a.x * 100) : 1)}%`);
  return parts.length === 1 ? parts[0]! : `${parts[0]}${short ? ' = ' : ', '}${parts.slice(1).join(short && parts.length > 2 ? ', or ' : ', ')}`;
}

/**
 * Whether what was typed is the answer. An exact answer always counts, and so does one that's
 * rounded properly to at least three figures (two decimals for a chance, or two of its figures when
 * it's small). `within` allows more.
 */
export function isAnswer(typed: Num, answer: Num, within?: number): boolean {
  if (same(typed, answer)) return true;
  const off = Math.abs(typed.x - answer.x);
  if (within !== undefined) return off <= within * (1 + 1e-9);
  if (Number.isInteger(answer.x)) return false; // a whole answer has nothing to round
  // Close to 0 or to 1, two decimals would lose the point: 0.998 isn't 1.
  const big = answer.x > 0 && answer.x < 1 ? Math.min(answer.x, 1 - answer.x) : Math.abs(answer.x);
  return off <= (big >= 1 ? 0.0051 * Math.max(1, big / 10) : Math.min(0.0051, big * 0.051));
}
