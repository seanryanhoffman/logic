// SQLite, compiled to WebAssembly, behind a small interface: build a database, run some SQL on it,
// then look at what's there. The same code runs in the app's worker (worker.ts) and in the tests, so
// a query that passes its tests there passes in the app. A query that never ends is stopped after a
// fixed number of SQLite's own steps, not after a time, so the result is the same on every device.

import type { Sqlite3Static } from '@sqlite.org/sqlite-wasm';

export type Cell = number | string | null;

export interface SqlTable {
  columns: string[];
  rows: Cell[][];
  /** Columns that hold numbers with a decimal part, so that 2.0 is shown as SQLite shows it. */
  real?: number[];
  /** There were more rows than these. */
  more?: true;
  /** How many rows there are in all, where a lesson shows only the first. */
  total?: number;
}

export interface SqlError {
  /** SQLite's own wording. */
  text: string;
  /** The line of the SQL it's on; 0 when SQLite doesn't say. */
  line: number;
}

export interface SqlResult {
  /** What each statement that gives a table gave. */
  tables: SqlTable[];
  error: SqlError | null;
  stopped: boolean;
  /** SQLite's own count of what it did. The same on every device. */
  steps: number;
  /** Rows put in, changed or taken out. */
  changed: number;
}

export interface SqlRun extends SqlResult {
  /** What came of each of `then`, in order, on the database as `sql` and the ones before left it. */
  then: SqlResult[];
}

export interface SqlJob {
  /** SQL that builds the database. */
  setup: string;
  sql: string;
  then?: string[];
}

export interface Column { name: string; type: string; key: boolean; refs: string }
export interface TableInfo { name: string; view: boolean; columns: Column[]; count: number; first: SqlTable; made: string }

export interface SqlEngine {
  run(job: SqlJob): SqlRun;
  /** The tables of a database, each with its first rows. */
  describe(setup: string, rows?: number): TableInfo[];
}

/** SQLite's steps a statement may take: about a second on a laptop, a few on a phone. */
export const STEP_LIMIT = 30_000_000;
export const ROW_LIMIT = 20_000;
const TICK = 10_000;
const KEPT = 6;

