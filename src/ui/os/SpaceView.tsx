import { useState } from 'react';
import { explainTranslate, readNumber } from '../../os/cards';
import { bin, parts, translate, visits, REPLACE, type Access, type Replace, type Space, type Table } from '../../os/pages';

export const write = (show: 'hex' | 'bin' = 'hex') => (n: number, bits: number) => (show === 'bin' ? bin(n, bits) : `0x${n.toString(16).padStart(Math.ceil(bits / 4), '0')}`);

/** An address in bits, split where the page's number ends. */
export function AddressBits({ space, address }: { space: Space; address: number }) {
  if (space.base !== undefined) return null;
  const all = bin(address, space.bits);
  const page = space.bits - space.offset;
  const pieces: [string, string, string][] = space.inner !== undefined
    ? [['outer', all.slice(0, page - space.inner), 'which table'], ['page', all.slice(page - space.inner, page), 'which line'], ['offset', all.slice(page), 'where in the page']]
    : [['page', all.slice(0, page), 'which page'], ['offset', all.slice(page), 'where in the page']];
  return <p className="address-bits" data-testid="address-bits">{pieces.map(([k, b, what]) => <span key={k} className={`bits-${k}`}><code>{b}</code><small>{what}</small></span>)}</p>;
}

const MAY = (m?: string) => (m === undefined ? 'anything' : [m.includes('r') && 'read', m.includes('w') && 'write', m.includes('x') && 'run'].filter(Boolean).join(', ') || 'nothing');

