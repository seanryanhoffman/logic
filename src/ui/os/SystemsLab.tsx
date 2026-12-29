import { useMemo, useState } from 'react';
import { copyOf, DiskError, format, inspect, perform, WRONGS, type Work } from '../../os/disk';
import { REPLACE, type Replace, type Space } from '../../os/pages';
import { RULES, run, type Job, type Plan, type Rule } from '../../os/sched';
import { program, ThreadError, type Shared } from '../../os/threads';
import { CodeEditor } from '../prolog/CodeEditor';
import { CPlayground } from './CPlayground';
import { DiskView, sayWork, Touches } from './DiskView';
import { LessonSpace, LessonVisits } from './SpaceView';
import { LessonThreads } from './Threads';
import { PlanView } from './Timeline';

type Side = 'c' | 'turns' | 'memory' | 'threads' | 'disk';
export interface SystemsDraft { side: Side; c: string; jobs: string; rule: Rule; slice: number; trace: string; frames: number; replace: Replace; shared: string; a: string; b: string; ends: string; works: string }
const START: SystemsDraft = {
  side: 'c',
  c: '#include <stdio.h>\n\nint main(void) {\n  int x = 5;\n  int *p = &x;\n  *p = *p + 1;\n  printf("x is %d and stands at %p\\n", x, (void *)p);\n  return 0;\n}',
  jobs: 'A 0 5\nB 1 3\nC 2 1', rule: 'rr', slice: 2,
  trace: 'A B C A D A B', frames: 3, replace: 'lru',
  shared: 'n = 0\nlock m', a: 'n = n + 1;', b: 'n = n + 1;', ends: 'n == 2',
  works: 'read /home/a.txt\nappend /home/a.txt more\ncreate /b.txt',
};
const SIDES: [Side, string][] = [['c', 'C'], ['turns', 'Whose turn'], ['memory', 'Memory'], ['threads', 'Threads'], ['disk', 'Disk']];
const SPACE: Space = { bits: 8, offset: 4, table: { 0: { frame: 3, may: 'rx' }, 1: { frame: 7, may: 'rw' }, 2: { frame: 1, may: 'rw' }, 4: { frame: 0, may: 'rw', out: true }, 15: { frame: 5, may: 'rw' } } };
const FILES = { 'home/a.txt': ['one ', 'two '], 'home/b.txt': ['x'] };

type Got<T> = { ok: true; it: T } | { ok: false; says: string };
const wrong = (says: string) => ({ ok: false, says }) as const;

export function readJobs(text: string): Got<Job[]> {
  const jobs: Job[] = [];
  for (const l of text.split('\n').map((x) => x.trim()).filter(Boolean)) {
    const m = /^(\S+)\s+(\d+)\s+(\d+)(?:\s+(\d+)\s+(\d+))?$/.exec(l);
    if (!m || m[3] === '0') return wrong(`“${l}”: write a name, when it comes, and how long it needs, such as A 0 5.`);
    if (jobs.some((j) => j.name === m[1])) return wrong(`There are two jobs called ${m[1]}.`);
    jobs.push({ name: m[1]!, at: Number(m[2]), needs: Number(m[3]), ...(m[4] && m[5] && Number(m[4]) ? { every: Number(m[4]), waits: Number(m[5]) } : {}) });
  }
  if (!jobs.length) return wrong('Write a job on each line.');
  if (jobs.length > 6 || jobs.reduce((n, j) => n + j.needs, 0) > 40 || jobs.some((j) => j.at > 40)) return wrong('That’s more than can be drawn here: at most 6 jobs and 40 units.');
  return { ok: true, it: jobs };
}
export function readShared(text: string): Got<Shared> {
  const s: Shared = {};
  for (const l of text.split(/[\n;]/).map((x) => x.trim()).filter(Boolean)) {
    const n = /^(\w+)\s*=\s*(-?\d+)$/.exec(l), k = /^(lock|condition|cond)\s+(\w+)$/.exec(l), m = /^semaphore\s+(\w+)\s*=\s*(\d+)$/.exec(l), a = /^(\w+)\s*=\s*\[([-\d,\s]+)\]$/.exec(l);
    if (n) s[n[1]!] = Number(n[2]);
    else if (k) s[k[2]!] = k[1] === 'lock' ? 'lock' : 'cond';
    else if (m) s[m[1]!] = { sem: Number(m[2]) };
    else if (a) s[a[1]!] = a[2]!.split(',').map(Number);
    else return wrong(`“${l}”: write n = 0, slots = [0, 0], lock m, condition c or semaphore s = 1.`);
  }
  return { ok: true, it: s };
}
export function readWork(text: string): Got<Work[]> {
  const out: Work[] = [];
  for (const l of text.split('\n').map((x) => x.trim()).filter(Boolean)) {
    const [what, path, ...rest] = l.split(/\s+/);
    const more = rest.join(' ');
    if (!path) return wrong(`“${l}”: say which file.`);
    if (what === 'read') out.push({ do: 'read', path, ...(more ? { block: Math.max(0, Number(more) - 1) || 0 } : {}) });
    else if (what === 'append') out.push({ do: 'append', path, text: more || 'text' });
    else if (what === 'create' || what === 'mkdir' || what === 'remove') out.push({ do: what, path });
    else if (what === 'link' && more) out.push({ do: 'link', path: more, to: path });
    else return wrong(`“${l}”: use read, append, create, mkdir, remove, or link old new.`);
  }
  return { ok: true, it: out };
}

