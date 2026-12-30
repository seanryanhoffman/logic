import Dexie, { type Table } from 'dexie';
import { useEffect, useState } from 'react';
import wasmUrl from 'v86/build/v86.wasm?url';
import { Machine } from './machine';

// One sandbox per app visit, shared by every task and the free-practice screen. The first start
// boots Linux (several seconds) and saves the freshly booted machine in the browser's database;
// later starts and every Reset restore that saved state, which takes about a second.

const BASE = import.meta.env.BASE_URL;
/** Bump when sandbox/build.sh produces a new kernel, so old saved states are thrown away. */
export const IMAGE_VERSION = 4;

class SandboxDB extends Dexie {
  states!: Table<{ key: string; state: ArrayBuffer }, string>;
  constructor() {
    super('logic-sandbox');
    this.version(1).stores({ states: '&key' });
  }
}

export type MachineStatus = { phase: 'loading' | 'booting' | 'ready' | 'resetting' } | { phase: 'error'; message: string };

/** Goes up each time the machine is put back to its clean state, so terminals know to clear. */
let generation = 0;
const genListeners = new Set<(g: number) => void>();

let shared: Promise<Machine> | null = null;
let clean: ArrayBuffer | null = null;
let status: MachineStatus = { phase: 'loading' };
const listeners = new Set<(s: MachineStatus) => void>();
const setStatus = (s: MachineStatus) => {
  status = s;
  listeners.forEach((l) => l(s));
};

// "Ready" has to mean ready: the terminal's size is set and any waiting reset is done. Otherwise a
// program started at once (nano, say) draws for the wrong screen size.
let live: Machine | null = null;
let wanted: [cols: number, rows: number] | null = null;
let resets = 0;
let early = '';

function ready(m: Machine): void {
  if (resets > 0) return; // a reset is about to run; it says "ready" when it's done
  setStatus({ phase: 'ready' });
  const keys = early;
  early = '';
  if (keys) m.type(keys);
}

/** The terminal's size, which may be known before the machine is up. */
export async function setTerminalSize(cols: number, rows: number): Promise<void> {
  wanted = [cols, rows];
  await live?.resize(cols, rows);
}

/** Keys from the terminal. Ones typed before the machine is ready wait for it. */
export function typeKeys(text: string): void {
  if (live && status.phase === 'ready') live.type(text);
  else early += text;
}

/** The last step of starting up. */
async function started(m: Machine): Promise<Machine> {
  await m.up;
  live = m;
  if (wanted) await m.resize(...wanted);
  ready(m);
  return m;
}

async function fetchBuffer(path: string): Promise<ArrayBuffer> {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`Couldn't load ${path} (${res.status}).`);
  return res.arrayBuffer();
}

async function start(): Promise<Machine> {
  const db = new SandboxDB();
  const key = `clean-v${IMAGE_VERSION}`;
  const [{ V86 }, bios, vgaBios, kernel, saved] = await Promise.all([
    import('v86'),
    fetchBuffer('sandbox/seabios.bin'),
    fetchBuffer('sandbox/vgabios.bin'),
    fetchBuffer('sandbox/linux.bin'),
    db.states.get(key).catch(() => undefined),
  ]);
  if (saved) {
    clean = saved.state;
    const m = new Machine({ V86, wasm: wasmUrl, bios, vgaBios, kernel, state: saved.state });
    return started(m);
  }
  setStatus({ phase: 'booting' });
  const m = new Machine({ V86, wasm: wasmUrl, bios, vgaBios, kernel });
  await m.prompt();
  await m.run('true'); // the checker is up too
  clean = await m.save();
  await db.states.put({ key, state: clean }).catch(() => undefined);
  return started(m);
}

export function getMachine(): Promise<Machine> {
  shared ??= start().catch((e: unknown) => {
    shared = null;
    setStatus({ phase: 'error', message: e instanceof Error ? e.message : String(e) });
    throw e;
  });
  return shared;
}

/** Puts the sandbox back exactly as it was when it first booted, then runs a task's setup, if any. */
export async function resetMachine(setup?: string): Promise<void> {
  resets++;
  early = '';
  if (live) setStatus({ phase: 'resetting' });
  let m: Machine | null = null;
  let problem: string | null = null;
  try {
    m = await getMachine();
    if (clean) {
      setStatus({ phase: 'resetting' });
      await m.restore(clean);
      if (setup) await m.setup(setup);
      await m.resizeAgain(); // the restored machine doesn't know the terminal's size
    }
  } catch (e) {
    problem = e instanceof Error ? e.message : String(e);
  }
  resets--;
  if (problem !== null) setStatus({ phase: 'error', message: problem });
  else if (m) ready(m);
  generation++;
  genListeners.forEach((l) => l(generation));
}

/** The number of resets so far, as React state. */
export function useGeneration(): number {
  const [g, setG] = useState(generation);
  useEffect(() => {
    genListeners.add(setG);
    return () => void genListeners.delete(setG);
  }, []);
  return g;
}

export function useMachine(): { machine: Machine | null; status: MachineStatus } {
  const [machine, setMachine] = useState<Machine | null>(null);
  const [s, setS] = useState<MachineStatus>(status);
  useEffect(() => {
    listeners.add(setS);
    let live = true;
    getMachine().then((m) => live && setMachine(m), () => undefined);
    return () => {
      live = false;
      listeners.delete(setS);
    };
  }, []);
  return { machine, status: s };
}