export function createEngine({ capi, wasm, oo1 }: Sqlite3Static): SqlEngine {
  type DB = InstanceType<typeof oo1.DB>;
  /** Built databases, so that a large one is built once. */
  const built = new Map<string, Uint8Array>();

  const settle = (db: DB) => {
    capi.sqlite3_db_config(db.pointer!, capi.SQLITE_DBCONFIG_DQS_DML, 0, 0);
    capi.sqlite3_db_config(db.pointer!, capi.SQLITE_DBCONFIG_DQS_DDL, 0, 0);
    db.exec('PRAGMA foreign_keys = ON');
  };

  function open(setup: string): DB {
    let bytes = built.get(setup);
    if (!bytes) {
      const db = new oo1.DB(':memory:');
      settle(db);
      try {
        if (setup.trim()) db.exec(setup);
        bytes = capi.sqlite3_js_db_export(db.pointer!);
      } finally {
        db.close();
      }
      if (built.size >= KEPT) built.delete(built.keys().next().value!);
      built.set(setup, bytes);
    }
    const db = new oo1.DB(':memory:');
    if (bytes.length) {
      const p = wasm.allocFromTypedArray(bytes);
      db.checkRc(capi.sqlite3_deserialize(db.pointer!, 'main', p, bytes.length, bytes.length, capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE));
    }
    settle(db);
    return db;
  }

  function doing(db: DB, sql: string, most = ROW_LIMIT): SqlResult {
    const out: SqlResult = { tables: [], error: null, stopped: false, steps: 0, changed: 0 };
    const p = db.pointer!;
    let ticks = 0;
    capi.sqlite3_progress_handler(p, TICK, () => (++ticks * TICK > STEP_LIMIT ? 1 : 0), 0 as never);
    const before = capi.sqlite3_total_changes(p) as number;
    const scope = wasm.scopedAllocPush();
    try {
      const start = wasm.scopedAllocCString(sql, false) as number;
      const [ppStmt, pzTail] = [wasm.scopedAlloc(8), wasm.scopedAlloc(8)] as unknown as [number, number];
      const end = start + new TextEncoder().encode(sql).length;
      let at = start;
      const failed = () => {
        const offset = capi.sqlite3_error_offset(p) as number;
        // An error without a place is about the statement as a whole; one that ends too soon, about its end.
        const text = capi.sqlite3_errmsg(p) as string;
        const byte = at - start + (offset >= 0 ? offset : /incomplete input/.test(text) ? end - at : skipSpace(sql, at - start));
        out.error = { text, line: new TextDecoder().decode(new TextEncoder().encode(sql).slice(0, byte)).split('\n').length };
      };
      while (at < end) {
        wasm.pokePtr(ppStmt as never, 0 as never);
        if (capi.sqlite3_prepare_v3(p, at as never, -1, 0, ppStmt as never, pzTail as never)) { failed(); break; }
        const stmt = wasm.peekPtr(ppStmt as never) as never;
        const next = wasm.peekPtr(pzTail as never) as unknown as number;
        if (!stmt) { if (next <= at) break; at = next; continue; } // only a comment or space
        const width = capi.sqlite3_column_count(stmt) as number;
        const table: SqlTable = { columns: Array.from({ length: width }, (_, i) => capi.sqlite3_column_name(stmt, i) as string), rows: [] };
        const real = new Set<number>();
        let rc: number;
        while ((rc = capi.sqlite3_step(stmt) as number) === capi.SQLITE_ROW) {
          if (table.rows.length >= most) { table.more = true; break; }
          table.rows.push(table.columns.map((_, i): Cell => {
            if (capi.sqlite3_column_type(stmt, i) === capi.SQLITE_FLOAT) real.add(i);
            const v = capi.sqlite3_column_js(stmt, i) as unknown;
            return v === null || v === undefined ? null : typeof v === 'number' || typeof v === 'string' ? v : typeof v === 'bigint' ? String(v) : '(bytes)';
          }));
        }
        out.steps += capi.sqlite3_stmt_status(stmt, capi.SQLITE_STMTSTATUS_VM_STEP, 0) as number;
        if (rc !== capi.SQLITE_DONE && rc !== capi.SQLITE_ROW) {
          if (rc === capi.SQLITE_INTERRUPT) out.stopped = true;
          else failed();
        } else if (width) {
          if (real.size) table.real = [...real].sort((a, b) => a - b);
          out.tables.push(table);
        }
        capi.sqlite3_finalize(stmt);
        if (out.error || out.stopped) break;
        at = next;
      }
    } finally {
      wasm.scopedAllocPop(scope);
      capi.sqlite3_progress_handler(p, 0, 0 as never, 0 as never);
    }
    out.changed = (capi.sqlite3_total_changes(p) as number) - before;
    return out;
  }

  return {
    run({ setup, sql, then = [] }) {
      const db = open(setup);
      try {
        const r = doing(db, sql);
        return { ...r, then: r.error || r.stopped ? [] : then.map((t) => doing(db, t)) };
      } finally {
        db.close();
      }
    },
    describe(setup, rows = 5) {
      const db = open(setup);
      try {
        const q = (sql: string) => doing(db, sql).tables[0]?.rows ?? [];
        return q("SELECT name, type, sql FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY rowid").map(([name, type, made]) => {
          const id = `"${String(name).replace(/"/g, '""')}"`;
          const refs = new Map(q(`SELECT "from", "table" FROM pragma_foreign_key_list('${String(name).replace(/'/g, "''")}')`).map(([c, t]) => [c, t]));
          return {
            name: String(name), view: type === 'view', made: String(made),
            columns: q(`SELECT name, type, pk FROM pragma_table_info('${String(name).replace(/'/g, "''")}')`).map(([c, t, pk]) => ({ name: String(c), type: String(t), key: Number(pk) > 0, refs: String(refs.get(c!) ?? '') })),
            count: Number(q(`SELECT count(*) FROM ${id}`)[0]?.[0] ?? 0),
            first: doing(db, `SELECT * FROM ${id} LIMIT ${rows}`).tables[0] ?? { columns: [], rows: [] },
          };
        });
      } finally {
        db.close();
      }
    },
  };
}

/** How many bytes of space and line ends stand before the next statement, from byte `from` on. */
function skipSpace(sql: string, from: number): number {
  const rest = new TextDecoder().decode(new TextEncoder().encode(sql).slice(from));
  return new TextEncoder().encode(/^\s*/.exec(rest)![0]).length;
}
