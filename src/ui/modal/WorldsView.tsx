import { useMemo, useState } from 'react';
import { picture } from '../../automata/layout';
import type { Machine } from '../../automata/machine';
import { LAWS_OF, readArrows, writeArrows, type System, type WorldsDef } from '../../modal/worlds';

/** One line for each two worlds that are joined: with a tip at both ends, or none where arrows always go both ways. */
function lines(def: WorldsDef): { from: string; to: string; label: string; both: boolean }[] {
  const worlds = Object.keys(def.worlds);
  const kinds = typeof def.arrows === 'object' ? Object.entries(def.arrows) : [['', def.arrows ?? ''] as const];
  const even = !!def.closed && LAWS_OF[def.closed].includes('symmetric');
  return kinds.flatMap(([label, text]) => {
    const r = readArrows(text, worlds);
    const out: { from: string; to: string; label: string; both: boolean }[] = [];
    r.forEach((row, i) => row.forEach((on, j) => {
      const back = i !== j && r[j]![i]!;
      const add = (both: boolean) => out.push({ from: worlds[i]!, to: worlds[j]!, label, both });
      if (even) { if (i < j && (on || back)) add(true); } else if (on && back && kinds.length === 1) { if (i < j) add(true); } else if (on) add(false);
    }));
    return out;
  });
}

/** What's understood but not drawn. */
export function taken(def: WorldsDef): string | null {
  const many = typeof def.arrows === 'object';
  if (def.grows) return 'What’s true at one point stays true at every point that can be reached along the arrows. Each point also reaches itself.';
  const s: Partial<Record<System, string>> = {
    D: 'A world without an arrow is taken to see itself.', T: 'Every world also sees itself.', B: 'Every world also sees itself, and the lines go both ways.',
    K4: 'What can be reached along several arrows is seen too.', S4: 'Every world also sees itself, and whatever can be reached along several arrows.',
    S5: many ? 'A line with a letter joins two worlds that this person can’t tell apart. Lines go on: what’s joined through others is joined too, and each world with itself.' : 'Joined worlds see each other. Lines go on: what’s joined through others is joined too, and each world with itself.',
    KD45: 'What can be reached along several arrows is seen too.',
  };
  return (def.closed && s[def.closed]) ?? null;
}

const letters = (def: WorldsDef, w: string) => (def.worlds[w] ?? '').split(/\s+/).filter(Boolean);
const hasFacts = (def: WorldsDef) => Object.values(def.worlds).some((s) => s.includes('('));

interface Props {
  def: WorldsDef;
  /** Worlds lit up: where something is true. */
  on?: readonly string[];
  onWorld?: (w: string) => void;
  mark?: (w: string) => string;
}

