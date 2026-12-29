import { useState } from 'react';
import { say } from '../../os/cards';
import { copyOf, format, halfway, inspect, perform, WRONGS, type Disk, type Files, type Place, type Touch, type Work } from '../../os/disk';

export const sayWork = (w: Work): string => {
  switch (w.do) {
    case 'read': return `Read ${w.block ? `block ${w.block + 1} of ` : ''}${w.path}`;
    case 'append': return `Write “${w.text}” at the end of ${w.path}`;
    case 'create': return `Make the empty file ${w.path}`;
    case 'mkdir': return `Make the folder ${w.path}`;
    case 'remove': return `Remove ${w.path}`;
    case 'link': return `Give ${w.to} a second name, ${w.path}`;
  }
};
const contents = (d: Disk, i: number) => { const x = d.data[i]; return !x ? '' : 'text' in x ? `“${x.text}”` : x.list.map(([n, k]) => `${n} ${k}`).join(', '); };

/** The blocks of a small disk. `marks` says something about some of them; `onTap` makes them buttons. */
export function DiskView({ disk, marks = {}, onTap, hot = [] }: { disk: Disk; marks?: Partial<Record<Place, string>>; onTap?: (p: Place) => void; hot?: Place[] }) {
  const block = (place: Place, title: string, inner: string, empty = false) => {
    const cls = `block${empty ? ' empty' : ''}${marks[place] ? ' picked' : hot.includes(place) ? ' hot' : ''}`;
    const body = <><small>{title}</small><span>{inner || '–'}</span>{marks[place] && <b className="pick">{marks[place]}</b>}</>;
    return onTap ? <button key={place} type="button" className={cls} onClick={() => onTap(place)} data-place={place} aria-pressed={marks[place] !== undefined}>{body}</button> : <div key={place} className={cls}>{body}</div>;
  };
  const taken = (m: boolean[]) => m.flatMap((x, i) => (x ? [i] : [])).join(' ') || 'none';
  return (
    <div className="disk" data-testid="disk">
      <p className="label">Maps: which numbers are taken</p>
      <div className="blocks wide">
        {block('inode map', 'map of inodes', taken(disk.inodeMap))}
        {block('data map', 'map of blocks', taken(disk.dataMap))}
      </div>
      <p className="label">Inodes: what each file is</p>
      <div className="blocks">{disk.inodes.map((n, i) => block(`inode ${i}`, `inode ${i}`, n ? `${n.kind}, ${n.links} ${n.links === 1 ? 'name' : 'names'}, ${n.blocks.length ? `${n.blocks.length === 1 ? 'block' : 'blocks'} ${n.blocks.join(' ')}` : 'no blocks'}` : '', !n))}</div>
      <p className="label">Data blocks</p>
      <div className="blocks">{disk.data.map((x, i) => block(`data ${i}`, `block ${i}`, contents(disk, i), !x))}</div>
    </div>
  );
}

export function Touches({ touches }: { touches: Touch[] }) {
  const reads = touches.filter((t) => !t.write), writes = touches.filter((t) => t.write);
  const list = (ts: Touch[]) => <ol className="moves">{ts.map((t, i) => <li key={i}><b>{say(t.place)}</b>: {t.why}</li>)}</ol>;
  return <div data-testid="touches"><p className="label">It reads</p>{list(reads)}{writes.length > 0 && <><p className="label">It writes</p>{list(writes)}</>}</div>;
}

/** A disk, and what each piece of work touches on it; or what's left after a power cut. */
export function LessonDisk({ disk: files, works, arrived }: { disk: Files; works: Work[]; arrived?: Place[] }) {
  const [at, setAt] = useState(works.length ? 0 : -1);
  const before = format(files);
  const w = works[at];
  if (!w) return <DiskView disk={before} />;
  const after = copyOf(before);
  const touches = perform(after, w);
  const cut = arrived ? halfway(before, w, arrived) : null;
  const wrong = cut ? inspect(cut) : [];
  return (
    <div>
      {works.length > 1 && <div className="tabs small-tabs" role="tablist" aria-label="Work">{works.map((x, i) => <button key={i} type="button" role="tab" aria-selected={i === at} className={i === at ? 'on' : ''} onClick={() => setAt(i)}>{sayWork(x)}</button>)}</div>}
      <p className="muted small">{cut ? `${sayWork(w)}; the power goes when only ${arrived!.map(say).join(' and ') || 'nothing'} ${arrived!.length > 1 ? 'have' : 'has'} been written.` : `${sayWork(w)}: this is the disk afterwards. What was written is marked.`}</p>
      <DiskView disk={cut ?? after} hot={cut ? arrived : touches.filter((t) => t.write).map((t) => t.place)} />
      {cut ? <ul className="whys">{wrong.map((x) => <li key={x}>{WRONGS[x]}</li>)}{!wrong.length && <li>The maps, names and counts all fit each other.</li>}</ul> : <Touches touches={touches} />}
    </div>
  );
}
