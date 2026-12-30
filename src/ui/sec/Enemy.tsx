import { useEffect, useMemo, useRef, useState } from 'react';
import { ENEMY, fits, give, known, readProto, say, sayAct, searching, SERVER, waits, worldWith, type Act, type Proto, type ProtoError, type Search, type Term, type World } from '../../sec/enemy';
import { CodeEditor } from '../prolog/CodeEditor';
import { Rich } from '../study/Rich';

export function ProtoErrors({ errors, text }: { errors: readonly ProtoError[]; text: string }) {
  const lines = text.split('\n');
  return <ul className="hint" role="status" data-testid="proto-errors">{errors.slice(0, 3).map((e, i) => <li key={i}>Line {e.line}{lines[e.line - 1]?.trim() && <> (<code className="source">{lines[e.line - 1]!.trim()}</code>)</>}: <Rich text={e.message} /></li>)}</ul>;
}
/** Steps in which nothing is sent and nobody is told anything don't help anybody who reads. */
const worthTelling = (a: Act) => a.do === 'give' || a.sends.length > 0;
export const Story = ({ acts, world }: { acts: readonly Act[]; world: World }) => <ol className="moves" data-testid="story">{acts.filter(worthTelling).map((a, i) => <li key={i}><Rich text={sayAct(a, world)} /></li>)}</ol>;

/** Searches bit by bit, so that the screen stays alive. */
export function useSearch() {
  const [state, setState] = useState<{ seen: number } | { found: Search } | null>(null);
  const turn = useRef(0);
  useEffect(() => () => { turn.current++; }, []);
  return {
    seen: state && 'seen' in state ? state.seen : null, found: state && 'found' in state ? state.found : null,
    clear: () => { turn.current++; setState(null); },
    go(p: Proto, runs?: number): Promise<Search | null> {
      const me = ++turn.current, s = searching(p, { runs });
      setState({ seen: 0 });
      return new Promise((done) => {
        const on = () => {
          if (me !== turn.current) return done(null);
          for (const end = performance.now() + 40; ;) {
            const x = s.next();
            if (x.done) { setState({ found: x.value }); return done(x.value); }
            if (performance.now() > end) { setState({ seen: x.value }); break; }
          }
          setTimeout(on, 0);
        };
        setTimeout(on, 0);
      });
    },
  };
}
export function FoundView({ found: f }: { found: Search }) {
  if (f.attack) return (
    <div data-testid="found">
      <p><b className="error">The enemy gets through.</b> <Rich text={f.attack.broken.says} /> So <code className="source">{f.attack.broken.goal.text}</code> doesn’t hold.</p>
      <details open><summary>The shortest way there</summary><Story acts={f.attack.acts} world={f.attack.world} /></details>
    </div>
  );
  return <p data-testid="found"><b className="good">No attack{f.whole ? '' : ' so far'}.</b> With {f.runs} conversations at once there are {f.whole ? '' : 'more than '}{(f.whole ? f.seen : f.seen - 1).toLocaleString('en-US')} different situations, {f.whole ? 'and in none of them the enemy gets anywhere.' : 'and that’s where the search stopped.'}</p>;
}
export const Searching = ({ seen }: { seen: number | null }) => (seen === null ? null : <p className="muted small" role="status">Trying everything the enemy could do… {seen.toLocaleString('en-US')} situations</p>);

// ---------- playing the enemy ----------

