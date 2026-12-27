import { useEffect, useRef, useState } from 'react';
import type { Tongue } from '../../logic/parse';
import { print } from '../../logic/print';
import { ALL_RULES, checkProof, type Problem, type ProofLineInput, type ProofResult } from '../../logic/proof';
import { LogicInput, modeFor, type Mode } from './keyboard';

interface Props {
  lines: ProofLineInput[];
  onChange: (lines: ProofLineInput[]) => void;
  problem?: Problem;
  allowed?: readonly string[];
  /** Called with each check's result. */
  onCheck?: (result: ProofResult) => void;
  /** The language of the lines: arithmetic, or □ and ◇ (then strict subproofs are offered too). */
  tongue?: Tongue;
  /** Read-only once the proof is done. */
  locked?: boolean;
  /** Another language, with a checker of its own. `goal`: what's to be proved, as it's written. */
  speech?: { check: (lines: ProofLineInput[]) => ProofResult; formula: Mode; rule: Mode; goal?: string };
}

/** A line-by-line Fitch proof editor, built for a phone first. */
export function ProofEditor({ lines, onChange, problem, allowed = ALL_RULES, onCheck, tongue = false, locked, speech }: Props) {
  const [focus, setFocus] = useState(0);
  const [checked, setChecked] = useState<{ lines: ProofLineInput[]; result: ProofResult } | null>(null);
  const formulaRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [pendingFocus, setPendingFocus] = useState<number | null>(null);
  const result = checked && checked.lines === lines ? checked.result : null;

  useEffect(() => {
    if (pendingFocus === null) return;
    formulaRefs.current[pendingFocus]?.focus();
    setPendingFocus(null);
  }, [pendingFocus, lines]);

  const update = (i: number, patch: Partial<ProofLineInput>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const insertAfter = (i: number, line: ProofLineInput) => {
    onChange([...lines.slice(0, i + 1), line, ...lines.slice(i + 1)]);
    setFocus(i + 1);
    setPendingFocus(i + 1);
  };
  // Which lines start a subproof or end the premises, to draw the Fitch bar under them.
  const lastPremise = lines.reduce((acc, l, i) => (/^\s*pr\b/i.test(l.rule) ? i : acc), -1);
  // New lines go after the current line, but never in among the premises.
  const at = Math.max(Math.min(focus, lines.length - 1), lastPremise);
  const cur = lines[at];

  return (
    <div className="proof">
      <ol className="proof-lines" aria-label="Proof lines">
        {lines.map((l, i) => {
          const r = result?.lines[i];
          const hyp = /^\s*as\b/i.test(l.rule) || i === lastPremise;
          return (
            <li key={i} className={`proof-line${i === at ? ' current' : ''}${r ? (r.ok ? ' good' : ' bad') : ''}`} data-testid={`proof-line-${i + 1}`}>
              <div className="proof-row">
                <span className="num">{i + 1}</span>
                <span className="bars" aria-hidden="true">
                  {Array.from({ length: l.depth + 1 }, (_, k) => <span key={k} className="bar" />)}
                </span>
                <LogicInput
                  className={`formula${hyp ? ' hyp' : ''}`}
                  mode={speech?.formula ?? modeFor(tongue)}
                  label={`Line ${i + 1} formula`}
                  value={l.formula}
                  onChange={(v) => update(i, { formula: v })}
                  onFocus={() => setFocus(i)}
                  inputRef={(el) => { formulaRefs.current[i] = el; }}
                />
                <LogicInput
                  className="rule"
                  mode={speech?.rule ?? (tongue === 'modal' ? 'boxrule' : 'rule')}
                  label={`Line ${i + 1} rule`}
                  placeholder="rule"
                  value={l.rule}
                  onChange={(v) => update(i, { rule: v })}
                  onFocus={() => setFocus(i)}
                />
                {r && <span className="mark" aria-label={r.ok ? 'correct' : 'mistake'}>{r.ok ? '✓' : '✗'}</span>}
              </div>
              {r && r.messages.length > 0 && (
                <ul className="line-messages">
                  {r.messages.map((m, k) => <li key={k}>{m}</li>)}
                </ul>
              )}
            </li>
          );
        })}
      </ol>

      {!locked && <>
      <div className="proof-tools" role="group" aria-label={`Edit around line ${at + 1}`}>
        <button type="button" onClick={() => insertAfter(at, { depth: cur.depth, formula: '', rule: '' })}>+ Line</button>
        <button type="button" onClick={() => insertAfter(at, { depth: cur.depth + 1, formula: '', rule: 'AS' })}>+ Subproof</button>
        {tongue === 'modal' && <button type="button" onClick={() => insertAfter(at, { depth: cur.depth + 1, formula: '□', rule: 'AS' })}>+ Strict subproof</button>}
        <button type="button" disabled={cur.depth === 0} onClick={() => insertAfter(at, { depth: cur.depth - 1, formula: '', rule: '' })}>End subproof</button>
        <button
          type="button"
          disabled={lines.length === 1}
          onClick={() => {
            onChange(lines.filter((_, j) => j !== at));
            setFocus(Math.max(0, at - 1));
          }}
        >
          Delete line {at + 1}
        </button>
      </div>

      <div className="actions">
        <button
          type="button"
          className="primary"
          onClick={() => {
            const result = speech ? speech.check(lines) : checkProof(lines, problem, allowed, tongue);
            setChecked({ lines, result });
            onCheck?.(result);
          }}
        >
          Check proof
        </button>
      </div>
      </>}
      {result && (
        <p className={`proof-status ${result.complete ? 'ok' : ''}`} role="status" data-testid="proof-status">
          {result.complete
            ? problem || speech?.goal ? `Proof complete: ${problem ? print(problem.conclusion) : speech!.goal} follows.` : 'Every line is correct and every subproof is closed.'
            : result.status || 'Every line so far is correct.'}
        </p>
      )}
    </div>
  );
}
