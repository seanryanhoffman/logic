import type { ProofLineInput } from './proof';

// Proofs in content and tests are written one line per string: "<bars> formula : rule".
// One bar is the main proof, two bars a subproof, and so on, e.g. "|| P : AS".

const LINE = /^(\|+)\s*(.*)\s+:\s+(.*)$/;

export function parseBarLine(s: string): ProofLineInput | null {
  const m = LINE.exec(s.trim());
  return m ? { depth: m[1].length - 1, formula: m[2].trim(), rule: m[3] } : null;
}

/** Parses bar-format proof lines; throws on a malformed line. */
export function parseBarProof(lines: readonly string[]): ProofLineInput[] {
  return lines.map((s, i) => {
    const l = parseBarLine(s);
    if (!l) throw new Error(`Line ${i + 1} isn't in the form "| formula : rule": ${s}`);
    return l;
  });
}

/** The rule name a line uses, as written before any line numbers. */
export function ruleWord(rule: string): string {
  return rule.trim().split(/\s+/)[0] ?? '';
}
