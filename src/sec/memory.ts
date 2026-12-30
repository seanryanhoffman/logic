// A piece of a program's memory, for Course 18: variables that lie next to each other, a text that's copied into one
// of them, and what happens when it's too long. Sizes and byte order are those of the practice Linux (32 bits, the
// smallest byte of a number first).

export type SlotKind = 'text' | 'number' | 'guard' | 'saved' | 'back';
/** Lowest address first. */
export interface Slot { name: string; size: number; kind?: SlotKind; /** What's in it before the copying: a text, a number, or the name of a place. */ holds?: string | number }
/** `line`: up to the end of the line, then a zero (`gets`). `text`: up to the first zero byte, and that too (`strcpy`). `raw`: every byte, nothing added (`read`). */
export interface Copy { into: string; how: 'line' | 'text' | 'raw'; /** At most so many bytes; `line` and `text` keep one of them for the zero. */ most?: number }
export interface Memory { stack: Slot[]; copy: Copy; /** Functions and where they are. */ places?: Record<string, string> }
export type Want = { slot: string; is?: number | string; not?: number } | { back: string };

export const kindOf = (s: Slot): SlotKind => s.kind ?? 'text';
export const wide = (n: number, size: number) => Array.from({ length: size }, (_, i) => (n / 2 ** (8 * i)) & 255);
export const numberOf = (b: readonly number[]) => b.reduce((n, x, i) => n + x * 2 ** (8 * i), 0);
export const hex = (n: number, digits = 8) => n.toString(16).padStart(digits, '0');

