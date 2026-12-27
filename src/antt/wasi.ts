// A small operating system for one program compiled to WebAssembly (WASI preview 1): files in memory, a clock, and
// text out. Only what AnTT calls is here, and nothing reaches the device's own files.

export type Folder = Map<string, Uint8Array | Folder>;
const OK = 0, BADF = 8, EXIST = 20, INVAL = 28, ISDIR = 31, NOENT = 44, NOTDIR = 54, NOTEMPTY = 55, NOTSUP = 58;
const FILE = 4, DIR = 3, CHAR = 2;

export class Exit extends Error {
  readonly code: number;
  constructor(code: number) { super(`exit ${code}`); this.code = code; }
}

interface Open { path: string; at: number; file?: { bytes: Uint8Array; size: number }; dir?: Folder; append?: boolean }

const parts = (path: string) => path.split('/').reduce<string[]>((out, p) => (p === '..' ? out.slice(0, -1) : p && p !== '.' ? [...out, p] : out), []);

/** Puts `bytes` at `path`, making the folders on the way. */
export function put(root: Folder, path: string, bytes: Uint8Array | string): void {
  const ps = parts(path);
  let at = root;
  for (const p of ps.slice(0, -1)) {
    let next = at.get(p);
    if (!(next instanceof Map)) at.set(p, (next = new Map()));
    at = next;
  }
  at.set(ps[ps.length - 1], typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes);
}
export function find(root: Folder, path: string): Uint8Array | Folder | undefined {
  let at: Uint8Array | Folder | undefined = root;
  for (const p of parts(path)) { if (!(at instanceof Map)) return undefined; at = at.get(p); }
  return at;
}

export interface Run { code: number; out: string; err: string; memory: number }

