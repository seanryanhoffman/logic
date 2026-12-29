// A small file system, the kind a first Unix had: a map of which inodes are taken, a map of which data blocks are taken,
// the inodes (what a file is: how long, and where its data stands) and the data. Folders are files with a list of names.

export interface Inode { kind: 'file' | 'folder'; /** Names that lead here. */ links: number; size: number; blocks: number[] }
export type Data = { list: [name: string, inode: number][] } | { text: string };
export interface Disk { inodes: (Inode | null)[]; inodeMap: boolean[]; dataMap: boolean[]; data: (Data | null)[] }
/** `folders/like/this.txt: ["the first block", "the second"]`; a name ending in / is an empty folder. */
export type Files = Record<string, string[]>;

export const INODES = 8, BLOCKS = 12, SIZE = 4;

export function format(files: Files = {}): Disk {
  const d: Disk = { inodes: Array(INODES).fill(null), inodeMap: Array(INODES).fill(false), dataMap: Array(BLOCKS).fill(false), data: Array(BLOCKS).fill(null) };
  d.inodeMap[0] = true; d.dataMap[0] = true;
  d.inodes[0] = { kind: 'folder', links: 2, size: 2, blocks: [0] };
  d.data[0] = { list: [['.', 0], ['..', 0]] };
  for (const [path, blocks] of Object.entries(files)) {
    const names = path.split('/').filter(Boolean);
    names.forEach((_, i) => {
      const here = '/' + names.slice(0, i + 1).join('/');
      if (find(d, here) !== null) return;
      perform(d, { do: i < names.length - 1 || path.endsWith('/') ? 'mkdir' : 'create', path: here });
    });
    for (const text of blocks) perform(d, { do: 'append', path: '/' + names.join('/'), text });
  }
  return d;
}
const listOf = (d: Disk, i: number) => { const b = d.data[d.inodes[i]!.blocks[0]!]; return b && 'list' in b ? b.list : null; };
/** The inode a path leads to. */
export function find(d: Disk, path: string): number | null {
  let i = 0;
  for (const n of path.split('/').filter(Boolean)) {
    const e = d.inodes[i]?.kind === 'folder' ? listOf(d, i)?.find((x) => x[0] === n) : undefined;
    if (!e) return null;
    i = e[1];
  }
  return i;
}

export type Work =
  | { do: 'read'; path: string; block?: number }
  | { do: 'append'; path: string; text: string }
  | { do: 'create'; path: string } | { do: 'mkdir'; path: string }
  | { do: 'remove'; path: string }
  | { do: 'link'; path: string; to: string };
/** A block of the disk, as one block: a map, one inode, or a data block. */
export type Place = 'inode map' | 'data map' | `inode ${number}` | `data ${number}`;
export interface Touch { place: Place; write?: true; why: string }

export class DiskError extends Error {}