/** The Lab's side for Course 14: C, whose turn it is, memory, threads and the disk. */
export function SystemsLab({ value, onChange }: { value: SystemsDraft | null; onChange: (d: SystemsDraft) => void }) {
  const d = value ?? START;
  const set = (patch: Partial<SystemsDraft>) => onChange({ ...d, ...patch });
  return (
    <section className="panel" aria-label="Systems">
      <div className="tabs" role="tablist" aria-label="Parts">{SIDES.map(([s, n]) => <button key={s} type="button" role="tab" aria-selected={d.side === s} className={d.side === s ? 'on' : ''} onClick={() => set({ side: s })}>{n}</button>)}</div>
      {d.side === 'c' && (
        <>
          <p className="muted small">C is compiled and run on the practice Linux computer inside the app, so nothing it does can touch your real files. Threads work too: <code>#include &lt;pthread.h&gt;</code>.</p>
          <CPlayground program={d.c} onProgram={(c) => set({ c })} />
        </>
      )}
      {d.side === 'turns' && <Turns d={d} set={set} />}
      {d.side === 'memory' && <MemorySide d={d} set={set} />}
      {d.side === 'threads' && <ThreadsSide d={d} set={set} />}
      {d.side === 'disk' && <DiskSide d={d} set={set} />}
    </section>
  );
}
type PartProps = { d: SystemsDraft; set: (p: Partial<SystemsDraft>) => void };

