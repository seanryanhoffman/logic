import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TwigGiven } from '../../engine/types';
import { make } from '../../chips/hdl';
import { load, placeName, seen } from '../../chips/judge';
import { LIBRARY, sourceOf } from '../../chips/library';
import { assemble, KEY, SCREEN, signed, Twig, type AsmError } from '../../chips/twig';
import { CodeEditor } from '../prolog/CodeEditor';
import { Rich } from '../study/Rich';

export function AsmErrors({ errors, text }: { errors: readonly AsmError[]; text: string }) {
  return (
    <div className="pl-notes" data-testid="program-notes">
      {errors.slice(0, 3).map((e, i) => <div key={i}><p className="small"><strong>Line {e.line}. </strong><code className="source">{text.split('\n')[e.line - 1]?.trim()}</code></p><p><Rich text={e.message} /></p></div>)}
      {errors.length > 3 && <p className="muted small">And {errors.length - 3} more.</p>}
    </div>
  );
}

/** The dots of the screen: the leftmost bit of a word is the leftmost dot. */
export function Screen({ rows }: { rows: readonly number[] }) {
  return (
    <svg className="twig-screen" viewBox="0 0 160 160" role="img" aria-label={`The screen: ${rows.reduce((n, w) => n + w.toString(2).replace(/0/g, '').length, 0)} dots are lit`} data-testid="twig-screen">
      {rows.flatMap((w, y) => Array.from({ length: 16 }, (_, x) => ((w >> (15 - x)) & 1 ? <rect key={`${x}.${y}`} x={x * 10 + 0.5} y={y * 10 + 0.5} width={9} height={9} rx={1.5} /> : null)))}
    </svg>
  );
}

/** What a program starts with, in words. */
export function Given({ given }: { given?: TwigGiven }) {
  const parts = [
    ...Object.entries(given?.regs ?? {}).map(([r, v]) => `\`${r}\` = ${v}`),
    ...Object.entries(given?.mem ?? {}).map(([at, vs]) => (vs.length === 1 ? `memory ${at} = ${vs[0]}` : `memory ${at} to ${Number(at) + vs.length - 1} = ${vs.join(', ')}`)),
    ...(given?.key ? [`the key held down is ${given.key}`] : []),
  ];
  return parts.length ? <p className="muted small" data-testid="given"><Rich text={`It starts with ${parts.join('; ')}. Everything else is 0.`} /></p> : null;
}

const KEYS: [string, number, string][] = [['←', 27, 'Left'], ['↑', 24, 'Up'], ['↓', 25, 'Down'], ['→', 26, 'Right'], ['space', 32, 'Space']];
const ARROWS: Record<string, number> = { ArrowUp: 24, ArrowDown: 25, ArrowRight: 26, ArrowLeft: 27 };

