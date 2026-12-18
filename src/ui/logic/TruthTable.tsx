import type { Interpretation } from '../../logic/models';
import { print } from '../../logic/print';
import type { Formula } from '../../logic/syntax';
import { connectiveColumns, evalTFL, lettersOf, mainColumn, valuations, type Valuation } from '../../logic/truth';

export const MAX_TABLE_LETTERS = 6;

const tf = (b: boolean) => (b ? 'T' : 'F');

/** The complete truth table of one TFL sentence, with a column under each connective. */
export function TruthTable({ formula }: { formula: Formula }) {
  const letters = lettersOf([formula]);
  const cols = connectiveColumns(formula);
  const main = mainColumn(formula);
  const rows = valuations(letters);
  return (
    <div className="table-wrap">
      <table className="truth" data-testid="truth-table">
        <thead>
          <tr>
            {letters.map((l) => <th key={l}>{l}</th>)}
            {cols.map((c, k) => <th key={k} className={k === main ? 'main' : ''}>{c.label}</th>)}
            {cols.length === 0 && <th className="main">{print(formula)}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((v, r) => (
            <tr key={r}>
              {letters.map((l) => <td key={l} className="letter">{tf(v.get(l)!)}</td>)}
              {cols.map((c, k) => <td key={k} className={k === main ? 'main' : ''}>{tf(evalTFL(c.sub, v))}</td>)}
              {cols.length === 0 && <td className="main">{tf(evalTFL(formula, v))}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function describeRow(row: Valuation): string {
  return [...row].map(([l, v]) => `${l} ${v ? 'true' : 'false'}`).join(', ');
}

/** A small model written out the way forall x writes interpretations. Objects are numbered from 1. */
export function describeModel(I: Interpretation, arities: ReadonlyMap<string, number>): string[] {
  const obj = (n: number) => String(n + 1);
  const out = [`Domain: ${Array.from({ length: I.size }, (_, i) => obj(i)).join(', ')}`];
  for (const [n, v] of Object.entries(I.names).sort()) out.push(`${n} refers to ${obj(v)}`);
  for (const [p, ext] of Object.entries(I.preds).sort()) {
    if (arities.get(p) === 0) {
      out.push(`${p} is ${ext.length ? 'true' : 'false'}`);
    } else {
      const items = ext.map((t) => (t.length === 1 ? obj(t[0]) : `⟨${t.map(obj).join(', ')}⟩`));
      out.push(`${p} holds of: ${items.length ? items.join(', ') : 'nothing'}`);
    }
  }
  return out;
}
