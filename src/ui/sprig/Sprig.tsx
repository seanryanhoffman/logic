import { useMemo, useState } from 'react';
import { build, runBy, understand, type Tongue, type Way } from '../../sprig';
import { treeOf } from '../../sprig/draw';
import { wordsOf } from '../../sprig/read';
import { piecesOf } from '../../sprig/spati';
import type { Ran } from '../../sprig/run';
import { stemText, toStem } from '../../sprig/stem';
import { better, show as showThree, toThree } from '../../sprig/three';
import { toTwig, twigText } from '../../sprig/totwig';
import { window as look } from '../../sprig/window';
import { TreeView } from '../automata/Trees';
import { Screen, TwigBoard } from '../chips/TwigBoard';
import { CodeEditor } from '../prolog/CodeEditor';
import { SprigCode, SprigErrors } from './Code';
import { StemBoard } from './StemBoard';
import { ThreeView } from './ThreeView';

export const STAGES = { words: 'Words', tree: 'Tree', stem: 'Stack machine', twig: 'Twig', window: 'Small window', three: 'Names', fast: 'Fast Twig' } as const;
export type Stage = keyof typeof STAGES;
export const MOST_STEPS = 3_000_000;

/** What a program did: what it printed, its dots, and why it stopped. */
export function Did({ ran }: { ran: Pick<Ran, 'out' | 'screen'> & { error: { message: string; at?: { line: number } } | null } }) {
  return (
    <div role="status" data-testid="sprig-did">
      {ran.out && <pre className="py-screen" data-testid="sprig-out">{ran.out}</pre>}
      {ran.screen.some(Boolean) && <Screen rows={ran.screen} />}
      {ran.error && <p className="hint">{ran.error.at ? `Line ${ran.error.at.line}: ` : ''}{ran.error.message}</p>}
      {!ran.out && !ran.error && !ran.screen.some(Boolean) && <p className="muted small">It prints nothing.</p>}
    </div>
  );
}

