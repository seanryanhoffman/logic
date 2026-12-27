import { print } from '../../logic/print';
import { clash, type Row, type Tree } from '../../modal/tree';

interface Props {
  tree: Tree;
  onRow?: (id: number) => void;
  /** The row that's being worked on, and rows with something left to do. */
  at?: number | null;
  waiting?: ReadonlySet<number>;
  /** Rows just added. */
  fresh?: ReadonlySet<number>;
  above?: readonly Row[];
}

/** A tree: each line with its world, T or F, and the sentence; a split puts the ways side by side. */
export function TreeView({ tree, onRow, at, waiting, fresh, above = [] }: Props) {
  const rows = [...above, ...tree.rows];
  const shut = tree.kids.length ? null : clash(rows);
  return (
    <div className="tableau">
      <ol>
        {tree.rows.map((r) => {
          const body = <><span className="num">{r.id + 1}</span><span className="w">{r.w}</span><b className={r.sign ? 'yes' : 'no'}>{r.sign ? 'T' : 'F'}</b><span className="math">{print(r.f)}</span></>;
          const cls = `row${r.id === at ? ' at' : ''}${fresh?.has(r.id) ? ' fresh' : ''}${waiting && !waiting.has(r.id) ? ' done' : ''}${shut?.includes(r) ? ' clash' : ''}`;
          return <li key={r.id}>{onRow ? <button type="button" className={cls} data-row={r.id + 1} aria-label={`Line ${r.id + 1}: at ${r.w}, ${print(r.f)} is ${r.sign ? 'true' : 'false'}`} onClick={() => onRow(r.id)}>{body}</button> : <span className={cls}>{body}</span>}</li>;
        })}
      </ol>
      {shut && <p className="shut" data-testid="branch-shut">✕ <span className="small">{shut[0] === shut[1] ? `line ${shut[0].id + 1}` : `lines ${shut[0].id + 1} and ${shut[1].id + 1}`}</span></p>}
      {tree.kids.length > 0 && <div className="ways">{tree.kids.map((k, i) => <TreeView key={i} tree={k} onRow={onRow} at={at} waiting={waiting} fresh={fresh} above={rows} />)}</div>}
    </div>
  );
}
