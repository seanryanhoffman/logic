import { headOf, LIBRARY, sourceOf } from '../../chips/library';
import { OPS, USAGE } from '../../chips/twig';
import { ChipPlayground } from './ChipPlayground';
import { PROGRAMS } from './programs';
import { TwigPlayground } from './TwigBoard';

export interface ComputerDraft { what: 'chips' | 'twig'; chip: string; chips: Record<string, string>; program: string; programs: Record<string, string> }
const NO_DRAFT: ComputerDraft = { what: 'twig', chip: 'Xor', chips: {}, program: PROGRAMS[0]!.name, programs: {} };
const EMPTY = 'chip Mine(a, b) -> out\n  out = Nand(a, b)';

/** Chips to build and look into, and Twig, the computer that's made of them. */
export function ComputerLab({ value: draft, onChange }: { value: ComputerDraft | null; onChange: (v: ComputerDraft) => void }) {
  const v = draft ?? NO_DRAFT;
  return (
    <section className="panel" aria-label="Computer">
      <div className="tabs" role="tablist" aria-label="What to work on">
        <button type="button" role="tab" aria-selected={v.what === 'twig'} className={v.what === 'twig' ? 'on' : ''} onClick={() => onChange({ ...v, what: 'twig' })}>Programs</button>
        <button type="button" role="tab" aria-selected={v.what === 'chips'} className={v.what === 'chips' ? 'on' : ''} onClick={() => onChange({ ...v, what: 'chips' })}>Chips</button>
      </div>
      {v.what === 'chips' ? (
        <>
          <p className="muted small">Every chip here is made of NAND gates and flip-flops in the end. Pick one from the course to look inside or change it, or begin your own.</p>
          <label className="logic-input"><span>Start from</span>
            <select data-testid="chip-pick" value={v.chip} onChange={(e) => onChange({ ...v, chip: e.target.value })}>
              <option value="">Your own</option>
              {[...LIBRARY.keys()].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <ChipPlayground key={v.chip} source={v.chips[v.chip] ?? (v.chip ? sourceOf(v.chip) : EMPTY)} onSource={(s) => onChange({ ...v, chips: { ...v.chips, [v.chip]: s } })} />
          <details className="small"><summary>All the chips</summary><ul className="chip-list">{['Nand', 'Dff', ...LIBRARY.keys(), 'Ram', 'Rom'].map((n) => <li key={n}><code>{headOf(n)}</code></li>)}</ul></details>
        </>
      ) : (
        <>
          <p className="muted small">Twig is the small computer of the course “How computers work”: eight registers, sixteen instructions, and a screen of 16 by 16 dots.</p>
          <label className="logic-input"><span>Start from</span>
            <select data-testid="program-pick" value={v.program} onChange={(e) => onChange({ ...v, program: e.target.value })}>
              {PROGRAMS.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
            </select>
          </label>
          <TwigPlayground key={v.program} lab text={v.programs[v.program] ?? PROGRAMS.find((p) => p.name === v.program)!.text} onText={(s) => onChange({ ...v, programs: { ...v.programs, [v.program]: s } })} />
          <details className="small"><summary>The sixteen instructions</summary><ul className="chip-list">{OPS.map((o) => <li key={o}><code>{USAGE[o]}</code></li>)}</ul><p><code>r0</code> is always 0. The rows of the screen are the addresses -32 to -17. Storing at -2 writes a character, and loading from -1 gives the key that’s held down.</p></details>
        </>
      )}
    </section>
  );
}