interface State { world: World; acts: Act[] }
export function useEnemy(p: Proto, only: readonly string[]) {
  const first = useMemo<State>(() => worldWith(p, only), [p, only]);
  const [past, setPast] = useState<State[]>([]);
  const now = past.at(-1) ?? first;
  return {
    now, moves: past.length,
    give(i: number, x: Term): State | null { const g = give(p, now.world, i, x); if (!g) return null; const s = { world: g.world, acts: [...now.acts, g.act] }; setPast([...past, s]); return s; },
    back: () => setPast(past.slice(0, -1)), again: () => setPast([]),
  };
}
const SHOWN = 8;
export function EnemyBoard({ p, world, onGive }: { p: Proto; world: World; onGive?: (run: number, x: Term) => void }) {
  const [all, setAll] = useState(false);
  const has = known(world).filter((x) => !(x.t === 'a' && (x.type === 'name' || x.type === 'word' || x.n === 'z')));
  return (
    <div data-testid="enemy-board">
      <p className="label">What you have</p>
      <p className="tokens">{has.map((x) => <code key={x.s} className="source">{say(x, world)}</code>)}</p>
      <p className="muted small"><code className="source">Ne</code> and <code className="source">Ke</code> are a number and a key you made up yourself. You also have your own keys, and everybody’s public ones.</p>
      {world.runs.map((r, i) => {
        const w = waits(p, r), partner = p.roles.filter((x) => x !== r.role && x !== SERVER).map((x) => r.vals.get(x)?.s).filter((x): x is string => !!x);
        const can = w && onGive ? fits(p, world, i) : [];
        // What was already sent stands first: passing it on is the simplest thing to do.
        const ways = [...can.filter((x) => world.sent.some((y) => y.s === x.s)), ...can.filter((x) => !world.sent.some((y) => y.s === x.s))];
        return (
          <div key={i} className="person">
            <p><code className="source">{r.agent}</code> <span className="small muted">{r.role === SERVER ? 'the server' : partner.length ? <>{w ? 'talks' : 'is done, and has talked'}, as it thinks, to {partner.map((n) => <code key={n} className="source">{n}</code>)}{partner.includes(ENEMY) && ' (that’s you)'}</> : 'hasn’t heard from anybody'}</span></p>
            {w && <p className="small muted">{partner.length || r.role === SERVER ? 'waits' : 'would answer'} for <code className="source">{w.term.s}</code></p>}
            {w && onGive && (ways.length ? <div className="gives">{(all ? ways : ways.slice(0, SHOWN)).map((x) => <button key={x.s} type="button" data-give={say(x, world)} onClick={() => onGive(i, x)}><code className="source">{say(x, world)}</code>{world.sent.some((y) => y.s === x.s) && <small> sent before</small>}</button>)}{!all && ways.length > SHOWN && <button type="button" className="link" onClick={() => setAll(true)}>{ways.length - SHOWN} more</button>}</div> : <p className="muted small">You have nothing it would accept.</p>)}
          </div>
        );
      })}
    </div>
  );
}

/** A protocol to read, change and attack. */
export function LessonEnemy({ text: first, runs, lab, onText }: { text: string; runs?: number; lab?: boolean; onText?: (t: string) => void }) {
  const [text, setText] = useState(first);
  const [open, setOpen] = useState(!!lab);
  const { proto, errors } = useMemo(() => readProto(text), [text]);
  const s = useSearch();
  return (
    <>
      {open ? <CodeEditor lang="protocol" label="The protocol, and what has to hold" testId="proto-input" value={text} minRows={6} signs={['->', '{', '}', 'pk(', 'sk(', 'k(']} onChange={(v) => { setText(v); s.clear(); onText?.(v); }} /> : <><pre className="commands source">{text}</pre><button type="button" className="link small" onClick={() => setOpen(true)}>Change it</button></>}
      {errors.length > 0 ? <ProtoErrors errors={errors} text={text} /> : (
        <>
          <div className="actions"><button type="button" className="primary" disabled={s.seen !== null || !proto.goals.length} onClick={() => void s.go(proto, runs)}>Look for an attack</button></div>
          {!proto.goals.length && <p className="muted small">Say what has to hold, for instance <code className="source">secret Nb</code> or <code className="source">B knows A</code>.</p>}
          <Searching seen={s.seen} />
          {s.found && <FoundView found={s.found} />}
        </>
      )}
    </>
  );
}
