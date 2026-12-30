import type { V86 } from 'v86';

// The practice Linux computer: v86 running the kernel built by sandbox/build.sh. The learner's
// terminal is the first serial port; a hidden task checker runs as root on the second (see
// sandbox/overlay/sbin/checkd). This module is shared by the app and by scripts/sandbox-check.mjs,
// so it takes its file locations and the V86 class from the caller.

export interface MachineFiles {
  V86: typeof V86;
  wasm: string;
  bios: ArrayBuffer;
  vgaBios: ArrayBuffer;
  kernel: ArrayBuffer;
  /** A saved state to resume from instead of booting. */
  state?: ArrayBuffer;
}

export interface CheckResult {
  passed: boolean;
  /** What the check script printed: its explanation when the task isn't done yet. */
  output: string;
}

const CMDLINE = 'console=ttyS0 quiet loglevel=3 tsc=reliable random.trust_cpu=on';
/** The learner's prompt ends like this once bash is ready for input. */
const PROMPT = /learner@sandbox:[^\n]*\$ $/;

/** Finds the learner's newest bash, so checks can ask which folder the learner is in. Uses `read`,
 *  which is built in, because starting a program for every process would double a check's time. */
const PREAMBLE = [
  'LEARNER_UID=$(id -u learner)',
  'SHELL_PID=$(for p in /proc/[0-9]*; do read -r comm 2>/dev/null < $p/comm && [ "$comm" = bash ] && [ "$(awk \'/^Uid:/{print $2}\' $p/status 2>/dev/null)" = "$LEARNER_UID" ] && echo ${p#/proc/}; done | sort -n | tail -1)',
  'SHELL_CWD=$(readlink /proc/$SHELL_PID/cwd 2>/dev/null)',
].join('\n');

const toB64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const fromB64 = (s: string) => (s === '-' ? '' : new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))));

export class Machine {
  readonly emulator: V86;
  private line = '';
  private screenTail = '';
  private checks = new Map<string, (r: { code: number; output: string }) => void>();
  private seq = 0;
  /** Resolves once the machine can answer. Whatever is sent to it before that is lost. */
  readonly up: Promise<void>;
  private onScreen: ((text: string) => void) | null = null;
  private promptWaiters: (() => void)[] = [];
  /** Set while a saved state is being loaded; checks wait for it, since the old machine can't answer. */
  private restoring: Promise<void> | null = null;

  constructor(files: MachineFiles) {
    let markReady!: () => void;
    this.up = new Promise((r) => (markReady = r));
    this.emulator = new files.V86({
      wasm_path: files.wasm,
      memory_size: 64 * 1024 * 1024,
      vga_memory_size: 2 * 1024 * 1024,
      bios: { buffer: files.bios },
      vga_bios: { buffer: files.vgaBios },
      bzimage: { buffer: files.kernel },
      cmdline: CMDLINE,
      initial_state: files.state ? { buffer: files.state } : undefined,
      uart1: true,
      autostart: true,
      disable_keyboard: true,
      disable_mouse: true,
      disable_speaker: true,
      screen_container: null,
    } as ConstructorParameters<typeof V86>[0]);
    // A saved state is only in place at this event: v86 loads it after the constructor is done.
    if (files.state) this.emulator.add_listener('emulator-loaded', () => markReady());
    // Tell both serial lines a terminal is connected, or Linux reads the missing carrier as a hang-up.
    this.emulator.add_listener('emulator-ready', () => {
      this.emulator.serial_set_carrier_detect(0, true);
      this.emulator.serial_set_carrier_detect(1, true);
    });
    const decoder = new TextDecoder();
    this.emulator.add_listener('serial0-output-byte', (byte: number) => {
      const ch = decoder.decode(new Uint8Array([byte]), { stream: true });
      this.onScreen?.(ch);
      this.screenTail = (this.screenTail + ch).slice(-200);
      if (PROMPT.test(this.screenTail.replace(/\x1b\[[0-9;]*m/g, ''))) {
        const waiters = this.promptWaiters;
        this.promptWaiters = [];
        waiters.forEach((w) => w());
      }
    });
    this.emulator.add_listener('serial1-output-byte', (byte: number) => {
      const ch = String.fromCharCode(byte);
      if (ch !== '\n') {
        if (ch !== '\r') this.line += ch;
        return;
      }
      const m = /@@ (\S+) (\d+) (\S*)/.exec(this.line);
      this.line = '';
      if (!m) return;
      if (m[1] === 'ready') return markReady();
      const done = this.checks.get(m[1]);
      this.checks.delete(m[1]);
      done?.({ code: Number(m[2]), output: fromB64(m[3] || '-') });
    });
  }

  /** Where the learner's terminal output goes. */
  attach(write: ((text: string) => void) | null): void {
    this.onScreen = write;
  }

  /** Keys the learner typed. */
  type(text: string): void {
    this.emulator.serial0_send(text);
  }

  /** Resolves the next time the learner's prompt is on screen. */
  prompt(): Promise<void> {
    return new Promise((r) => this.promptWaiters.push(r));
  }

  /** Runs a check script as root in the learner's home folder. Exit code 0 means done. */
  async run(script: string, timeoutMs = 15_000): Promise<{ code: number; output: string }> {
    await this.up;
    while (this.restoring) await this.restoring;
    const id = `c${++this.seq}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.checks.delete(id);
        reject(new Error('The sandbox took too long to answer. Try Reset.'));
      }, timeoutMs);
      this.checks.set(id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      this.emulator.serial_send_bytes(1, new TextEncoder().encode(`${id} ${toB64(script)}\n`));
    });
  }

  /** Runs a task's check, with $SHELL_CWD set to the folder the learner's shell is in. */
  async check(script: string): Promise<CheckResult> {
    const r = await this.run(`${PREAMBLE}\n${script}`, 45_000);
    return { passed: r.code === 0, output: r.output.trim() };
  }

  /** Runs a task's setup as root in the learner's home folder, then gives the learner everything there. */
  async setup(script: string): Promise<void> {
    const r = await this.run(`cd /home/learner\n${script}\nstatus=$?\nchown -R learner:learner /home/learner\nexit $status`, 90_000);
    if (r.code !== 0) throw new Error(`The task's setup failed: ${r.output.trim() || `exit ${r.code}`}`);
  }

  private size: [cols: number, rows: number] | null = null;

  /** Tells a freshly restored machine the terminal's size, which its saved state doesn't know. */
  async resizeAgain(): Promise<void> {
    if (this.size) await this.resize(...this.size);
  }

  /** Tells Linux the terminal's size; bash and nano redraw to fit. */
  async resize(cols: number, rows: number): Promise<void> {
    if (!(cols > 0 && rows > 0)) return;
    this.size = [cols, rows];
    await this.run(`stty -F /dev/ttyS0 rows ${Math.floor(rows)} cols ${Math.floor(cols)}`).catch(() => undefined);
  }

  save(): Promise<ArrayBuffer> {
    return this.emulator.save_state();
  }

  async restore(state: ArrayBuffer): Promise<void> {
    while (this.restoring) await this.restoring;
    const settle = () => {
      for (const done of this.checks.values()) done({ code: 1, output: 'The sandbox was reset. Try again.' });
      this.checks.clear();
    };
    this.restoring = (async () => {
      settle();
      await this.emulator.restore_state(state);
      this.line = '';
      this.screenTail = '';
      settle(); // anything sent while loading went to the old machine
    })();
    try {
      await this.restoring;
    } finally {
      this.restoring = null;
    }
  }

  destroy(): void {
    void this.emulator.destroy();
  }
}
