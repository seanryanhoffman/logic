import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { useEffect, useRef, useState } from 'react';
import { resetMachine, setTerminalSize, typeKeys, useGeneration, useMachine } from './useMachine';

// The sandbox's terminal. Phone keyboards have no Tab, Ctrl or arrow keys, so a row of them sits
// under the terminal.

const KEYS: [string, string][] = [
  ['Esc', '\x1b'],
  ['Tab', '\t'],
  ['Ctrl-C', '\x03'],
  ['↑', '\x1b[A'],
  ['↓', '\x1b[B'],
  ['←', '\x1b[D'],
  ['→', '\x1b[C'],
  ['~', '~'],
  ['/', '/'],
  ['|', '|'],
  ['-', '-'],
];

/** `onReset` gives the setup script to run again after Reset (a task's files). */
export function SandboxTerminal({ height = 18, onReset }: { height?: number; onReset?: () => string | undefined }) {
  const box = useRef<HTMLDivElement>(null);
  const term = useRef<Terminal | null>(null);
  const { machine, status } = useMachine();
  const generation = useGeneration();
  // Ctrl on the key row holds until the next key, since a phone can't press two at once.
  const [ctrl, setCtrl] = useState(false);
  const held = useRef(false);
  const hold = (on: boolean) => { held.current = on; setCtrl(on); };

  useEffect(() => {
    if (!box.current) return;
    const t = new Terminal({
      rows: height,
      // A phone gets a smaller font, for about 42 columns instead of 36.
      fontSize: window.innerWidth < 500 ? 12 : 14,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      cursorBlink: true,
      convertEol: false,
      theme: { background: '#0d0d0d', foreground: '#e5e5e5', cursor: '#f5f5f5', blue: '#5aaae8', green: '#7cc99a' },
    });
    const fit = new FitAddon();
    t.loadAddon(fit);
    t.open(box.current);
    let asked = 0;
    const resize = () => {
      // Only the columns follow the page: the box grows with its rows, so fitting those too would add
      // a row at every resize (a phone's address bar sliding away is one). Under 20 columns the page
      // is hidden or not laid out yet.
      const cols = fit.proposeDimensions()?.cols ?? 0;
      if (cols >= 20 && cols !== t.cols) t.resize(cols, height);
      // Written on the box once Linux knows the width: a program such as nano draws for it at its next key.
      const width = t.cols;
      const mine = ++asked;
      if (box.current) delete box.current.dataset.told;
      void setTerminalSize(width, t.rows).then(() => { if (box.current && mine === asked) box.current.dataset.told = String(width); });
    };
    resize();
    window.addEventListener('resize', resize);
    term.current = t;
    return () => {
      window.removeEventListener('resize', resize);
      t.dispose();
      term.current = null;
    };
  }, [height]);

  useEffect(() => {
    const t = term.current;
    if (!machine || !t) return;
    machine.attach((text) => t.write(text));
    const sub = t.onData((d) => {
      const key = held.current && /^[a-z]$/i.test(d) ? String.fromCharCode(d.toUpperCase().charCodeAt(0) - 64) : d;
      if (held.current) hold(false);
      typeKeys(key);
    });
    return () => {
      sub.dispose();
      machine.attach(null);
    };
  }, [machine]);

  // On first show and after every reset: a clean screen, the right size, and a fresh prompt.
  useEffect(() => {
    const t = term.current;
    if (!machine || !t) return;
    t.reset();
    void setTerminalSize(t.cols, t.rows).then(() => machine.type('\x0c'));
  }, [machine, generation]);

  const press = (seq: string) => {
    typeKeys(seq);
    term.current?.focus();
  };

  return (
    <div className="sandbox">
      <div className="sandbox-bar">
        <span className="muted small" role="status" data-testid="sandbox-status">
          {status.phase === 'loading' && 'Loading the sandbox…'}
          {status.phase === 'booting' && 'Starting Linux for the first time (this takes a few seconds, once)…'}
          {status.phase === 'resetting' && 'Resetting…'}
          {status.phase === 'ready' && 'Sandbox ready'}
          {status.phase === 'error' && `The sandbox couldn't start: ${status.message}`}
        </span>
        <button
          type="button"
          className="link"
          disabled={status.phase !== 'ready'}
          onClick={() => void resetMachine(onReset?.())}
        >
          Reset
        </button>
      </div>
      <div className="sandbox-term" ref={box} data-testid="terminal" onClick={() => term.current?.focus()} />
      <div className="sandbox-keys" role="toolbar" aria-label="Terminal keys">
        <button type="button" aria-pressed={ctrl} className={ctrl ? 'held' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => { hold(!ctrl); term.current?.focus(); }}>Ctrl</button>
        {KEYS.map(([label, seq]) => (
          <button key={label} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => press(seq)}>{label}</button>
        ))}
      </div>
    </div>
  );
}
