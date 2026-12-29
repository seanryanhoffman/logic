import { Rich } from '../study/Rich';

/** A small table; the first row is the headings, and so is a first column whose heading is empty. */
export function Grid({ rows }: { rows: string[][] }) {
  const [head, ...body] = rows;
  const side = head![0] === '';
  return (
    <div className="table-wrap">
      <table className="truth grid">
        <thead><tr>{head!.map((h, i) => <th key={i}><Rich text={h} /></th>)}</tr></thead>
        <tbody>{body.map((r, k) => <tr key={k}>{r.map((c, i) => (side && i === 0 ? <th key={i} scope="row"><Rich text={c} /></th> : <td key={i} className={c.length > 26 ? 'long' : undefined}><Rich text={c} /></td>))}</tr>)}</tbody>
      </table>
    </div>
  );
}
