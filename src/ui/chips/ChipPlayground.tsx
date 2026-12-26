import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ChipError, make, type Circuit } from '../../chips/hdl';
import { LIBRARY } from '../../chips/library';
import { bitsOf } from '../../chips/bits';
import { layout } from '../../chips/layout';
import { trials } from '../../chips/judge';
import { assemble, disassemble } from '../../chips/twig';
import { CodeEditor } from '../prolog/CodeEditor';
import { DataTable } from '../sql/Table';
import { Rich } from '../study/Rich';
import { Drawing } from './Drawing';

const gates = (n: number) => `${n.toLocaleString('en')} NAND ${n === 1 ? 'gate' : 'gates'}`;
export const sizeOf = (c: Circuit): string =>
  `${[c.nands ? `${gates(c.nands)}${c.nands > 1 ? `, at most ${c.depth} one after another` : ''}` : c.dffs ? '' : 'No gates, only wires', c.dffs ? `${c.dffs} ${c.dffs === 1 ? 'flip-flop' : 'flip-flops'}` : ''].filter(Boolean).join(', ')}.`;

const isInstruction = (p: { name: string; width: number }) => p.name === 'ins' && p.width === 16;

/** A number for a bundle of wires. Below zero is fine, and an instruction can be typed as one. */
function Bundle({ name, width, value, onValue }: { name: string; width: number; value: number; onValue: (v: number) => void }) {
  const code = isInstruction({ name, width });
  const [text, setText] = useState(code && value ? disassemble(value) : String(value));
  const read = (s: string): number | null => {
    const t = s.trim();
    if (/^-?\d+$/.test(t)) { const n = Number(t); return n < 2 ** width && n >= -(2 ** (width - 1)) ? (n + 2 ** width) % 2 ** width : null; }
    if (!code) return null;
    const a = assemble(t);
    return a.errors.length || a.words.length !== 1 ? null : a.words[0]!;
  };
  const bad = read(text) === null;
  return (
    <label className={code ? 'wide' : undefined}><span>{name}</span>
      <input inputMode={code ? undefined : 'numeric'} className="source" value={text} aria-invalid={bad} aria-label={code ? `${name}, an instruction` : `${name}, a number from 0 to ${2 ** width - 1}`} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => { setText(e.target.value); const v = read(e.target.value); if (v !== null) onValue(v); }} />
      {!code && value >= 2 ** (width - 1) && width === 16 && !text.trim().startsWith('-') && <small className="muted">or {value - 65536}</small>}
    </label>
  );
}