function OneTable({ table, title, hot }: { table: Table; title?: string; hot?: number }) {
  const all = Object.entries(table);
  const may = all.some(([, p]) => p.may !== undefined);
  return (
    <div className="table-wrap">
      <table className="data">
        {title && <caption className="muted small">{title}</caption>}
        <thead><tr><th className="n">{title ? 'Line' : 'Page'}</th><th className="n">Frame</th>{may && <th>Allowed</th>}</tr></thead>
        <tbody>{all.map(([n, p]) => <tr key={n} className={hot === Number(n) ? 'on' : undefined}><td className="n">{n}</td><td className="n">{p.out ? 'on the disk' : p.frame}</td>{may && <td>{MAY(p.may)}</td>}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** The tables a processor looks an address up in. `address` marks the line it uses. */
export function SpaceView({ space, address, show }: { space: Space; address?: number; show?: 'hex' | 'bin' }) {
  const say = write(show);
  if (space.base !== undefined) return <dl className="key"><div><dt>Base</dt><dd><code>{say(space.base, space.bits)}</code>, where the program’s memory begins</dd></div><div><dt>Limit</dt><dd><code>{say(space.limit ?? 2 ** space.bits, space.bits)}</code>, how long it is</dd></div></dl>;
  const p = address !== undefined && address < 2 ** space.bits ? parts(space, address) : null;
  return (
    <>
      <p className="muted small">An address has {space.bits} bits. A page has 2<sup>{space.offset}</sup> = {2 ** space.offset} bytes, so the last {space.offset} bits say where in the page.{space.inner !== undefined && ` Of the other ${space.bits - space.offset}, the last ${space.inner} pick a line in a table, and the first ${space.bits - space.offset - space.inner} pick the table.`}</p>
      <div className="table-row">
        {space.tables
          ? <>{Object.entries(space.tables).map(([n, t]) => <OneTable key={n} table={t} title={`Table ${n}`} hot={p?.outer === Number(n) ? p.inner : undefined} />)}</>
          : <OneTable table={space.table ?? {}} hot={p?.page} />}
      </div>
      <p className="muted small">{space.tables ? 'Tables and lines' : 'Pages'} that aren’t listed don’t exist.</p>
    </>
  );
}

const ACCESS: Record<Access, string> = { read: 'Read', write: 'Write', run: 'Run' };
/** An address to look up; every other one can be tried. */
export function LessonSpace({ space, address: first, access: firstAccess = 'read', show }: { space: Space; address: number; access?: Access; show?: 'hex' | 'bin' }) {
  const say = write(show);
  const [text, setText] = useState(say(first, space.bits));
  const [access, setAccess] = useState(firstAccess);
  const n = readNumber(text);
  const r = n === null ? null : translate(space, n, access);
  const guarded = [space.table, ...Object.values(space.tables ?? {})].some((t) => Object.values(t ?? {}).some((p) => p.may !== undefined));
  return (
    <div data-testid="space">
      <SpaceView space={space} address={n ?? undefined} show={show} />
      <label className="logic-input"><span>An address of the program</span><input className="source" data-testid="space-address" value={text} onChange={(e) => setText(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} /></label>
      {guarded && <div className="tabs small-tabs" role="tablist" aria-label="What it does there">{(['read', 'write', 'run'] as const).map((a) => <button key={a} type="button" role="tab" aria-selected={a === access} className={a === access ? 'on' : ''} onClick={() => setAccess(a)}>{ACCESS[a]}</button>)}</div>}
      {n === null ? <p className="muted small">Write a number, such as 0x1a4, 420 or 0b110100100.</p> : (
        <>
          {n < 2 ** space.bits && <AddressBits space={space} address={n} />}
          <p className={r && 'fault' in r ? 'hint' : 'found'} data-testid="space-says">{explainTranslate({ id: '', kind: 'translate', space, address: n, access }, say)}</p>
        </>
      )}
    </div>
  );
}

const NAMES: Record<Replace, string> = { fifo: 'First in, first out', lru: 'Least recently used', opt: 'The best there is', clock: 'The clock' };
/** What's in memory after each visit. `upto`: only the first visits. */
export function VisitTable({ trace, frames, rule, upto = trace.length }: { trace: string[]; frames: number; rule: Replace; upto?: number }) {
  const v = visits(trace, frames, rule);
  return (
    <div className="table-wrap">
      <table className="visits" data-testid="visits">
        <tbody>
          <tr><th>Page</th>{trace.map((p, i) => <td key={i} className={i < upto ? 'asked' : i === upto ? 'asked now' : 'later'}>{p}</td>)}</tr>
          {Array.from({ length: frames }, (_, f) => (
            <tr key={f}><th>Place {f + 1}</th>{v.map((x, i) => {
              const fresh = i < upto && !x.hit && x.frames[f] === x.page;
              return <td key={i} className={i < upto ? (fresh ? 'fresh' : x.hit && x.frames[f] === x.page ? 'hit' : undefined) : undefined}>{i < upto ? <>{x.frames[f] ?? ''}{x.marks && x.frames[f] !== null && x.marks[f] && <sup>•</sup>}{x.hand === f && rule === 'clock' && <small className="hand">◂</small>}</> : ''}</td>;
            })}</tr>
          ))}
          <tr><th>Fetched?</th>{v.map((x, i) => <td key={i} className="muted">{i < upto ? (x.hit ? '' : '✗') : ''}</td>)}</tr>
        </tbody>
      </table>
    </div>
  );
}

export function LessonVisits({ visits: trace, frames, rule: first, rules = [first] }: { visits: string[]; frames: number; rule: Replace; rules?: Replace[] }) {
  const [rule, setRule] = useState(first);
  const missed = visits(trace, frames, rule).filter((v) => !v.hit).length;
  return (
    <div>
      {rules.length > 1 && <div className="tabs small-tabs" role="tablist" aria-label="Rules">{rules.map((r) => <button key={r} type="button" role="tab" aria-selected={r === rule} className={r === rule ? 'on' : ''} onClick={() => setRule(r)}>{NAMES[r]}</button>)}</div>}
      <p className="muted small">{REPLACE[rule]}{rule === 'clock' && ' A dot is the mark, and ◂ shows where the hand points afterwards.'}</p>
      <VisitTable trace={trace} frames={frames} rule={rule} />
      <p>{missed} of {trace.length} visits have to fetch their page from the disk.</p>
    </div>
  );
}