/** What somebody typed, as bytes: `\x41` is one byte, `\n`, `\0`, `\\` as in C. */
export function bytesOf(typed: string): { bytes: number[]; error?: string } {
  const bytes: number[] = [];
  for (let i = 0; i < typed.length; i++) {
    if (typed[i] !== '\\') { bytes.push(...new TextEncoder().encode(String.fromCodePoint(typed.codePointAt(i)!))); if (typed.codePointAt(i)! > 0xffff) i++; continue; }
    const x = /^\\x([0-9a-fA-F]{2})/.exec(typed.slice(i));
    if (x) { bytes.push(parseInt(x[1]!, 16)); i += 3; continue; }
    const c = { n: 10, 0: 0, t: 9, '\\': 92 }[typed[i + 1] ?? ''];
    if (c === undefined) return { bytes, error: 'After a `\\` there’s an `x` and two hexadecimal digits, as in `\\x41`, or `n`, `0` or another `\\`.' };
    bytes.push(c); i++;
  }
  return { bytes };
}
function before(m: Memory, s: Slot): number[] {
  if (typeof s.holds === 'number') return wide(s.holds, s.size);
  if (kindOf(s) === 'back' || kindOf(s) === 'saved') { const at = m.places?.[String(s.holds)] ?? s.holds; return wide(typeof at === 'string' && /^0x/.test(at) ? parseInt(at, 16) : 0, s.size); }
  if (typeof s.holds === 'string') { const b = [...bytesOf(s.holds).bytes].slice(0, s.size); return [...b, ...Array(s.size - b.length).fill(0)]; }
  return Array(s.size).fill(0);
}
/** The bytes that reach memory, the closing zero included. */
export function written(c: Copy, bytes: readonly number[]): number[] {
  const end = c.how === 'line' ? bytes.indexOf(10) : c.how === 'text' ? bytes.indexOf(0) : -1;
  const b = end < 0 ? [...bytes] : bytes.slice(0, end);
  if (c.how === 'raw') return c.most === undefined ? b : b.slice(0, c.most);
  return [...(c.most === undefined ? b : b.slice(0, Math.max(0, c.most - 1))), 0];
}
export interface Filled {
  slots: { slot: Slot; bytes: number[]; was: number[]; /** Which of its bytes were written. */ hit: boolean[] }[];
  /** Bytes that went on beyond everything shown. */ beyond: number;
  /** Guards that don't hold their value any more. */ broken: string[];
  /** Where the function goes back to now, or null if there's no such slot here. */ back: { at: string; place: string | null; changed: boolean } | null;
}
export function fill(m: Memory, bytes: readonly number[]): Filled {
  const w = written(m.copy, bytes);
  let at = 0; const from = (() => { let n = 0; for (const s of m.stack) { if (s.name === m.copy.into) return n; n += s.size; } throw new Error(`there’s no ${m.copy.into}`); })();
  const slots = m.stack.map((slot) => {
    const was = before(m, slot), hit = was.map((_, i) => { const k = at + i - from; return k >= 0 && k < w.length; });
    const b = was.map((x, i) => (hit[i] ? w[at + i - from]! : x));
    at += slot.size;
    return { slot, bytes: b, was, hit };
  });
  const b = slots.find((s) => kindOf(s.slot) === 'back');
  const addr = b && `0x${hex(numberOf(b.bytes))}`;
  return {
    slots, beyond: Math.max(0, from + w.length - at),
    broken: slots.filter((s) => kindOf(s.slot) === 'guard' && s.bytes.some((x, i) => x !== s.was[i])).map((s) => s.slot.name),
    back: b ? { at: addr!, place: Object.entries(m.places ?? {}).find(([, a]) => parseInt(a, 16) === parseInt(addr!, 16))?.[0] ?? null, changed: b.bytes.some((x, i) => x !== b.was[i]) } : null,
  };
}
/** What the program does with it, in a sentence or two of lesson markup. */
export function tale(m: Memory, f: Filled): string {
  const hit = f.slots.filter((s) => s.slot.name !== m.copy.into && s.bytes.some((x, i) => x !== s.was[i]) && kindOf(s.slot) !== 'back' && kindOf(s.slot) !== 'guard');
  const changed = hit.length ? `The text runs over ${hit.map((s) => `\`${s.slot.name}\``).join(' and ')}. ` : '';
  if (f.broken.length) return `${changed}The guard is no longer what it was. The program notices before it returns and stops itself.`;
  if (f.back?.changed) return `${changed}${f.back.place ? `When the function is done, it “returns” to \`${f.back.place}\`.` : `When the function is done, it “returns” to \`${f.back.at}\`. There’s nothing useful there, so the program crashes.`}`;
  return changed || (f.beyond ? 'The text runs on beyond what’s shown here.' : `It all fits into \`${m.copy.into}\`.`);
}
export function memoryErrors(m: Memory): string[] {
  const e: string[] = [];
  if (!Array.isArray(m.stack) || !m.stack.length) return ['needs a stack'];
  if (!m.stack.some((s) => s.name === m.copy?.into)) e.push('copy.into isn’t one of the variables');
  if (!['line', 'text', 'raw'].includes(m.copy?.how)) e.push('copy.how must be line, text or raw');
  if (new Set(m.stack.map((s) => s.name)).size !== m.stack.length) e.push('two variables have the same name');
  for (const s of m.stack) {
    if (!(s.size > 0 && s.size <= 64)) e.push(`${s.name}: a strange size`);
    if (kindOf(s) !== 'text' && s.size !== 4) e.push(`${s.name}: numbers and addresses take 4 bytes`);
    if (typeof s.holds === 'string' && kindOf(s) === 'text' && bytesOf(s.holds).bytes.length > s.size) e.push(`${s.name}: its text doesn’t fit`);
    if (kindOf(s) === 'back' && !m.places?.[String(s.holds)]) e.push(`${s.name}: it should hold the name of a place`);
  }
  for (const [n, a] of Object.entries(m.places ?? {})) if (!/^0x[0-9a-f]{8}$/.test(a)) e.push(`${n} needs an address like 0x08049196`);
  return e;
}
export function reached(f: Filled, w: Want): boolean {
  if ('back' in w) return f.back?.place === w.back && !f.broken.length;
  const s = f.slots.find((x) => x.slot.name === w.slot);
  if (!s) return false;
  if (typeof w.is === 'string') { const end = s.bytes.indexOf(0); return new TextDecoder().decode(new Uint8Array(end < 0 ? s.bytes : s.bytes.slice(0, end))) === w.is; }
  const n = numberOf(s.bytes);
  return w.is !== undefined ? n === w.is : n !== (w.not ?? 0);
}