/** One program at one stage of its way to the machine. */
export function StageView({ text, stage, tongue }: { text: string; stage: Stage; tongue?: Tongue }) {
  const u = useMemo(() => understand(text, tongue), [text, tongue]);
  const seen = useMemo(() => {
    if (!u.program) return null;
    const stem = toStem(u.program, u.checked!.prints);
    switch (stage) {
      case 'stem': return stemText(stem);
      case 'twig': return twigText(toTwig(stem));
      case 'window': return twigText(look(toTwig(stem)).lines);
      case 'fast': return twigText(build(u.program, u.checked!, 'fast').lines);
      default: return '';
    }
  }, [u, stage]);
  if (!u.program) return <SprigErrors errors={u.errors} text={text} />;
  switch (stage) {
    case 'words': if (tongue === 'spati') return <div className="taps still">{piecesOf(text).filter((w) => w.text).map((w, i) => <span key={i} className="word key">{w.raw}</span>)}</div>;
      return <div className="taps still">{wordsOf(text).filter((w) => w.kind !== 'end').map((w, i) => <span key={i} className={`word ${w.kind}`}>{w.kind === 'text' ? `"${w.text}"` : w.kind === 'char' ? `'${w.text}'` : w.text}</span>)}</div>;
    case 'tree': return <TreeView tree={treeOf(u.program)} />;
    case 'stem': return <StemBoard key={seen} text={seen!} />;
    case 'three': return <>{toThree(toStem(u.program, u.checked!.prints)).map((b) => <div key={b.name}><p className="label">{b.name}{b.params.length ? `(${b.params.join(', ')})` : ''}</p><ThreeView code={better(b.code).map(showThree)} show="needed" /></div>)}</>;
    default: return <TwigBoard key={seen} text={seen!} show={/\b(un)?dot\(|\bmokca\b/.test(text) ? ['screen'] : []} />;
  }
}

/** A program with tabs for its stages. */
export function Stages({ text, stages, tongue }: { text: string; stages: readonly Stage[]; tongue?: Tongue }) {
  const [at, setAt] = useState<Stage>(stages[0]!);
  const stage = stages.includes(at) ? at : stages[0]!;
  return (
    <>
      {stages.length > 1 && <div className="tabs" role="tablist" aria-label="Stages">{stages.map((s) => <button key={s} type="button" role="tab" aria-selected={s === stage} className={s === stage ? 'on' : ''} onClick={() => setAt(s)}>{STAGES[s]}</button>)}</div>}
      <StageView text={text} stage={stage} tongue={tongue} />
    </>
  );
}

const WAYS: [Way, string][] = [['tree', 'Walking the tree'], ['stem', 'Stack machine'], ['twig', 'Twig'], ['window', 'Twig, small window'], ['fast', 'Twig, registers']];
/** How many steps each way takes, and how long the program is. */
export function Compare({ text, tongue }: { text: string; tongue?: Tongue }) {
  const rows = useMemo(() => {
    const u = understand(text, tongue);
    if (!u.program) return null;
    return WAYS.map(([w, name]) => ({ name, ran: runBy(w, u.program!, u.checked!, MOST_STEPS), words: w === 'tree' ? null : w === 'stem' ? toStem(u.program!, u.checked!.prints).filter((i) => i.op !== 'fn' && i.op !== 'label').length : build(u.program!, u.checked!, w).words.length }));
  }, [text, tongue]);
  if (!rows) return null;
  return (
    <div className="table-wrap">
      <table className="truth compare" data-testid="compare">
        <thead><tr><th>Way</th><th>Steps</th><th>Instructions</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.ran.steps >= MOST_STEPS ? `over ${MOST_STEPS.toLocaleString('en')}` : r.ran.steps.toLocaleString('en')}</td><td>{r.words ?? '–'}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

export function SprigPlayground({ text: first, onText, stages, keyHeld, lab, tongue }: { text: string; tongue?: Tongue; onText?: (s: string) => void; stages?: readonly Stage[]; keyHeld?: number; lab?: boolean }) {
  const [text, setText] = useState(first);
  const [ran, setRan] = useState<{ text: string; ran: Ran } | null>(null);
  const u = useMemo(() => understand(text, tongue), [text, tongue]);
  const [tried, setTried] = useState(false);
  const [compare, setCompare] = useState(false);
  const run = () => { setTried(true); setRan(u.program ? { text, ran: runBy('tree', u.program, u.checked!, MOST_STEPS, keyHeld) } : null); };
  const now = ran?.text === text ? ran.ran : null;
  return (
    <div className="playground">
      <CodeEditor lang={tongue ?? 'sprig'} label="Your program" testId="sprig-input" value={text} onChange={(v) => { setText(v); onText?.(v); setTried(false); setCompare(false); }} />
      <div className="actions">
        <button type="button" className="primary" disabled={!text.trim()} onClick={run}>Run</button>
        {lab && now && !now.error && <button type="button" onClick={() => setCompare(!compare)}>{compare ? 'Hide the steps' : 'How many steps?'}</button>}
      </div>
      {tried && !u.program && <SprigErrors errors={u.errors} text={text} />}
      {now && <Did ran={now} />}
      {compare && now && <Compare text={text} tongue={tongue} />}
      {stages && u.program && (tried || !lab) && <Stages key={text} text={text} stages={stages} tongue={tongue} />}
    </div>
  );
}

/** A program in a lesson, with what it prints; "Try it" opens it for changing. */
export function LessonSprig({ sprig, tongue, out, error, show, key_ }: { sprig: string[]; tongue?: Tongue; out?: string; error?: string; show?: Stage[]; key_?: number }) {
  const [open, setOpen] = useState(false);
  const text = sprig.join('\n');
  const u = useMemo(() => understand(text, tongue), [text, tongue]);
  if (open) return <><SprigPlayground text={text} tongue={tongue} stages={show} keyHeld={key_} /><button type="button" className="link small" onClick={() => setOpen(false)}>Back to the example</button></>;
  return (
    <>
      <SprigCode text={text} tongue={tongue} />
      {error !== undefined && !u.program && <SprigErrors errors={u.errors} text={text} />}
      {error !== undefined && u.program && <p className="hint">{error}</p>}
      {out !== undefined && out !== '' && <pre className="py-screen quiet">{out}</pre>}
      {show && u.program && <Stages text={text} stages={show} tongue={tongue} />}
      <button type="button" className="link small" onClick={() => setOpen(true)}>Try it</button>
    </>
  );
}
