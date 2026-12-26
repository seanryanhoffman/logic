import { LojbanField } from './LojbanField';

const EXAMPLES = ['mi klama lo zarci', 'xu do nelci lo mlatu', '.ui lo gerku cu se prami mi', 'mi klama le'];

/** Write Lojban, see at once whether it's grammatical, and what each piece is doing. */
export function LojbanLab({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <section className="panel lojban" aria-label="Lojban">
      <LojbanField value={value} onChange={onChange}>
        {!value.trim() && (
          <div className="actions examples">
            <span className="muted small">Try:</span>
            {EXAMPLES.map((x) => <button key={x} type="button" className="jbo" onClick={() => onChange(x)}>{x}</button>)}
          </div>
        )}
      </LojbanField>
    </section>
  );
}
