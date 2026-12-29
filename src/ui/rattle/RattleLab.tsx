import { USUAL } from '../../antt/usual';
import type { Crate } from '../../engine/types';
import { AnttPanel } from '../hol/AnttPanel';
import { CodeEditor } from '../prolog/CodeEditor';
import { Runner } from './Runner';

type Side = 'proofs' | 'program';
export interface RattleDraft { side: Side; antt: string; program: string; rust: boolean; auto: boolean; specs: string; invariants: string; proofs: string }
const START: RattleDraft = {
  side: 'proofs',
  antt: `-- What a function max(a, b) promises.
abbrev Max : ℕ → ℕ → ℕ → Type 0
Max a b result = (a ≤ result) × (b ≤ result) × ((result ≡ a) ⊎ (result ≡ b))

-- if a < b { b } else { a } keeps it.
keeps : (a b : ℕ) → Max a b (cond (ltb a b) b a)
keeps a b = grind`,
  program: `#[total]
fn max(a: u32, b: u32) -> u32
    ensures { (a ≤ result) × (b ≤ result) }
{
    if a < b { b } else { a }
}

#[unconfined]
fn main() {
    println!("{}", max(4, 9));
}`,
  rust: false, auto: true, specs: '', invariants: '', proofs: '',
};
const SIDES: [Side, string][] = [['proofs', 'Contracts and proofs'], ['program', 'A program']];
const FILES = [['specs', 'Specs'], ['invariants', 'Loop invariants'], ['proofs', 'Proofs']] as const;

/** The Lab's side for Course 15: contracts proved here, and whole programs for the runner. */
export function RattleLab({ value, onChange }: { value: RattleDraft | null; onChange: (d: RattleDraft) => void }) {
  const d = value ?? START;
  const set = (patch: Partial<RattleDraft>) => onChange({ ...d, ...patch });
  const lines = (s: string) => (s.trim() ? s.replace(/\s+$/, '').split('\n') : undefined);
  const crate: Crate = { program: d.program.split('\n'), ...(d.rust && { rust: true }), ...(d.auto && { auto: true }), ...Object.fromEntries(FILES.flatMap(([k]) => (lines(d[k]) ? [[k, lines(d[k])]] : []))) };
  return (
    <section className="panel" aria-label="Rattle">
      <div className="tabs" role="tablist" aria-label="Parts">{SIDES.map(([s, n]) => <button key={s} type="button" role="tab" aria-selected={d.side === s} className={d.side === s ? 'on' : ''} onClick={() => set({ side: s })}>{n}</button>)}</div>
      {d.side === 'proofs' && (
        <>
          <p className="muted small">Write contracts, invariants and proofs in AnTT, as Rattle does. It’s checked here, on your device. <code>omega</code> settles sums and comparisons, <code>grind</code> searches further, and both show numbers when a statement is false.</p>
          <AnttPanel given={USUAL} fold value={d.antt} onChange={(antt) => set({ antt })} />
        </>
      )}
      {d.side === 'program' && (
        <>
          <CodeEditor lang="rattle" label="Your Rattle" testId="rattle-input" value={d.program} onChange={(program) => set({ program })} minRows={8} />
          <label className="check-row"><input type="checkbox" checked={d.rust} onChange={(e) => set({ rust: e.target.checked })} /> It’s in the Rust dialect: nothing has to be proved</label>
          {!d.rust && <label className="check-row"><input type="checkbox" checked={d.auto} onChange={(e) => set({ auto: e.target.checked })} /> Let Rattle look for the proofs itself</label>}
          {!d.rust && (
            <details className="change">
              <summary>Its AnTT files</summary>
              {FILES.map(([k, name]) => <CodeEditor key={k} lang="antt" label={name} testId={`rattle-${k}`} value={d[k]} onChange={(v) => set({ [k]: v })} minRows={2} />)}
            </details>
          )}
          <Runner crate={crate} disabled={!d.program.trim()} />
        </>
      )}
    </section>
  );
}