/** Worlds as circles: the name on top, and below it the letters that are true there. */
export function WorldsView({ def, on = [], onWorld, mark }: Props) {
  const facts = hasFacts(def);
  const p = useMemo(() => {
    const ls = lines(def);
    const m: Machine = { states: Object.keys(def.worlds), start: Object.keys(def.worlds)[0]!, accept: new Set(), arrows: ls.map((l) => ({ from: l.from, to: l.to, read: l.label, line: 0 })) };
    const wide = Math.max(0, ...Object.keys(def.worlds).map((w) => (facts ? 0 : letters(def, w).join(' ').length)));
    const pic = picture(m, (i) => ls[i]!.label, facts ? 20 : Math.max(23, wide * 4.1 + 9));
    // The arrow that shows where a machine starts isn't there, so its room isn't needed.
    const left = Math.min(...pic.spots.map((s) => s.x - s.r), ...pic.lines.map((l) => l.x - 8)) - 6;
    return { ...pic, left: Math.max(0, left), both: pic.lines.map((l) => ls[l.arrows[0]!]!.both) };
  }, [def, facts]);
  const even = !!def.closed && LAWS_OF[def.closed].includes('symmetric');
  const width = p.width - p.left;
  return (
    <>
      <div className="chip-scroll">
        <svg className="machine-svg worlds" style={{ width, minWidth: Math.round(width * 0.75) }} viewBox={`${p.left} 0 ${width} ${p.height}`} role="group" aria-label="The worlds" data-testid="worlds">
          <defs><marker id="wtip" className="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 Z" /></marker></defs>
          {p.lines.map((l, i) => <path key={i} className="arrow" d={l.d} markerEnd={even ? undefined : 'url(#wtip)'} markerStart={!even && p.both[i] ? 'url(#wtip)' : undefined} />)}
          {p.lines.map((l, i) => l.labels.some(Boolean) && <text key={i} x={l.x} y={l.y + 4.5}>{l.labels.join(', ')}</text>)}
          {p.spots.map((s) => {
            const here = letters(def, s.name);
            const lit = on.includes(s.name);
            const tap = onWorld && { role: 'button', tabIndex: 0, onClick: () => onWorld(s.name), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onWorld(s.name); } } };
            return (
              <g key={s.name} className={`state${lit ? ' on' : ''} ${mark?.(s.name) ?? ''}${onWorld ? ' tap' : ''}`} transform={`translate(${s.x} ${s.y})`} data-world={s.name} aria-pressed={onWorld ? lit : undefined} aria-label={`World ${s.name}${facts ? '' : here.length ? `: ${here.join(', ')}` : ': no letter is true'}`} {...tap}>
                <circle r={s.r} />
                <text className="name" y={facts ? 5 : -6}>{s.name}</text>
                {!facts && <text className="true" y={13}>{here.join(' ') || '–'}</text>}
                {onWorld && <circle className="touch" r={s.r + 9} />}
              </g>
            );
          })}
        </svg>
      </div>
      {facts && <ul className="model-lines">{Object.keys(def.worlds).map((w) => <li key={w}>{w}: {letters(def, w).map((f) => f.replace(/,/g, ', ')).join('; ') || 'nothing'}{typeof def.things === 'object' ? ` (there: ${def.things[w] || 'nobody'})` : ''}</li>)}</ul>}
      {typeof def.things === 'string' && <p className="muted small">Things: {def.things.split(/\s+/).join(', ')}.</p>}
      {def.names && <p className="muted small">{Object.entries(def.names).map(([n, who]) => `${n}: ${typeof who === 'string' ? who : Object.entries(who).map(([w, x]) => `${x} at ${w}`).join(', ')}`).join('; ')}.</p>}
      {def.key && <p className="muted small">{Object.entries(def.key).map(([k, v]) => `${k}: ${v}`).join('; ')}.</p>}
      {taken(def) && <p className="muted small">{taken(def)}</p>}
    </>
  );
}

