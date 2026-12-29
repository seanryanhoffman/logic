// C programs, compiled and run for real in the practice Linux (sandbox/, src/sandbox/machine.ts): Tiny C compiles
// them, they run as a user of their own with little memory and time, and what comes back is put into plain words.
// This file only makes the script and reads what it says, so it knows nothing about the machine.

export interface CRun { args?: string[]; input?: string; files?: Record<string, string> }
export interface CJob {
  /** What stands above the learner's lines (its line numbers aren't counted) and below them. */
  given?: string;
  program: string;
  after?: string;
  /** Watch every step into memory, and what's never given back. */
  watched?: boolean;
  runs: CRun[];
  /** Files to look at after a run. */
  look?: string[];
  /** Seconds for each run. */
  limit?: number;
}
export interface CSays { line?: number; kind: 'error' | 'warning'; text: string }
export interface CRunResult {
  out: string;
  err: string;
  code: number;
  /** The signal that ended it, or that it took too long or too much memory. */
  ended?: 'time' | 'memory' | 'segv' | 'fpe' | 'abort' | 'kill' | 'other';
  /** A step into memory that isn't its own (watched only). */
  reach?: { line?: number; text: string };
  /** Pieces of memory asked for and never given back (watched only). */
  kept?: number;
  files: Record<string, string | null>;
}
export interface CResult { says: CSays[]; built: boolean; runs: CRunResult[] }

const b64 = (s: string) => { let t = ''; for (const c of new TextEncoder().encode(s)) t += String.fromCharCode(c); return btoa(t); };
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** The name the learner's lines have for the compiler. */
const NAME = 'yours.c';
export const source = (job: Pick<CJob, 'given' | 'program' | 'after'>) => `${job.given ? `#line 1 "given.c"\n${job.given}\n` : ''}#line 1 "${NAME}"\n${job.program}\n${job.after ? `#line 1 "after.c"\n${job.after}\n` : ''}`;

/** The most of a program's output that's read. */
const MOST = 6000;

/** A script for the machine's hidden root shell. */
export function script(job: CJob): string {
  const limit = job.limit ?? 4;
  const s = [
    'rm -rf /run/c; mkdir -p /run/c/w; cd /run/c; G=/sys/fs/cgroup/cards',
    `echo ${b64(source(job))} | base64 -d > prog.c`,
    `tcc -Wall ${job.watched ? '-b -g ' : ''}-o prog prog.c 2> says; echo "@built $? $(base64 says | tr -d '\\n')"`,
    '[ -x prog ] || exit 0; chmod 755 prog',
  ];
  job.runs.forEach((r, i) => {
    s.push('rm -rf w; mkdir w; cd w');
    for (const [name, text] of Object.entries(r.files ?? {})) s.push(`echo ${b64(text)} | base64 -d > ${quote(name)}`);
    s.push(
      `chown -R runner w . 2>/dev/null; echo ${b64(r.input ?? '')} | base64 -d > ../in; K=$(awk '/^oom_kill /{print $2}' $G/memory.events)`,
      `(echo 0 > $G/cgroup.procs; exec su runner -s /bin/sh -c ${quote(`ulimit -f 200; ${job.watched ? 'export TCC_BOUNDS_PRINT_HEAP=1; ' : ''}exec timeout -s KILL ${limit} setarch linux32 -R ../prog ${(r.args ?? []).map(quote).join(' ')}`)}) < ../in > ../out 2> ../err; C=$?`,
      `echo 1 > $G/cgroup.kill; T=0; while [ $T -lt 200 ] && ! grep -q 'populated 0' $G/cgroup.events; do T=$((T + 1)); done; [ "$(cat $G/pids.current)" -gt 9 ] && sleep 1; L=$(awk '/^oom_kill /{print $2}' $G/memory.events)`,
      `echo "@run ${i} $C $((L - K)) $(head -c ${MOST} ../out | base64 | tr -d '\\n'):$(head -c 3000 ../err | base64 | tr -d '\\n')"`,
    );
    for (const f of job.look ?? []) s.push(`[ -f ${quote(f)} ] && echo "@file ${i} ${b64(f)} $(head -c ${MOST} ${quote(f)} | base64 | tr -d '\\n'):" || echo "@file ${i} ${b64(f)} -"`);
    s.push('cd ..');
  });
  return s.join('\n');
}