/** Does it, and says which blocks it touches on the way: first what it has to read, then what it writes. */
export function perform(d: Disk, w: Work): Touch[] {
  const t: Touch[] = [];
  const read = (place: Place, why: string) => { if (!t.some((x) => x.place === place)) t.push({ place, why }); };
  const write = (place: Place, why: string) => { t.push({ place, write: true, why }); };
  const walk = (names: string[]): number => {
    let i = 0, path = '';
    read('inode 0', 'the root folder: its inode is always number 0');
    for (const n of names) {
      const l = d.inodes[i]!.kind === 'folder' ? listOf(d, i) : null;
      if (!l) throw new DiskError(`${path || '/'} isn’t a folder.`);
      read(`data ${d.inodes[i]!.blocks[0]!}`, `the list of names in ${path || '/'}, to find “${n}”`);
      const e = l.find((x) => x[0] === n);
      path += `/${n}`;
      if (!e) throw new DiskError(`There’s no ${path}.`);
      i = e[1];
      read(`inode ${i}`, `the inode of ${path}`);
    }
    return i;
  };
  const names = w.path.split('/').filter(Boolean);
  const free = (map: boolean[], what: string) => { const i = map.indexOf(false); if (i < 0) throw new DiskError(`There’s no free ${what} left.`); return i; };
  switch (w.do) {
    case 'read': {
      const i = walk(names);
      const b = d.inodes[i]!.blocks[w.block ?? 0];
      if (b === undefined) throw new DiskError('The file isn’t that long.');
      read(`data ${b}`, `the data itself`);
      return t;
    }
    case 'append': {
      const i = walk(names);
      const n = d.inodes[i]!;
      read('data map', 'to find a free block');
      const b = free(d.dataMap, 'block');
      if (n.blocks.length >= 4) throw new DiskError('An inode here has room for four blocks.');
      d.dataMap[b] = true; write('data map', `block ${b} is taken now`);
      d.data[b] = { text: w.text }; write(`data ${b}`, 'the new data');
      n.blocks.push(b); n.size += w.text.length; write(`inode ${i}`, 'the file is longer and has a new block');
      return t;
    }
    case 'create': case 'mkdir': {
      const name = names[names.length - 1]!;
      const up = walk(names.slice(0, -1));
      const l = listOf(d, up)!;
      const at = d.inodes[up]!.blocks[0]!;
      read(`data ${at}`, `the folder’s list, to see that “${name}” isn’t there yet`);
      if (l.some((x) => x[0] === name)) throw new DiskError(`${w.path} is there already.`);
      read('inode map', 'to find a free inode');
      const i = free(d.inodeMap, 'inode');
      let b = -1;
      if (w.do === 'mkdir') { read('data map', 'to find a free block'); b = free(d.dataMap, 'block'); }
      d.inodeMap[i] = true; write('inode map', `inode ${i} is taken now`);
      if (b >= 0) { d.dataMap[b] = true; write('data map', `block ${b} is taken now`); d.data[b] = { list: [['.', i], ['..', up]] }; write(`data ${b}`, 'the new folder’s list, with . and ..'); }
      d.inodes[i] = b >= 0 ? { kind: 'folder', links: 2, size: 2, blocks: [b] } : { kind: 'file', links: 1, size: 0, blocks: [] };
      write(`inode ${i}`, `the new ${b >= 0 ? 'folder' : 'file'}`);
      l.push([name, i]); write(`data ${at}`, `“${name}” is on the folder’s list now`);
      d.inodes[up]!.size++; if (b >= 0) d.inodes[up]!.links++;
      write(`inode ${up}`, 'the folder is longer now');
      return t;
    }
    case 'link': {
      const i = walk(w.to.split('/').filter(Boolean));
      if (d.inodes[i]!.kind === 'folder') throw new DiskError('A folder can’t have a second name.');
      const name = names[names.length - 1]!;
      const up = walk(names.slice(0, -1));
      const l = listOf(d, up)!;
      const at = d.inodes[up]!.blocks[0]!;
      read(`data ${at}`, `the folder’s list, to see that “${name}” isn’t there yet`);
      if (l.some((x) => x[0] === name)) throw new DiskError(`${w.path} is there already.`);
      l.push([name, i]); write(`data ${at}`, `“${name}” leads to inode ${i}`);
      d.inodes[up]!.size++; write(`inode ${up}`, 'the folder is longer now');
      d.inodes[i]!.links++; write(`inode ${i}`, 'one more name leads here');
      return t;
    }
    case 'remove': {
      const name = names[names.length - 1]!;
      const i = walk(names);
      const up = find(d, '/' + names.slice(0, -1).join('/'))!;
      const n = d.inodes[i]!;
      if (n.kind === 'folder') throw new DiskError('Only files are removed here.');
      const at = d.inodes[up]!.blocks[0]!;
      const last = n.links === 1;
      if (last) { read('inode map', 'it’s about to change'); if (n.blocks.length) read('data map', 'it’s about to change'); }
      const l = listOf(d, up)!; l.splice(l.findIndex((x) => x[0] === name), 1); write(`data ${at}`, `“${name}” is off the folder’s list`);
      d.inodes[up]!.size--; write(`inode ${up}`, 'the folder is shorter now');
      n.links--; write(`inode ${i}`, last ? 'no name leads here any more, so it’s empty' : 'one name fewer leads here');
      if (last) {
        if (n.blocks.length) { for (const b of n.blocks) d.dataMap[b] = false; write('data map', `${n.blocks.length === 1 ? 'its block is' : 'its blocks are'} free again; what’s in ${n.blocks.length === 1 ? 'it' : 'them'} stays until something else is written there`); }
        d.inodeMap[i] = false; d.inodes[i] = null; write('inode map', `inode ${i} is free again`);
      }
      return t;
    }
  }
}