/** The worlds around one of them, the nearest in the inner ring. Tapping another world puts that one in the middle. */
export function NearView({ def, on = [], onWorld, mark }: Props) {
  const worlds = Object.keys(def.worlds);
  const [mid, setMid] = useState(worlds[0]!);
  const groups = (def.near?.[mid] ?? []).map((g) => g.split(/\s+/).filter(Boolean));
  const gone = worlds.filter((w) => w !== mid && !groups.flat().includes(w));
  const R = 24;
  const step = 58;
  const size = 2 * (groups.length * step + R + 6);
  const spots = [{ w: mid, x: 0, y: 0 }, ...groups.flatMap((g, i) => g.map((w, k) => { const a = (k / g.length) * 2 * Math.PI + i * 1.9 - 0.6; return { w, x: (i + 1) * step * Math.cos(a), y: (i + 1) * step * Math.sin(a) }; }))];
  const press = (w: string) => (onWorld ? onWorld(w) : setMid(w));
  return (
    <>
      <div className="chip-scroll">
        <svg className="machine-svg worlds near" style={{ width: size }} viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} role="group" aria-label={`The worlds around ${mid}`} data-testid="worlds">
          {groups.map((_, i) => <circle key={i} className="ring" r={(i + 1) * step} />)}
          {spots.map(({ w, x, y }) => (
            <g key={w} className={`state tap${on.includes(w) ? ' on' : ''} ${mark?.(w) ?? ''}`} transform={`translate(${x} ${y})`} role="button" tabIndex={0} data-world={w} aria-label={`World ${w}: ${letters(def, w).join(', ') || 'no letter is true'}`} onClick={() => press(w)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(w); } }}>
              <circle r={R} />
              <text className="name" y={-6}>{w}</text>
              <text className="true" y={13} style={letters(def, w).length > 3 ? { fontSize: 12 } : undefined}>{letters(def, w).join(letters(def, w).length > 3 ? '' : ' ') || '–'}</text>
            </g>
          ))}
        </svg>
      </div>
      <div className="mid-pick" role="group" aria-label="The world in the middle"><span className="muted small">Seen from</span>{worlds.map((w) => <button key={w} type="button" className={`pill${w === mid ? ' on' : ''}`} aria-pressed={w === mid} onClick={() => setMid(w)}>{w}</button>)}</div>
      {gone.length > 0 && <p className="muted small">Out of reach from {mid}: {gone.join(', ')}.</p>}
      {def.key && <p className="muted small">{Object.entries(def.key).map(([k, v]) => `${k}: ${v}`).join('; ')}.</p>}
    </>
  );
}

export const AnyWorlds = (p: Props) => (p.def.near ? <NearView {...p} /> : <WorldsView {...p} />);

/** Changing a model with one kind of arrow: which letters are true at a world, and what it sees. */
export function WorldsEditor({ def, onChange, letters: all, most = 4, disabled }: { def: WorldsDef; onChange: (d: WorldsDef) => void; letters: readonly string[]; most?: number; disabled?: boolean }) {
  const worlds = Object.keys(def.worlds);
  const r = readArrows(typeof def.arrows === 'string' ? def.arrows : '', worlds);
  const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x].sort());
  const setArrow = (i: number, j: number) => onChange({ ...def, arrows: writeArrows(r.map((row, a) => row.map((on, b) => (a === i && b === j ? !on : on))), worlds) });
  const drop = (w: string) => { const { [w]: _, ...rest } = def.worlds; void _; onChange({ ...def, worlds: rest, arrows: writeArrows(r, worlds).split(' ').filter((a) => a && !a.split('>').includes(w)).join(' ') }); };
  const next = [1, 2, 3, 4, 5, 6].map(String).find((n) => !worlds.includes(n));
  const look = def.grows ? 'leads to' : 'sees';
  return (
    <div className="worlds-editor" data-testid="worlds-editor">
      {worlds.map((w, i) => (
        <div key={w} className="world-row" role="group" aria-label={`World ${w}`}>
          <span className="who">{w}</span>
          <span className="part">{all.map((l) => { const on = letters(def, w).includes(l); return <button key={l} type="button" disabled={disabled} className={`pill${on ? ' on' : ''}`} aria-pressed={on} aria-label={`${l} at ${w}`} onClick={() => onChange({ ...def, worlds: { ...def.worlds, [w]: flip(letters(def, w), l).join(' ') } })}>{l}</button>; })}</span>
          <span className="muted small">{look}</span>
          <span className="part">{worlds.map((v, j) => <button key={v} type="button" disabled={disabled} className={`pill${r[i]![j] ? ' on' : ''}`} aria-pressed={r[i]![j]} aria-label={`${w} ${look} ${v}`} onClick={() => setArrow(i, j)}>{v}</button>)}</span>
          {i > 0 && !disabled && <button type="button" className="link small" aria-label={`Take world ${w} away`} onClick={() => drop(w)}>×</button>}
        </div>
      ))}
      {!disabled && worlds.length < most && next && <button type="button" className="small-button" onClick={() => onChange({ ...def, worlds: { ...def.worlds, [next]: '' } })}>Add a world</button>}
    </div>
  );
}