/** Twig at work: its program with the next instruction marked, its registers, and the memory that's in use. */
export function TwigBoard({ text, given, show = [], lab }: { text: string; given?: TwigGiven; show?: string[]; lab?: boolean }) {
  const program = useMemo(() => assemble(text), [text]);
  const key = JSON.stringify(given ?? null);
  const start = useCallback(() => load(program.words, JSON.parse(key) as TwigGiven | null ?? undefined), [program, key]);
  const m = useRef<Twig>(null!);
  if (!m.current || m.current.words !== program.words) m.current = start();
  const [, setBeat] = useState(0);
  const [running, setRunning] = useState(false);
  const [changed, setChanged] = useState<string[]>([]);
  const [says, setSays] = useState('');
  const [pace, setPace] = useState(500);
  const redraw = () => setBeat((n) => n + 1);
  const usesKey = useMemo(() => /\bload\b.*\[\s*(r0\s*)?-\s*1\s*\]/.test(text), [text]);
  const usesScreen = show.includes('screen') || m.current.screen().some(Boolean);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (!running) return;
    let on = true;
    const go = () => {
      if (!on) return;
      m.current.run(pace);
      redraw();
      if (m.current.halted) setRunning(false);
      else requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
    return () => { on = false; };
  }, [running, pace]);
  useEffect(() => {
    if (!usesKey || !running) return;
    const down = (e: KeyboardEvent) => { const k = ARROWS[e.key] ?? (e.key.length === 1 ? e.key.charCodeAt(0) : 0); if (k) { m.current.key = k; e.preventDefault(); } };
    const up = () => { m.current.key = 0; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [usesKey, running]);
  const at = program.lines[m.current.pc];
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>('.now');
    if (el && list.current && !running) list.current.scrollTop = el.offsetTop - list.current.clientHeight / 2;
  }, [at, running]);

  if (program.errors.length) return <AsmErrors errors={program.errors} text={text} />;
  const step = () => {
    const before = [...m.current.r];
    m.current.step();
    setChanged([...m.current.r].flatMap((v, i) => (v !== before[i] ? [`r${i}`] : [])));
    redraw();
  };
  const again = () => { m.current = start(); setRunning(false); setChanged([]); setSays(''); redraw(); };
  const used = [1, 2, 3, 4, 5, 6, 7].filter((i) => lab || new RegExp(`\\br${i}\\b`).test(text) || given?.regs?.[`r${i}`] !== undefined);
  const onGates = () => {
    const c = make(sourceOf('Computer'), LIBRARY);
    const own = start();
    c.memories.find((x) => x.kind === 'Rom')!.words.set(program.words);
    const ram = c.memories.find((x) => x.kind === 'Ram')!.words;
    ram.set(own.mem);
    if (given?.regs) { setSays('This program starts with something in its registers. The gates start with none.'); return; }
    c.settle();
    // Running past the end isn't a step, so the gates don't take it either.
    for (let done = 0; done < 20_000 && !own.halted; done++) { own.step(); if (own.steps > done) c.tick(); }
    const same = ram.every((w, i) => i >= KEY - 1 || w === own.mem[i]);
    setSays(`${same ? 'The gates agree' : 'The gates give something else'}: ${c.nands.toLocaleString('en')} NAND gates and ${c.dffs} flip-flops ran ${own.steps.toLocaleString('en')} ${own.steps === 1 ? 'instruction' : 'instructions'}${same ? ', and the memory is the same' : ''}.`);
  };
  const touched = m.current.touched;
  const lines = text.split('\n');
  return (
    <div className="twig" data-testid="twig">
      <ol className="twig-program" ref={list}>
        {lines.map((l, i) => {
          const pc = program.lines.indexOf(i + 1);
          return l.trim() ? <li key={i} className={at === i + 1 && !m.current.halted ? 'now' : ''}><span className="pc">{pc < 0 ? '' : pc}</span><code>{l}</code></li> : null;
        })}
      </ol>
      <div className="twig-state">
        <div className="twig-regs">{used.map((i) => <div key={i} className={changed.includes(`r${i}`) ? 'changed' : ''}><span>r{i}</span><b>{signed(m.current.r[i]!)}</b></div>)}</div>
        {show.filter((p) => !/^(r\d|text|screen)$/.test(p)).map((p) => <p key={p} className="small twig-mem"><span className="muted">{placeName(p).replace(/^m/, 'M')}: </span><code className="source">{seen(m.current, p)}</code></p>)}
        {touched !== null && touched < SCREEN && <p className="muted small">Stored {signed(m.current.mem[touched]!)} in memory {touched}.</p>}
        {m.current.text && <pre className="py-screen" data-testid="twig-text">{m.current.text}</pre>}
        {usesScreen && <Screen rows={m.current.screen()} />}
        {usesKey && (
          <div className="twig-keys" role="group" aria-label="Keys to hold down">
            {KEYS.map(([label, code, name]) => <button key={code} type="button" aria-label={name} onPointerDown={() => { m.current.key = code; }} onPointerUp={() => { m.current.key = 0; }} onPointerLeave={() => { m.current.key = 0; }} onContextMenu={(e) => e.preventDefault()}>{label}</button>)}
          </div>
        )}
      </div>
      <div className="actions tight">
        <button type="button" disabled={running || m.current.halted} onClick={step}>Step</button>
        <button type="button" className="primary" disabled={!running && m.current.halted} onClick={() => { setChanged([]); setRunning(!running); }}>{running ? 'Pause' : 'Run'}</button>
        <button type="button" className="link" disabled={!m.current.steps} onClick={again}>Start again</button>
        {lab && <label className="twig-pace small">Speed <select value={pace} onChange={(e) => setPace(Number(e.target.value))}><option value={1}>slow</option><option value={500}>normal</option><option value={20000}>fast</option></select></label>}
      </div>
      <p className="muted small" role="status">{m.current.steps.toLocaleString('en')} {m.current.steps === 1 ? 'step' : 'steps'}{m.current.halted ? '. It has stopped.' : '.'}{lab && m.current.halted && m.current.steps < 20_000 && !usesKey && !says && <> <button type="button" className="link small" onClick={onGates}>Run it on the gates too</button></>}</p>
      {says && <p className="small" data-testid="on-gates">{says}</p>}
    </div>
  );
}

/** A program to write and run. */
export function TwigPlayground({ text: first, onText, given, show, lab }: { text: string; onText?: (s: string) => void; given?: TwigGiven; show?: string[]; lab?: boolean }) {
  const [text, setText] = useState(first);
  const [open, setOpen] = useState(false);
  return (
    <div className="playground">
      {open || lab ? <CodeEditor lang="twig" label="Program" testId="twig-input" value={text} onChange={(s) => { setText(s); onText?.(s); }} /> : null}
      <Given given={given} />
      {text.trim() && <TwigBoard key={text} text={text} given={given} show={show} lab={lab} />}
      {!lab && !open && <button type="button" className="link small" onClick={() => setOpen(true)}>Change it</button>}
    </div>
  );
}