/** Runs a WASI program once, over the files in `root`, which it may change. */
export async function runWasi(module: WebAssembly.Module, root: Folder, args: string[], env: Record<string, string> = {}): Promise<Run> {
  let memory!: WebAssembly.Memory;
  const view = () => new DataView(memory.buffer);
  const u8 = () => new Uint8Array(memory.buffer);
  const out: Uint8Array[][] = [[], []];
  const fds = new Map<number, Open>([[3, { path: '/', at: 0, dir: root }]]);
  let nextFd = 4;
  const started = performance.now();
  const now = () => BigInt(Math.round((performance.timeOrigin + performance.now()) * 1e6));
  const str = (p: number, n: number) => new TextDecoder().decode(u8().slice(p, p + n));
  // Files are kept by the array that holds them; an open one has room to grow, and is trimmed when it closes.
  const full = (fd: number, p: number, n: number) => `${fds.get(fd)?.path ?? ''}/${str(p, n)}`;
  const parent = (path: string) => { const ps = parts(path); const name = ps.pop() ?? ''; const dir = find(root, ps.join('/')); return { dir: dir instanceof Map ? dir : null, name }; };
  const openFiles = new Map<Uint8Array, NonNullable<Open['file']>>();
  const settle = () => {
    const walk = (d: Folder) => { for (const [k, v] of d) { if (v instanceof Map) walk(v); else { const f = openFiles.get(v); if (f) d.set(k, f.bytes.slice(0, f.size)); } } };
    if (openFiles.size) walk(root);
    openFiles.clear();
  };
  const stat = (at: number, it: Uint8Array | Folder | 'tty', ino = 1) => {
    const v = view();
    u8().fill(0, at, at + 64);
    v.setBigUint64(at + 8, BigInt(ino), true);
    v.setUint8(at + 16, it === 'tty' ? CHAR : it instanceof Map ? DIR : FILE);
    v.setBigUint64(at + 24, 1n, true);
    if (it instanceof Uint8Array) v.setBigUint64(at + 32, BigInt(openFiles.get(it)?.size ?? it.length), true);
    return OK;
  };
  const strings = (list: string[]) => {
    const all = list.map((s) => new TextEncoder().encode(`${s}\0`));
    return {
      sizes: (n: number, bytes: number) => { view().setUint32(n, all.length, true); view().setUint32(bytes, all.reduce((s, b) => s + b.length, 0), true); return OK; },
      get: (ptrs: number, buf: number) => { for (const b of all) { view().setUint32(ptrs, buf, true); u8().set(b, buf); ptrs += 4; buf += b.length; } return OK; },
    };
  };
  const [argv, environ] = [strings(['antt', ...args]), strings(Object.entries(env).map(([k, v]) => `${k}=${v}`))];
  const read = (o: Open, iovs: number, n: number, at: number) => {
    let done = 0;
    for (let i = 0; i < n; i++) {
      const [p, len] = [view().getUint32(iovs + 8 * i, true), view().getUint32(iovs + 8 * i + 4, true)];
      const some = o.file!.bytes.subarray(at + done, Math.min(at + done + len, o.file!.size));
      u8().set(some, p);
      done += some.length;
      if (some.length < len) break;
    }
    return done;
  };

  const calls: Record<string, (...a: never[]) => number> = {
    args_sizes_get: argv.sizes, args_get: argv.get, environ_sizes_get: environ.sizes, environ_get: environ.get,
    random_get: (p: number, n: number) => { u8().fill(7, p, p + n); return OK; },
    clock_time_get: (id: number, _: bigint, at: number) => { view().setBigUint64(at, id === 0 ? now() : BigInt(Math.round((performance.now() - started) * 1e6)) + 1n, true); return OK; },
    sched_yield: () => OK,
    poll_oneoff: (_in: number, _out: number, n: number, at: number) => { view().setUint32(at, n, true); return OK; },
    proc_exit: (code: number) => { throw new Exit(code); },
    fd_prestat_get: (fd: number, at: number) => { if (fd !== 3) return BADF; view().setUint32(at, 0, true); view().setUint32(at + 4, 1, true); return OK; },
    fd_prestat_dir_name: (_: number, p: number) => { u8()[p] = 47; return OK; },
    fd_fdstat_get: (fd: number, at: number) => {
      const o = fds.get(fd);
      if (fd > 2 && !o) return BADF;
      u8().fill(0, at, at + 24);
      view().setUint8(at, fd <= 2 ? CHAR : o!.dir ? DIR : FILE);
      view().setBigUint64(at + 8, 0x1fffffffn, true);
      view().setBigUint64(at + 16, 0x1fffffffn, true);
      return OK;
    },
    fd_fdstat_set_flags: () => OK,
    fd_filestat_get: (fd: number, at: number) => {
      if (fd <= 2) return stat(at, 'tty');
      const o = fds.get(fd);
      if (!o) return BADF;
      if (o.dir) return stat(at, o.dir);
      stat(at, o.file!.bytes);
      view().setBigUint64(at + 32, BigInt(o.file!.size), true);
      return OK;
    },
    fd_read: (fd: number, iovs: number, n: number, at: number) => {
      if (fd === 0) { view().setUint32(at, 0, true); return OK; }
      const o = fds.get(fd);
      if (!o?.file) return o ? ISDIR : BADF;
      const got = read(o, iovs, n, o.at);
      o.at += got;
      view().setUint32(at, got, true);
      return OK;
    },
    fd_pread: (fd: number, iovs: number, n: number, off: bigint, at: number) => {
      const o = fds.get(fd);
      if (!o?.file) return BADF;
      view().setUint32(at, read(o, iovs, n, Number(off)), true);
      return OK;
    },
    fd_write: (fd: number, iovs: number, n: number, at: number) => {
      const o = fds.get(fd);
      if (fd > 2 && !o?.file) return BADF;
      let done = 0;
      for (let i = 0; i < n; i++) {
        const [p, len] = [view().getUint32(iovs + 8 * i, true), view().getUint32(iovs + 8 * i + 4, true)];
        const some = u8().slice(p, p + len);
        if (fd <= 2) out[fd === 2 ? 1 : 0].push(some);
        else {
          const f = o!.file!;
          if (o!.append) o!.at = f.size;
          if (o!.at + len > f.bytes.length) {
            const more = new Uint8Array(Math.max(o!.at + len, f.bytes.length * 2));
            more.set(f.bytes.subarray(0, f.size));
            const { dir, name } = parent(o!.path);
            if (dir?.get(name) === f.bytes) dir.set(name, more);
            openFiles.delete(f.bytes);
            f.bytes = more;
            openFiles.set(more, f);
          }
          f.bytes.set(some, o!.at);
          o!.at += len;
          f.size = Math.max(f.size, o!.at);
        }
        done += len;
      }
      view().setUint32(at, done, true);
      return OK;
    },
    fd_seek: (fd: number, off: bigint, whence: number, at: number) => {
      const o = fds.get(fd);
      if (!o?.file) return BADF;
      const to = Number(off) + (whence === 0 ? 0 : whence === 1 ? o.at : o.file.size);
      if (to < 0) return INVAL;
      o.at = to;
      view().setBigUint64(at, BigInt(to), true);
      return OK;
    },
    fd_close: (fd: number) => (fds.delete(fd) || fd <= 2 ? OK : BADF),
    fd_readdir: (fd: number, buf: number, len: number, cookie: bigint, used: number) => {
      const o = fds.get(fd);
      if (!o?.dir) return NOTDIR;
      let at = buf;
      const entries = [...o.dir];
      for (let i = Number(cookie); i < entries.length && at < buf + len; i++) {
        const name = new TextEncoder().encode(entries[i][0]);
        const rec = new Uint8Array(24 + name.length);
        const v = new DataView(rec.buffer);
        v.setBigUint64(0, BigInt(i + 1), true);
        v.setBigUint64(8, 1n, true);
        v.setUint32(16, name.length, true);
        v.setUint8(20, entries[i][1] instanceof Map ? DIR : FILE);
        rec.set(name, 24);
        const some = rec.subarray(0, buf + len - at);
        u8().set(some, at);
        at += some.length;
      }
      view().setUint32(used, at - buf, true);
      return OK;
    },
    path_filestat_get: (fd: number, _: number, p: number, n: number, at: number) => { const it = find(root, full(fd, p, n)); return it ? stat(at, it) : NOENT; },
    path_open: (fd: number, _: number, p: number, n: number, oflags: number, _r: bigint, _i: bigint, fdflags: number, at: number) => {
      const path = full(fd, p, n);
      const [creat, directory, excl, trunc] = [oflags & 1, oflags & 2, oflags & 4, oflags & 8];
      let it = find(root, path);
      if (it && creat && excl) return EXIST;
      if (!it) {
        if (!creat) return NOENT;
        const { dir, name } = parent(path);
        if (!dir) return NOENT;
        dir.set(name, (it = new Uint8Array(0)));
      }
      if (directory && !(it instanceof Map)) return NOTDIR;
      const o: Open = { path, at: 0, append: !!(fdflags & 1) };
      if (it instanceof Map) o.dir = it;
      else {
        let f = openFiles.get(it);
        if (!f) openFiles.set(it, (f = { bytes: it, size: it.length }));
        if (trunc) f.size = 0;
        o.file = f;
      }
      fds.set(nextFd, o);
      view().setUint32(at, nextFd++, true);
      return OK;
    },
    path_create_directory: (fd: number, p: number, n: number) => {
      const path = full(fd, p, n);
      const { dir, name } = parent(path);
      if (find(root, path)) return EXIST;
      if (!dir) return NOENT;
      dir.set(name, new Map());
      return OK;
    },
    path_unlink_file: (fd: number, p: number, n: number) => {
      const { dir, name } = parent(full(fd, p, n));
      const it = dir?.get(name);
      if (!it) return NOENT;
      if (it instanceof Map) return ISDIR;
      dir!.delete(name);
      return OK;
    },
    path_remove_directory: (fd: number, p: number, n: number) => {
      const { dir, name } = parent(full(fd, p, n));
      const it = dir?.get(name);
      if (!(it instanceof Map)) return it ? NOTDIR : NOENT;
      if (it.size) return NOTEMPTY;
      dir!.delete(name);
      return OK;
    },
    path_rename: (fd: number, p: number, n: number, fd2: number, p2: number, n2: number) => {
      const from = parent(full(fd, p, n));
      const to = parent(full(fd2, p2, n2));
      const it = from.dir?.get(from.name);
      if (!it || !to.dir) return NOENT;
      const there = to.dir.get(to.name);
      if (there instanceof Map && there.size) return NOTEMPTY;
      from.dir!.delete(from.name);
      to.dir.set(to.name, it);
      for (const o of fds.values()) if (o.file && it === o.file.bytes) o.path = full(fd2, p2, n2);
      return OK;
    },
    path_readlink: () => INVAL,
    path_link: () => NOTSUP,
  };
  const wanted = WebAssembly.Module.imports(module).filter((i) => i.kind === 'function' && !calls[i.name]);
  if (wanted.length) throw new Error(`The program asks for ${wanted.map((i) => i.name).join(', ')}.`);
  const instance = await WebAssembly.instantiate(module, { wasi_snapshot_preview1: calls });
  memory = instance.exports.memory as WebAssembly.Memory;
  let code = 0;
  try { (instance.exports._start as () => void)(); } catch (e) {
    if (e instanceof Exit) code = e.code;
    else { settle(); throw e; }
  }
  settle();
  const text = (list: Uint8Array[]) => { const all = new Uint8Array(list.reduce((n, b) => n + b.length, 0)); let i = 0; for (const b of list) { all.set(b, i); i += b.length; } return new TextDecoder().decode(all); };
  return { code, out: text(out[0]), err: text(out[1]), memory: memory.buffer.byteLength };
}
