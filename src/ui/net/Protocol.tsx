import { useMemo, useState } from 'react';
import { check, movesOf, readProtocol, sayStep, startOf, step, type Finding, type Line, type Move, type Protocol, type ProtocolError, type Side, type Step, type World } from '../../net/protocol';
import { CodeEditor } from '../prolog/CodeEditor';
import { Rich } from '../study/Rich';

export const sayLine = (l: Line): string => {
  const x = [l.lose && 'lose messages', l.twice && 'double them', l.order && 'bring them in another order'].filter((s): s is string => !!s);
  const what = x.length ? `The line can ${x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0]}.` : 'Nothing goes wrong on this line.';
  return `${what}${l.patient ? ' Patience is lost only when nothing is on the way any more.' : ''}`;
};
export function ProtocolErrors({ errors, text }: { errors: readonly ProtocolError[]; text: string }) {
  const lines = text.split('\n');
  return <ul className="hint" role="status" data-testid="protocol-errors">{errors.slice(0, 3).map((e, i) => <li key={i}>Line {e.line}{lines[e.line - 1]?.trim() && <> (<code className="source">{lines[e.line - 1]!.trim()}</code>)</>}: <Rich text={e.message} /></li>)}</ul>;
}
export const Trace = ({ steps }: { steps: readonly Step[] }) => <ol className="moves" data-testid="trace">{steps.map((s, i) => <li key={i}><Rich text={sayStep(s)} />{s.wrong && <> <b className="error">{s.wrong}</b></>}</li>)}</ol>;

export function usePlay(p: Protocol) {
  const [past, setPast] = useState<{ world: World; step: Step | null }[]>([{ world: startOf(p), step: null }]);
  const now = past.at(-1)!;
  return {
    now, steps: past.flatMap((x) => x.step ?? []),
    go(m: Move): Step { const s = step(p, now.world, m); setPast([...past, { world: s.world, step: s }]); return s; },
    back: () => setPast(past.slice(0, -1)),
    again: () => setPast([{ world: startOf(p), step: null }]),
  };
}
/** Both sides, what's on the way between them, and all that can happen next. */
export function ProtocolBoard({ p, line, items, world, onMove }: { p: Protocol; line: Line; items: number; world: World; onMove?: (m: Move) => void }) {
  const moves = movesOf(p, line, items, world);
  const can = (f: (m: Move) => boolean) => moves.find(f);
  const button = (m: Move | undefined, label: string, id: string) => m && onMove && <button key={id} type="button" data-move={id} onClick={() => onMove(m)}>{label}</button>;
  const side = (s: Side, name: string) => (
    <div className="station">
      <p className="label">{name}</p><p><code className="source">{world[s]}</code></p>
      <p className="small muted">{s === 'sender' ? (world.item ? `busy with item ${world.item}` : 'nothing taken yet') : `${world.done} delivered`}</p>
      {s === 'sender' && button(can((m) => m.do === 'next'), 'Take the next item', 'next')}
      {button(can((m) => m.do === 'late' && m.side === s), 'Lose patience', `late-${s}`)}
    </div>
  );
  const way = (to: Side) => {
    const q = to === 'receiver' ? world.there : world.back;
    return (
      <div className="on-way">
        <p className="small muted">{to === 'receiver' ? 'To the receiver →' : '← To the sender'}</p>
        {q.length ? <ul>{q.map((m, i) => <li key={i}><code className="source">{m.name}{m.item ? <small> item {m.item}</small> : ''}</code>{(['arrive', 'lose', 'twice'] as const).map((d) => button(can((x) => x.do === d && x.to === to && x.at === i), d === 'arrive' ? 'Arrives' : d === 'lose' ? 'Lose it' : 'Double it', `${d}-${to}-${i}`))}</li>)}</ul> : <p className="muted small">nothing</p>}
      </div>
    );
  };
  return <div className="stations" data-testid="stations">{side('sender', 'Sender')}<div>{way('receiver')}{way('sender')}</div>{side('receiver', 'Receiver')}</div>;
}
export function FindingView({ found, items }: { found: Finding; items: number }) {
  return found.ok
    ? <p role="status" data-testid="finding"><b className="good">It holds.</b> With {items} items there are {found.seen.toLocaleString('en-US')} different situations, and in none of them does anything go wrong.</p>
    : <><p role="status" data-testid="finding"><b className="error">It breaks.</b> {found.says}</p>{found.trace && found.trace.length > 0 && <details open><summary>The shortest way there</summary><Trace steps={found.trace} /></details>}</>;
}

function Play({ p, line, items }: { p: Protocol; line: Line; items: number }) {
  const play = usePlay(p);
  const wrong = play.now.step?.wrong;
  return (
    <>
      <ProtocolBoard p={p} line={line} items={items} world={play.now.world} onMove={wrong ? undefined : play.go} />
      {play.steps.length > 0 && <Trace steps={play.steps} />}
      <div className="actions"><button type="button" disabled={!play.steps.length} onClick={play.back}>Back one step</button><button type="button" disabled={!play.steps.length} onClick={play.again}>Start over</button></div>
    </>
  );
}
const LINES: [keyof Line, string][] = [['lose', 'loses messages'], ['twice', 'doubles messages'], ['order', 'changes their order'], ['patient', 'patience lasts until nothing is on the way']];
/** A protocol to read, change, play by hand and check. */
export function LessonProtocol({ text: first, line: given = {}, items = 3, lab, onText }: { text: string; line?: Line; items?: number; lab?: boolean; onText?: (t: string) => void }) {
  const [text, setText] = useState(first);
  const [line, setLine] = useState(given);
  const [open, setOpen] = useState(!!lab);
  const [hand, setHand] = useState(false);
  const [found, setFound] = useState<Finding | null>(null);
  const { protocol, errors } = useMemo(() => readProtocol(text), [text]);
  const change = (t: string) => { setText(t); setFound(null); onText?.(t); };
  return (
    <>
      {open ? <CodeEditor lang="protocol" label="The protocol" testId="protocol-input" value={text} onChange={change} minRows={8} /> : <><pre className="commands source">{text}</pre><button type="button" className="link small" onClick={() => setOpen(true)}>Change it</button></>}
      <p className="label">The line</p>
      <div className="wrongs">{LINES.map(([k, name]) => <label key={k} className="check-row"><input type="checkbox" checked={!!line[k]} onChange={(e) => { setLine({ ...line, [k]: e.target.checked }); setFound(null); }} /><span>{name}</span></label>)}</div>
      {errors.length > 0 ? <ProtocolErrors errors={errors} text={text} /> : (
        <>
          <div className="actions"><button type="button" className="primary" onClick={() => setFound(check(protocol, line, items))}>Try everything</button><button type="button" aria-pressed={hand} onClick={() => setHand(!hand)}>{hand ? 'Stop playing' : 'Play it by hand'}</button></div>
          {found && <FindingView found={found} items={items} />}
          {hand && <Play key={text + JSON.stringify(line)} p={protocol} line={line} items={items} />}
        </>
      )}
    </>
  );
}
