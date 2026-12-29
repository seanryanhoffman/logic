import { buildId } from './buildId';
import { find, put, runWasi, type Folder } from './wasi';

// AnTT, the proof assistant inside Rattle, compiled to WebAssembly (antt/README.md says how), over files in memory.
// What it has checked is kept in memory too, so only the first check in a session reads the library.

export interface AnttSays { at: { line: number; col: number } | null; kind: string; text: string }
export interface AnttRun {
  /** Everything was accepted: no mistakes, and no holes. */
  ok: boolean;
  errors: AnttSays[];
  holes: AnttSays[];
  /** Lines that can't be judged before the holes are filled, such as a test of something unfinished. */
  waiting: AnttSays[];
  /** Things that look like slips, though they're allowed. */
  warnings: AnttSays[];
  /** Names taken as true without a proof, that this rests on. */
  axioms: string[];
  /** Why there's no answer, if there's none: it took too long, or went too deep. */
  stopped: string | null;
}

const FILE = '/work/Lib.antt';
// Nobody needs to hear about a name that an exercise brings in and an answer doesn't use.
const UNUSED = /is brought in here and nothing in this file uses it|^nothing in this file uses `/;
const DROP = [/^\s*`[^`]*`(, `[^`]*`)* (is|are) not in scope here, so what is shown/, /^antt: cache:/];

/** Sorts out what `antt check` printed. */
export function readOutput(out: string): Pick<AnttRun, 'errors' | 'holes' | 'waiting' | 'warnings'> {
  const [said, holes, warnings]: AnttSays[][] = [[], [], []];
  let last: AnttSays | null = null;
  for (const raw of out.split('\n')) {
    const m = /^\S*Lib\.antt:(\d+):(\d+): (.*)$/.exec(raw);
    if (m) {
      const hole = /^goal (\S+)(?: in `(.*)`)?$/.exec(m[3]);
      const kind = /^([A-Z][A-Za-z]+): /.exec(m[3]);
      last = { at: { line: Number(m[1]), col: Number(m[2]) }, kind: hole ? 'hole' : kind?.[1] ?? '', text: hole ? hole[2] ?? '' : kind ? m[3].slice(kind[0].length) : m[3] };
      if (/^(warning|note): /.test(last.text)) { last.text = last.text.replace(/^\w+: /, ''); if (!UNUSED.test(last.text)) warnings.push(last); } else (hole ? holes : said).push(last);
    } else if (/^\S/.test(raw)) last = null; else if (last && raw.trim() && !DROP.some((d) => d.test(raw))) last.text += `\n${raw.replace(/^ {2}/, '')}`;
  }
  const waits = (e: AnttSays) => /computes until they are filled/.test(e.text);
  return { errors: said.filter((e) => !waits(e)), holes, waiting: said.filter(waits), warnings };
}

export class Antt {
  private root: Folder = new Map();
  constructor(private module: WebAssembly.Module, library: Record<string, string>) {
    put(this.root, '/proc/self/exe', buildId());
    put(this.root, '/cache/.keep', '');
    for (const [path, text] of Object.entries(library)) put(this.root, path.startsWith('native:') ? `/native/src/${path.slice(7)}` : `/lib/src/${path}`, text);
    put(this.root, '/lib/antt-project.json', '{"name":"std"}');
    put(this.root, '/native/antt-project.json', '{"name":"native","mounts":{"std":"../lib"},"native-extensions":["nat"]}');
    put(this.root, '/work/antt-project.json', '{"name":"my","src":".","mounts":{"std":"../lib","native":"../native"},"native-extensions":["nat"]}');
  }
  /** Checks one file. Holes are allowed, and listed. */
  async check(text: string): Promise<AnttRun> {
    // AnTT shows no goal for a bare `name = ?`, unless the hole has a name.
    put(this.root, FILE, text.replace(/^([^\s:]+\s+=\s+\?)[ \t]*$/gm, '$1goal'));
    let r;
    try {
      r = await runWasi(this.module, this.root, ['check', '--allow-holes', '--no-advice', '--step-limit', '20000000', '--memory-limit', '512MiB', FILE], { ANTT_CACHE_DIR: '/cache', HOME: '/', TERM: 'dumb' });
    } catch (e) {
      const deep = e instanceof RangeError || /stack|recursion/i.test(String(e));
      return { ok: false, errors: [], holes: [], waiting: [], warnings: [], axioms: [], stopped: deep ? 'Checking this goes too deep for a page in the browser.' : `AnTT broke off: ${e instanceof Error ? e.message : String(e)}` };
    }
    const said = readOutput(r.out);
    // Its own count decides whether something is still open, however the holes were shown.
    if (Number(/(\d+) with holes/.exec(r.err)?.[1] ?? 0) > 0 && !said.holes.length) said.holes.push({ at: null, kind: 'hole', text: '' });
    const axioms = [...`${r.out}\n${r.err}`.matchAll(/: axiom: my\.(\S+)/g)].map((m) => m[1]);
    const ok = (r.code === 0 || axioms.length > 0) && !said.errors.length && !said.holes.length && !said.waiting.length;
    if (r.code !== 0 && !said.errors.length && !said.waiting.length && !axioms.length) return { ...said, axioms, ok: false, stopped: (r.err || r.out).trim().split('\n').slice(0, 3).join('\n') || 'AnTT gave no answer.' };
    return { ...said, axioms, ok, stopped: null };
  }
  /** What a file in the library says. */
  source(path: string): string | null { const f = find(this.root, `/lib/src/${path}`); return f instanceof Uint8Array ? new TextDecoder().decode(f) : null; }
}