/** A chip to play with: switch its inputs, let the clock tick, look at every case. */
export function LiveChip({ circuit: c, set, size = true, more }: { circuit: Circuit; set?: Record<string, number>; size?: boolean; more?: ReactNode }) {
  const [ins, setIns] = useState<Record<string, number>>(() => Object.fromEntries(c.ins.map((p) => [p.name, set?.[p.name] ?? 0])));
  const [past, setPast] = useState<{ ins: Record<string, number>; outs: Record<string, number> }[]>([]);
  const [all, setAll] = useState(false);
  const ready = useRef<Circuit | null>(null);
  if (ready.current !== c) { ready.current = c; c.reset(); }
  for (const p of c.ins) c.set(p.name, ins[p.name]!);
  c.settle();
  const change = (name: string, v: number) => setIns((s) => ({ ...s, [name]: v }));
  const tick = () => {
    const outs = Object.fromEntries(c.outs.map((o) => [o.name, c.out(o.name)]));
    c.tick();
    setPast((x) => [...x, { ins, outs }]);
  };
  const reset = () => { c.reset(); setPast([]); };
  const bits = c.ins.reduce((n, p) => n + p.width, 0);
  const cases = useMemo(() => {
    if (!all) return null;
    const other = c.copy();
    return trials(other, [], false).slice(0, 2 ** bits).map((t) => { for (const [n, v] of Object.entries(t)) other.set(n, v); other.settle(); return [...c.ins.map((p) => bitsOf(t[p.name]!, p.width)), ...c.outs.map((o) => bitsOf(other.out(o.name), o.width))]; }).sort((a, b) => (a.slice(0, c.ins.length).join('') < b.slice(0, c.ins.length).join('') ? -1 : 1));
  }, [all, c, bits]);
  const wide = c.ins.filter((p) => p.width > 1);
  // Where the outputs may be out of sight, or are numbers, they're written below as well.
  const say = useMemo(() => c.outs.some((p) => p.width > 1) || c.parts.length > 60 || layout(c).width > 350, [c]);
  return (
    <div className="live-chip" data-testid="live-chip">
      {c.parts.length > 60 ? <p className="muted small">With {c.parts.length} parts it’s too big to draw.</p> : <Drawing circuit={c} onSwitch={(n) => change(n, ins[n] ? 0 : 1)} />}
      {wide.length > 0 && (
        <div className="chip-inputs">
          {wide.map((p) => <Bundle key={p.name} name={p.name} width={p.width} value={ins[p.name]!} onValue={(v) => change(p.name, v)} />)}
        </div>
      )}
      {say && <p className="chip-outs" data-testid="chip-outs">{c.outs.map((p) => <span key={p.name}>{p.name} <b>{isInstruction(p) ? disassemble(c.out(p.name)) : c.out(p.name)}</b></span>)}</p>}
      <div className="actions tight">
        {c.remembers && <button type="button" onClick={tick}>Tick</button>}
        {c.remembers && past.length > 0 && <button type="button" className="link" onClick={reset}>Start again</button>}
        {!c.remembers && bits <= 4 && <button type="button" className="link small" onClick={() => setAll(!all)}>{all ? 'Hide the table' : 'Every case'}</button>}
        {more}
      </div>
      {past.length > 0 && <DataTable label="The ticks so far" most={99} table={{ columns: ['tick', ...c.ins.map((p) => p.name), ...c.outs.map((p) => p.name)], rows: past.map((x, i) => [i + 1, ...c.ins.map((p) => (isInstruction(p) ? disassemble(x.ins[p.name]!) : x.ins[p.name]!)), ...c.outs.map((p) => x.outs[p.name]!)]).slice(-8) }} />}
      {cases && <DataTable label="Every case" most={99} table={{ columns: [...c.ins, ...c.outs].map((p) => p.name), rows: cases }} />}
      {size && <p className="muted small" data-testid="chip-size">{sizeOf(c)}</p>}
    </div>
  );
}
export function readChip(source: string): { circuit: Circuit } | { error: string; line: number } {
  try {
    return { circuit: make(source, LIBRARY) };
  } catch (e) {
    if (e instanceof ChipError) return { error: e.message, line: e.line };
    throw e;
  }
}

export function ChipNote({ error, line, source }: { error: string; line?: number; source: string }) {
  const text = line ? source.split('\n')[line - 1]?.trim() : '';
  return (
    <div className="pl-notes" data-testid="program-notes">
      {text && <p className="small"><strong>Line {line}. </strong><code className="source">{text}</code></p>}
      <p><Rich text={error} /></p>
    </div>
  );
}

/** A chip to write, drawn as it's typed. */
export function ChipPlayground({ source: first, onSource, set }: { source: string; onSource?: (s: string) => void; set?: Record<string, number> }) {
  const [source, setSource] = useState(first);
  const read = useMemo(() => readChip(source), [source]);
  return (
    <div className="playground">
      <CodeEditor lang="chip" label="Chip" testId="chip-input" value={source} onChange={(s) => { setSource(s); onSource?.(s); }} />
      {'error' in read ? <ChipNote error={read.error} line={read.line} source={source} /> : <LiveChip key={source} circuit={read.circuit} set={set} />}
    </div>
  );
}