const ENDS: Record<number, CRunResult['ended']> = { 137: 'time', 139: 'segv', 136: 'fpe', 134: 'abort', 132: 'other', 135: 'segv', 143: 'kill', 141: 'other' };

export function read(output: string, job: CJob): CResult {
  const r: CResult = { says: [], built: false, runs: [] };
  for (const line of output.split('\n')) {
    const built = /^@built (\d+) (\S*)$/.exec(line);
    if (built) { r.built = built[1] === '0'; r.says = says(unb64(built[2]!)); continue; }
    const run = /^@run (\d+) (\d+) (\d+) (\S*):(\S*)$/.exec(line);
    if (run) {
      const code = Number(run[2]);
      const err = unb64(run[5]!);
      const one: CRunResult = { out: unb64(run[4]!), err, code, files: {} };
      const ended = Number(run[3]) > 0 ? 'memory' : ENDS[code];
      if (ended) one.ended = ended;
      if (job.watched) watch(one);
      r.runs.push(one);
      continue;
    }
    const file = /^@file (\d+) (\S+) (-|(\S*):)$/.exec(line);
    if (file) r.runs[Number(file[1])]!.files[unb64(file[2]!)] = file[3] === '-' ? null : unb64(file[4] ?? '');
  }
  return r;
}

/** Takes what the memory checker wrote out of a program's own messages. */
function watch(r: CRunResult) {
  const kept = r.err.match(/^bcheck\.c, __bound_exit\(\): malloc found size \d+$/gm)?.length ?? 0;
  if (kept) r.kept = kept;
  const lines = r.err.split('\n');
  const bad = lines.find((l) => /BCHECK|RUNTIME ERROR/.test(l));
  if (bad) {
    const at = /^yours\.c:(\d+):/m.exec(r.err);
    r.reach = { ...(at ? { line: Number(at[1]) } : {}), text: reachOf(r.err) };
    delete r.ended;
    delete r.kept;
  }
  r.err = lines.filter((l) => !/^bcheck\.c, |BCHECK|RUNTIME ERROR|^\S+: (by|at) /.test(l)).join('\n');
}

function reachOf(err: string): string {
  const m = /BCHECK: (?:\S+ )?(0x[0-9a-f]+) \(size (\d+)\) is outside of the region \((0x[0-9a-f]+)\.\.(0x[0-9a-f]+)\)/.exec(err);
  if (m) {
    const [at, size, from, to] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    const length = to - from + 1;
    if (at >= from && at + size - 1 <= to) return 'It uses memory that has already been given back.';
    if (at + size > to) return `It reaches past the end: ${at > to ? `${at - to - 1 ? `${at - to - 1} ${at - to - 1 === 1 ? 'byte' : 'bytes'} ` : 'right '}after` : 'over the edge of'} a piece of ${length} ${length === 1 ? 'byte' : 'bytes'}.`;
    return `It reaches in front of the beginning of a piece of ${length} bytes.`;
  }
  const f = /BCHECK: invalid pointer \S+, size (0x[0-9a-f]+) in (\w+) ?(dest|src)?/.exec(err);
  if (f) return `\`${f[2]}\` ${f[3] === 'dest' ? 'writes' : 'reads'} ${Number(f[1])} bytes where there isn’t that much room.`;
  if (/freeing/.test(err)) return 'It gives back memory that isn’t there to give back: twice, or an address that didn’t come from malloc.';
  return /BCHECK/.test(err) ? 'It reaches into memory that isn’t its own.' : 'It follows an address that leads nowhere, such as NULL.';
}

