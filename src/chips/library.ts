import text from './library.txt?raw';
import { parseChips, type Chip, type Library } from './hdl';

/** Every chip of the course, by name, in the order in which they're built. */
export const LIBRARY: Library = new Map(parseChips(text).map((c) => [c.name, c]));

/** The lines of a library chip, as they'd be typed. */
export function sourceOf(name: string): string {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => l.startsWith(`chip ${name}(`));
  if (at < 0) return '';
  let end = at + 1;
  while (end < lines.length && lines[end]!.startsWith(' ')) end++;
  return lines.slice(at, end).join('\n');
}

const head = (c: Pick<Chip, 'name' | 'ins' | 'outs'>) => {
  const p = (x: { name: string; width: number }) => (x.width > 1 ? `${x.name}[${x.width}]` : x.name);
  return `${c.name}(${c.ins.map(p).join(', ')}) -> ${c.outs.map(p).join(', ')}`;
};
const GIVEN: Record<string, string> = {
  Nand: 'Nand(a, b) -> out', Dff: 'Dff(in) -> out', Ram: 'Ram(in[16], load, address[16]) -> out[16]', Rom: 'Rom(address[16]) -> out[16]',
};
/** How a chip is used: its name, inputs and outputs. */
export const headOf = (name: string): string => GIVEN[name] ?? (LIBRARY.has(name) ? head(LIBRARY.get(name)!) : name);

/** The library cut down to the chips a card allows. What those are made of is still there for the building, but can't be named. */
export const known = (name: string): boolean => name in GIVEN || LIBRARY.has(name);
