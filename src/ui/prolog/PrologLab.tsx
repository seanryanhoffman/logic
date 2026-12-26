import { Playground } from './Playground';

const FIRST = `% Facts: who is a parent of whom.
parent(ann, bob).
parent(bob, cat).

% A rule: X is a grandparent of Z if ...
grandparent(X, Z) :-
    parent(X, Y),
    parent(Y, Z).
`;

/** Free Prolog: write a program, ask it things. */
export function PrologLab({ value, onChange }: { value: string | null; onChange: (v: string) => void }) {
  return (
    <section className="panel" aria-label="Prolog">
      <p className="muted small">SWI-Prolog, running inside the app. Write a program, then ask it questions. A question that never ends is stopped after a while.</p>
      <Playground program={value ?? FIRST} onProgram={onChange} question={value === null ? 'grandparent(ann, Who)' : ''} />
    </section>
  );
}