function Turns({ d, set }: PartProps) {
  const jobs = readJobs(d.jobs);
  const plan: Plan | null = jobs.ok ? { jobs: jobs.it, rule: d.rule, slice: d.slice, draws: [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9, 3, 2, 3, 8, 4, 6, 2, 6, 4, 3, 3, 8, 3, 2, 7, 9, 5, 0, 2, 8, 8, 4, 1, 9, 7] } : null;
  const fits = plan && run(plan).length <= 60;
  return (
    <>
      <p className="muted small">One job on each line: its name, when it comes, and how long it needs. Two more numbers make it wait for the disk: after how many units, and for how long.</p>
      <CodeEditor lang="plain" keys={[]} label="Jobs" testId="lab-jobs" minRows={3} value={d.jobs} onChange={(jobs) => set({ jobs })} />
      <label className="field">Rule <select value={d.rule} onChange={(e) => set({ rule: e.target.value as Rule })}>{(Object.keys(RULES) as Rule[]).map((r) => <option key={r} value={r}>{RULES[r].split(':')[0]}</option>)}</select></label>
      <label className="field">Length of a turn <select value={d.slice} onChange={(e) => set({ slice: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
      {!jobs.ok ? <p className="hint" role="status">{jobs.says}</p> : fits ? <PlanView key={d.rule} plan={plan} /> : <p className="hint" role="status">That takes too long to draw.</p>}
    </>
  );
}

function MemorySide({ d, set }: PartProps) {
  const trace = d.trace.split(/[\s,]+/).filter(Boolean).slice(0, 24);
  return (
    <>
      <h2>Where is this address?</h2>
      <LessonSpace space={SPACE} address={0x1a} />
      <h2 className="more">Which page has to go?</h2>
      <label className="logic-input"><span>The pages a program uses, in order</span><input className="source" value={d.trace} onChange={(e) => set({ trace: e.target.value })} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} /></label>
      <label className="field">Places in memory <select value={d.frames} onChange={(e) => set({ frames: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
      {trace.length > 0 && <LessonVisits visits={trace} frames={d.frames} rule={d.replace} rules={Object.keys(REPLACE) as Replace[]} />}
    </>
  );
}

function ThreadsSide({ d, set }: PartProps) {
  const r = useMemo((): Got<{ shared: Shared; threads: Record<string, string[]>; ends?: string[] }> => {
    const shared = readShared(d.shared);
    if (!shared.ok) return shared;
    const threads = { A: d.a.split('\n'), B: d.b.split('\n') };
    try { program({ shared: shared.it, threads: { ...threads, ...(d.ends.trim() ? { fact: [`known = ${d.ends};`] } : {}) } }); } catch (e) { return wrong(e instanceof ThreadError ? `${e.thread === 'fact' ? 'What should be true' : `Thread ${e.thread}, line ${(e.line ?? 0) + 1}`}: ${e.message}` : String(e)); }
    return { ok: true, it: { shared: shared.it, threads, ...(d.ends.trim() ? { ends: [d.ends] } : {}) } };
  }, [d.shared, d.a, d.b, d.ends]);
  return (
    <>
      <p className="muted small">Two threads in a small language like C. A step is one look at shared memory, or one change of it. Names that aren’t shared belong to their thread. There are <code>lock(m)</code>, <code>unlock(m)</code>, <code>wait(c, m)</code>, <code>signal(c)</code>, <code>broadcast(c)</code>, <code>down(s)</code>, <code>up(s)</code>, and <code>critical;</code> for a place only one may be in at a time.</p>
      <CodeEditor lang="plain" keys={['lock ', 'condition ', 'semaphore ', '=']} label="Shared" testId="lab-shared" minRows={2} value={d.shared} onChange={(shared) => set({ shared })} />
      <CodeEditor lang="c" label="Thread A" testId="lab-thread-a" minRows={2} value={d.a} onChange={(a) => set({ a })} />
      <CodeEditor lang="c" label="Thread B" testId="lab-thread-b" minRows={2} value={d.b} onChange={(b) => set({ b })} />
      <label className="logic-input"><span>What should be true at the end</span><input className="source" value={d.ends} onChange={(e) => set({ ends: e.target.value })} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} /></label>
      {r.ok ? <Guard key={JSON.stringify(r.it)}><LessonThreads {...r.it} /></Guard> : <p className="hint" role="status">{r.says}</p>}
    </>
  );
}
const Guard = ({ children }: { children: React.ReactNode }) => <div className="lab-threads">{children}</div>;

function DiskSide({ d, set }: PartProps) {
  const works = readWork(d.works);
  const [at, setAt] = useState<number | null>(null);
  const r = useMemo(() => {
    const disk = format(FILES);
    if (!works.ok) return { disk, touches: [], says: works.says };
    const n = Math.min(at ?? works.it.length - 1, works.it.length - 1);
    let touches: ReturnType<typeof perform> = [];
    for (const [i, w] of works.it.slice(0, n + 1).entries()) {
      const next = copyOf(disk);
      try { touches = perform(next, w); Object.assign(disk, next); } catch (e) { if (e instanceof DiskError) return { disk, touches: [], says: `Line ${i + 1}: ${e.message}` }; throw e; }
    }
    return { disk, touches, says: '' };
  }, [d.works, at]);
  const wrongs = inspect(r.disk);
  return (
    <>
      <p className="muted small">A small file system. One piece of work on each line: <code>read</code>, <code>append</code>, <code>create</code>, <code>mkdir</code>, <code>remove</code>, or <code>link old new</code>. You see the disk after the line you pick, and what that line read and wrote.</p>
      <CodeEditor lang="plain" keys={['/', '.txt']} label="Work" testId="lab-disk" minRows={3} value={d.works} onChange={(works) => { set({ works }); setAt(null); }} />
      {works.ok && works.it.length > 0 && <label className="field">Up to <select value={Math.min(at ?? works.it.length - 1, works.it.length - 1)} onChange={(e) => setAt(Number(e.target.value))}>{works.it.map((w, i) => <option key={i} value={i}>{sayWork(w)}</option>)}</select></label>}
      {r.says && <p className="hint" role="status">{r.says}</p>}
      <DiskView disk={r.disk} hot={r.touches.filter((t) => t.write).map((t) => t.place)} />
      {r.touches.length > 0 && <Touches touches={r.touches} />}
      {wrongs.map((w) => <p key={w} className="hint">{WRONGS[w]}</p>)}
    </>
  );
}
