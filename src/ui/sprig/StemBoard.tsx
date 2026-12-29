import { useMemo, useState } from 'react';
import { readStem } from '../../sprig/stem';
import { stemWith } from '../../sprig/cards';
import { shown, type Value } from '../../sprig/run';
import { Screen } from '../chips/TwigBoard';
import { SprigErrors } from './Code';

/** Long lists are cut in the middle of the board; the program still has all of them. */
const brief = (v: Value): string => { const s = shown(v); return s.length > 40 && Array.isArray(v) ? `[${v.slice(0, 8).map(shown).join(', ').slice(0, 34)}, … ${v.length} in all]` : s; };

/** What lies on the stack, the top at the top. */
export function Pile({ stack, label = 'Stack' }: { stack: readonly string[]; label?: string }) {
  return (
    <div className="pile" role="img" aria-label={`${label}, top first: ${stack.length ? [...stack].reverse().join(', ') : 'empty'}`}>
      <ul>{[...stack].reverse().map((v, i) => <li key={stack.length - i}>{v}</li>)}{!stack.length && <li className="empty">empty</li>}</ul>
      <span>{label}</span>
    </div>
  );
}

/** The stack machine at work, a step at a time, forwards and back. */
export function StemBoard({ text, slots = [], names = [] }: { text: string; slots?: readonly number[]; names?: readonly string[] }) {
  const key = slots.join();
  const { errors } = useMemo(() => readStem(text), [text]);
  const [at, setAt] = useState(0);
  const m = useMemo(() => {
    if (errors.length) return null;
    const x = stemWith(text, key ? key.split(',').map(Number) : []);
    for (let i = 0; i < at && !x.halted; i++) x.step();
    return x;
  }, [text, key, at, errors]);
  const total = useMemo(() => (errors.length ? 0 : stemWith(text, key ? key.split(',').map(Number) : []).run(20_000).steps), [text, key, errors]);
  if (!m) return <SprigErrors errors={errors} text={text} />;
  const now = m.halted ? undefined : m.code[m.pc]?.at?.line;
  const f = m.frames.at(-1)!;
  return (
    <div className="twig stem" data-testid="stem">
      <ol className="twig-program">
        {text.split('\n').map((l, i) => (l.trim() ? <li key={i} className={now === i + 1 ? 'now' : ''} ref={(el) => { if (el && now === i + 1 && el.parentElement) { const p = el.parentElement; if (el.offsetTop < p.scrollTop || el.offsetTop + el.offsetHeight > p.scrollTop + p.clientHeight) p.scrollTop = el.offsetTop - p.clientHeight / 2; } }}><span className="pc">{i + 1}</span><code>{l}</code></li> : null))}
      </ol>
      <div className="stem-state">
        <Pile stack={m.stack.map(brief)} />
        <div className="twig-state">
          {f.slots.length > 0 && <div className="twig-regs">{f.slots.map((v, i) => <div key={i}><span>{names[i] ?? `slot ${i}`}</span><b>{brief(v)}</b></div>)}</div>}
          {m.frames.length > 1 && <p className="muted small">{m.frames.length - 1} {m.frames.length === 2 ? 'call is' : 'calls are'} open.</p>}
          {m.out && <pre className="py-screen" data-testid="stem-out">{m.out}</pre>}
          {m.screen.some(Boolean) && <Screen rows={m.screen} />}
          {m.error && <p className="hint" role="status">{m.error.message}</p>}
        </div>
      </div>
      <div className="actions tight">
        <button type="button" disabled={!at} onClick={() => setAt(at - 1)}>Back</button>
        <button type="button" className="primary" disabled={m.halted} onClick={() => setAt(at + 1)}>Step</button>
        <button type="button" disabled={m.halted} onClick={() => setAt(total)}>To the end</button>
        <button type="button" className="link" disabled={!at} onClick={() => setAt(0)}>Start again</button>
      </div>
      <p className="muted small" role="status">{m.steps.toLocaleString('en')} {m.steps === 1 ? 'step' : 'steps'}{m.halted ? '. It has stopped.' : '.'}</p>
    </div>
  );
}