/** What the compiler said, with the line in the learner's part. */
export function says(text: string): CSays[] {
  const all: CSays[] = [];
  for (const l of text.split('\n')) {
    const m = /^(\S+?):(?:(\d+):)? (error|warning): (.*)$/.exec(l);
    if (!m) continue;
    const mine = m[1] === NAME;
    all.push({ ...(mine && m[2] ? { line: Number(m[2]) } : {}), kind: m[3] as 'error' | 'warning', text: m[4]! });
  }
  return all;
}

/** The compiler's message in plain words, where one is known. */
export function plainly(text: string): string | null {
  let m;
  if ((m = /^'(.+)' expected \(got "(.+)"\)$/.exec(text)) || (m = /^'(.+)' expected \(got '(.+)'\)$/.exec(text))) return m[1] === ';' ? `A \`;\` is missing before \`${m[2]}\`, often at the end of the line above.` : `There should be a \`${m[1]}\` where \`${m[2]}\` stands.`;
  if ((m = /^'(.+)' undeclared$/.exec(text))) return `There’s no variable \`${m[1]}\` here. In C each one is made first, with its type: \`int ${m[1]};\``;
  if ((m = /^implicit declaration of function '(.+)'$/.exec(text))) return `The compiler doesn’t know \`${m[1]}\` yet. Either an \`#include\` is missing or the function stands further down.`;
  if ((m = /^unresolved reference to '(.+)'$/.exec(text)) || (m = /^undefined symbol '(.+)'$/.exec(text))) return m[1] === 'main' ? 'Every program needs a `main`.' : `There’s no function \`${m[1]}\` anywhere.`;
  if (/makes pointer from integer/.test(text)) return 'A number is put where an address belongs.';
  if (/makes integer from pointer/.test(text)) return 'An address is put where a number belongs.';
  if (/incompatible pointer type/.test(text)) return 'This is the address of something of another type.';
  if (/^(too few|too many) arguments/.test(text)) return `The function is called with ${/few/.test(text) ? 'fewer' : 'more'} things than it takes.`;
  if ((m = /^redefinition of '(.+)'$/.exec(text)) || (m = /^redeclaration of '(.+)'$/.exec(text))) return `There are two things called \`${m[1]}\`.`;
  if (/^incompatible types for redefinition/.test(text)) return 'The same name is made twice, with different types.';
  if (/lvalue expected/.test(text)) return 'The left side of `=` has to be something that can hold a value.';
  if (/pointer expected/.test(text)) return '`*`, `[ ]` and `->` need an address, and this isn’t one.';
  if ((m = /^field not found: (.+)$/.exec(text))) return `The struct has no part called \`${m[1]}\`.`;
  if (/unterminated string|missing terminating/.test(text)) return 'A text isn’t closed: a `"` is missing.';
  if ((m = /^identifier expected/.exec(text))) return 'A name is expected here.';
  if ((m = /^include file '(.+)' not found$/.exec(text))) return `There’s no \`${m[1]}\` to include.`;
  if (/^unexpected end of file|^declaration expected|got "<eof>"/.test(text)) return 'The file ends too early. Is a `}` missing?';
  if (/invalid operand types|invalid type/.test(text)) return 'These two can’t be combined like that.';
  return null;
}

/** How a run came to an end, if it didn't simply finish. */
export function endOf(r: CRunResult, limit = 4): string | null {
  if (r.reach) return r.reach.text;
  switch (r.ended) {
    case 'time': return `It was still running after ${limit} seconds, so it was stopped.`;
    case 'memory': return 'It asked for more memory than there is, so Linux stopped it.';
    case 'segv': return 'It crashed: it touched an address where it has no memory (a “segmentation fault”).';
    case 'fpe': return 'It crashed on a sum that can’t be done, such as dividing by 0.';
    case 'abort': return 'It gave up by itself (abort), often because an assert failed.';
    case 'kill': return 'It was ended by a signal.';
    case 'other': return `It was ended by a signal (${r.code - 128}).`;
    default: return null;
  }
}

/** Spaces at the ends of lines and empty lines at the end don't matter. */
export const tidy = (s: string) => s.replace(/[ \t]+$/gm, '').replace(/\s+$/, '');
export const samePrint = (a: string, b: string) => tidy(a) === tidy(b);