const clone = (d: Disk): Disk => JSON.parse(JSON.stringify(d)) as Disk;
export const copyOf = clone;

/** The disk after a power cut, when only some of the writes have arrived. */
export function halfway(before: Disk, w: Work, arrived: Place[]): Disk {
  const after = clone(before);
  perform(after, w);
  const d = clone(before);
  for (const p of arrived) {
    if (p === 'inode map') d.inodeMap = [...after.inodeMap];
    else if (p === 'data map') d.dataMap = [...after.dataMap];
    else { const [what, n] = p.split(' ') as ['inode' | 'data', string]; if (what === 'inode') d.inodes[+n] = clone(after).inodes[+n]!; else d.data[+n] = clone(after).data[+n]!; }
  }
  return d;
}

export type Wrong = 'garbage' | 'lost' | 'shared' | 'nowhere' | 'links';
export const WRONGS: Record<Wrong, string> = {
  garbage: 'A file points to a block that was never written for it, so reading it gives whatever stood there before.',
  lost: 'Something is marked as taken that nothing leads to, so that space is lost.',
  shared: 'Something is in use but marked as free, so a second file can be given the same place.',
  nowhere: 'A name leads to an inode with nothing in it.',
  links: 'An inode’s count of names doesn’t fit the names there are.',
};
/** What a checking program can find: the maps, the names and the counts have to fit each other. It can't see garbage. */
export function inspect(d: Disk): Wrong[] {
  const found = new Set<Wrong>();
  const blocks = new Set<number>(), nodes = new Map<number, number>();
  const visit = (i: number) => {
    const n = d.inodes[i];
    if (!n) { found.add('nowhere'); return; }
    for (const b of n.blocks) { if (blocks.has(b)) found.add('shared'); blocks.add(b); if (!d.dataMap[b]) found.add('shared'); }
    if (n.kind !== 'folder') return;
    for (const [name, to] of listOf(d, i) ?? []) {
      const seen = nodes.has(to);
      nodes.set(to, (nodes.get(to) ?? 0) + 1);
      if (!seen && name !== '.' && name !== '..') visit(to);
    }
  };
  visit(0);
  for (const [i, count] of nodes) { if (!d.inodeMap[i]) found.add('shared'); const n = d.inodes[i]; if (n && n.links !== count) found.add('links'); }
  d.inodeMap.forEach((taken, i) => { if (taken && !nodes.has(i)) found.add('lost'); });
  d.dataMap.forEach((taken, b) => { if (taken && !blocks.has(b)) found.add('lost'); });
  return [...found];
}
/** Whether the file at this path would read something that was never written for it. */
export const readsGarbage = (before: Disk, w: Work, d: Disk): boolean => {
  if (w.do !== 'append') return false;
  const after = clone(before); perform(after, w);
  const i = find(d, w.path);
  return i !== null && (d.inodes[i]?.blocks ?? []).some((b) => JSON.stringify(d.data[b]) !== JSON.stringify(after.data[b]));
};
export function textOf(d: Disk, path: string): string | null {
  const i = find(d, path);
  const n = i === null ? null : d.inodes[i];
  return n && n.kind === 'file' ? n.blocks.map((b) => { const x = d.data[b]; return x && 'text' in x ? x.text : '???'; }).join('') : null;
}
