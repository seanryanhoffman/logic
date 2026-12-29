import { useState } from 'react';
import { CodeEditor } from '../prolog/CodeEditor';
import { SprigPlayground, STAGES, type Stage } from './Sprig';
import { StemBoard } from './StemBoard';

type Side = 'sprig' | 'stem';
export interface SprigDraft { side: Side; sprig: string; stem: string }
export const EXAMPLES: [string, string][] = [
  ['Prime numbers', `// Prints the prime numbers below n.
let n = 50;
let prime = list(n, true);
for i in 2..n {
  if prime[i] {
    print(i);
    let k = i + i;
    while k < n {
      prime[k] = false;
      k = k + i;
    }
  }
}`],
  ['Fibonacci', `fn fib(n) {
  if n < 2 { return n; }
  return fib(n - 1) + fib(n - 2);
}
print(fib(15));`],
  ['A circle', `// Lights every dot that's about 6 away from the middle.
for y in 0..16 {
  for x in 0..16 {
    let a = 2 * x - 15;
    let b = 2 * y - 15;
    let far = a * a + b * b;
    if far > 120 and far < 180 { dot(x, y); }
  }
}`],
  ['Sorting', `fn sort(x) {
  for i in 1..len(x) {
    let v = x[i];
    let k = i;
    while k > 0 and x[k - 1] > v {
      x[k] = x[k - 1];
      k = k - 1;
    }
    x[k] = v;
  }
}
let numbers = [5, 3, 9, 1, 7];
sort(numbers);
for i in 0..len(numbers) { print(numbers[i]); }`],
];
const START: SprigDraft = { side: 'sprig', sprig: EXAMPLES[0]![1], stem: 'push 6\npush 7\nmul\nprint\nstop' };

/** The Lab's side for Course 16: a program in Sprig and everything that becomes of it. */
export function SprigLab({ value, onChange }: { value: SprigDraft | null; onChange: (d: SprigDraft) => void }) {
  const d = value ?? START;
  const set = (patch: Partial<SprigDraft>) => onChange({ ...d, ...patch });
  const [n, setN] = useState(0);
  return (
    <section className="panel" aria-label="Compiler">
      <div className="tabs" role="tablist" aria-label="Parts">{([['sprig', 'Sprig'], ['stem', 'Stack machine']] as const).map(([s, name]) => <button key={s} type="button" role="tab" aria-selected={d.side === s} className={d.side === s ? 'on' : ''} onClick={() => set({ side: s })}>{name}</button>)}</div>
      {d.side === 'sprig' ? (
        <>
          <p className="muted small">Run a program and look at each stage on its way to Twig, the computer of Course 8. Examples: {EXAMPLES.map(([name, text], i) => <span key={name}>{i > 0 && ', '}<button type="button" className="link small" onClick={() => { set({ sprig: text }); setN(n + 1); }}>{name}</button></span>)}.</p>
          <SprigPlayground key={n} lab text={d.sprig} onText={(sprig) => set({ sprig })} stages={Object.keys(STAGES) as Stage[]} />
        </>
      ) : (
        <>
          <p className="muted small">One instruction on each line, such as <code>push 5</code>, <code>add</code>, <code>set 0</code>, <code>unless end</code>.</p>
          <CodeEditor lang="stem" label="Instructions" testId="stem-input" value={d.stem} onChange={(stem) => set({ stem })} />
          <StemBoard key={d.stem} text={d.stem} />
        </>
      )}
    </section>
  );
}
