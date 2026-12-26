import { useMemo, useState } from 'react';
import type { BitField, BitsAs, TwigGiven } from '../../engine/types';
import { BitRow, Readings } from './BitRow';
import { ChipPlayground, LiveChip, readChip } from './ChipPlayground';
import { Given, TwigPlayground } from './TwigBoard';

/** A chip in a lesson: its lines, and a drawing with inputs to switch. */
export function LessonChip({ chip, set }: { chip: string[]; set?: Record<string, number> }) {
  const [open, setOpen] = useState(false);
  const source = chip.join('\n');
  const read = useMemo(() => readChip(source), [source]);
  if (open) return <><ChipPlayground source={source} set={set} /><button type="button" className="link small" onClick={() => setOpen(false)}>Back to the example</button></>;
  return (
    <>
      <ChipCode text={source} />
      {'circuit' in read && <LiveChip circuit={read.circuit} set={set} more={<button type="button" className="link small" onClick={() => setOpen(true)}>Change it</button>} />}
    </>
  );
}

const PIECE = /(#.*$|\bchip\b|\bfor\b|\bin\b(?= \S+\.\.)|\b[A-Z][A-Za-z0-9]*(?=\())/gm;
/** Chip lines with the names of parts in colour. */
export function ChipCode({ text }: { text: string }) {
  return <pre className="commands source">{text.split(PIECE).map((p, i) => (i % 2 ? <span key={i} className={p.startsWith('#') ? 'c-note' : /^[A-Z]/.test(p) ? 'c-var' : 'c-def'}>{p}</span> : p))}</pre>;
}
/** A program for Twig with its instructions and labels in colour. */
export function TwigCode({ text }: { text: string }) {
  return <pre className="commands source">{text.split(/(#(?!').*$|^\s*\w+:|\b(?:add|sub|and|or|xor|copy|right|less|addi|load|store|set|high|jz|jnz|jump)\b)/gm).map((p, i) => (i % 2 ? <span key={i} className={p.startsWith('#') ? 'c-note' : p.endsWith(':') ? 'c-var' : 'c-def'}>{p}</span> : p))}</pre>;
}

export function LessonTwig({ twig, given, show }: { twig: string[]; given?: TwigGiven; show?: string[] }) {
  return <TwigPlayground text={twig.join('\n')} given={given} show={show} />;
}
export { Given };

export function LessonBits({ bits, width, as = ['plain'], fields }: { bits: number; width: number; as?: BitsAs[]; fields?: BitField[] }) {
  const [value, setValue] = useState(bits);
  return (
    <div className="bits-play">
      <BitRow value={value} width={width} fields={fields} worth={width <= 8 && !fields} onChange={setValue} />
      <Readings value={value} width={width} as={as} />
      {value !== bits && <button type="button" className="link small" onClick={() => setValue(bits)}>Put it back</button>}
    </div>
  );
}
