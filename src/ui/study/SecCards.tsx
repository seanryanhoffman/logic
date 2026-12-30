import { useMemo, useState } from 'react';
import type { CrackCard, DefendCard, FillCard, IntruderCard, SecureCard, WallCard } from '../../engine/types';
import { afterSearch, beforeSearch, cannotUse, judgeDefend, judgeFill, judgeWall, notAllowed, search, treeOf, type JudgedWall } from '../../sec/cards';
import { broken, readProto, type ProtoError, type Term } from '../../sec/enemy';
import { bytesOf, fill, tale } from '../../sec/memory';
import { best, type Measure } from '../../sec/tree';
import { CodeEditor } from '../prolog/CodeEditor';
import { attempt, Fields, Result, TargetView, type Tried } from '../sec/Break';
import { EnemyBoard, FoundView, ProtoErrors, Searching, Story, useEnemy, useSearch } from '../sec/Enemy';
import { MemoryView, sayCopy, TypeBytes } from '../sec/Overrun';
import { Measures, TreeView } from '../sec/Threats';
import { Places, WallErrors } from '../sec/Wall';
import { RIGHT, Verdict, WRONG } from './CardView';
import { Rich } from './Rich';
import { Actions, AFTER_A_MISS, Front, useTries, type CardProps } from './tries';

// The cards of Course 18.

const Explain = ({ text }: { text?: string }) => (text ? <p><Rich text={text} /></p> : null);
const squeeze = (s: string) => s.replace(/#.*/gm, '').replace(/\s+/g, ' ').trim();

export function CrackView({ card, outcome, onAnswer }: CardProps<CrackCard>) {
  const [typed, setTyped] = useState(() => card.target.fields.map((f) => f.start ?? ''));
  const [tried, setTried] = useState<Tried | null>(null);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const t = useTries(onAnswer);
  const go = async () => {
    const no = notAllowed(card, typed);
    if (no) { setTried(null); t.check({ ok: null, says: no }); return; }
    setBusy(true); setTrouble(null);
    try { const r = await attempt(card.target, typed); setTried(r); t.check(r.hit ? { ok: true } : { ok: false, says: 'That didn’t do it.' }); } catch (e) { setTrouble((e as Error).message); }
    setBusy(false);
  };
  const show = async () => { t.giveUp(); setBusy(true); try { setTried(await attempt(card.target, card.solution)); } catch { /* the answer is there in words */ } setBusy(false); };
  return (
    <>
      <Front text={card.prompt} />
      <TargetView target={card.target} />
      {!outcome && <Fields target={card.target} typed={typed} onChange={(v) => { setTyped(v); setTried(null); t.clear(); }} />}
      {!outcome && card.without && <p className="muted small">It has to work without {card.without.map((w, i) => <span key={w}>{i > 0 && ' and '}<code className="source">{w}</code></span>)}.</p>}
      {!outcome && <Actions t={{ ...t, giveUp: () => void show() }} onCheck={() => void go()} label={busy ? 'Trying…' : 'Try it'} disabled={busy} hint={card.hint} />}
      {trouble && <p className="error small" role="alert">{trouble}</p>}
      {!outcome && tried && <Result target={card.target} tried={tried} />}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          <p><Rich text={card.done} /></p>
          {t.gaveUp && <p>{card.target.fields.map((f, i) => <span key={f.name} className="said-field">{f.label}: <code className="source">{card.solution[i] || '(nothing)'}</code> </span>)}</p>}
          {tried && <Result target={card.target} tried={tried} />}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

export function FillView({ card, outcome, onAnswer }: CardProps<FillCard>) {
  const [typed, setTyped] = useState('');
  const t = useTries(onAnswer);
  const f = fill(card.memory, bytesOf(outcome && t.gaveUp ? card.solution : typed).bytes);
  return (
    <>
      <Front text={card.prompt} />
      {card.code && <pre className="commands source">{card.code.join('\n')}</pre>}
      {!outcome && <TypeBytes value={typed} onChange={(v) => { setTyped(v); t.clear(); }} />}
      {/* While it's being worked out, the memory is shown as it is before; seeing every byte land would do the thinking. */}
      <MemoryView memory={card.memory} filled={outcome || t.says ? f : fillNone(card)} />
      <p className="muted small">{sayCopy(card.memory)}</p>
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeFill(card, typed).verdict)} label="Run it" disabled={!typed} hint={card.hint} />}
      {outcome && <Verdict right={!t.gaveUp}>{t.gaveUp && <p>For instance <code className="source">{card.solution}</code></p>}<p><Rich text={tale(card.memory, f)} /></p><Explain text={card.explain} /></Verdict>}
    </>
  );
}
const fillNone = (card: FillCard) => { const f = fill({ ...card.memory, copy: { ...card.memory.copy, how: 'raw' } }, []); return f; };

export function IntruderView({ card, outcome, onAnswer }: CardProps<IntruderCard>) {
  const proto = useMemo(() => readProto(card.protocol.join('\n')).proto, [card]);
  const play = useEnemy(proto, card.only);
  const [stuck, setStuck] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  const way = useMemo(() => (outcome && gaveUp ? search(proto, { only: card.only }).attack : null), [outcome, gaveUp, proto, card]);
  const won = broken(proto, play.now.world);
  const go = (i: number, x: Term) => { const s = play.give(i, x); if (s && !outcome && broken(proto, s.world)) onAnswer(stuck > 2 ? AFTER_A_MISS : RIGHT); };
  return (
    <>
      <Front text={card.prompt} />
      <details open={!outcome || undefined}><summary className="small">The protocol, and what has to hold</summary><pre className="commands source">{card.protocol.join('\n')}</pre></details>
      {!outcome && <Story acts={play.now.acts} world={play.now.world} />}
      {!outcome && <EnemyBoard p={proto} world={play.now.world} onGive={go} />}
      {!outcome && (
        <div className="actions">
          <button type="button" disabled={!play.moves} onClick={() => { play.back(); setStuck(stuck + 1); }}>Back one step</button>
          <button type="button" disabled={!play.moves} onClick={() => { play.again(); setStuck(stuck + 1); }}>Start over</button>
          <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
        </div>
      )}
      {outcome && <Verdict right={!gaveUp}>{gaveUp && <p>One way there:</p>}<Story acts={way?.acts ?? play.now.acts} world={way?.world ?? play.now.world} />{(way?.broken ?? won) && <p><Rich text={(way?.broken ?? won)!.says} /></p>}<Explain text={card.explain} /></Verdict>}
    </>
  );
}

export function SecureView({ card, outcome, onAnswer }: CardProps<SecureCard>) {
  const [text, setText] = useState(() => card.start.join('\n'));
  const [errors, setErrors] = useState<readonly ProtoError[]>([]);
  const t = useTries(onAnswer), s = useSearch();
  const solution = card.solution.join('\n');
  const check = async () => {
    const b = beforeSearch(card, text);
    if ('verdict' in b) { setErrors(b.errors); t.check(b.verdict); return; }
    setErrors([]);
    const f = await s.go(b.proto, card.runs);
    if (f) t.check(afterSearch(f));
  };
  return (
    <>
      <Front text={card.prompt} />
      <p className="label">What has to hold</p>
      <pre className="commands source">{card.goals.join('\n')}</pre>
      {(card.most || card.without) && <p className="muted small">{card.most && `At most ${card.most} ${card.most === 1 ? 'message' : 'messages'}. `}{card.without && `No ${cannotUse(card.without).replace(/ and /g, ' and no ')}.`}</p>}
      {!outcome && <CodeEditor lang="protocol" label="Your messages" testId="proto-input" value={text} minRows={5} signs={['->', '{', '}', 'pk(', 'sk(', 'k(']} onChange={(v) => { setText(v); setErrors([]); s.clear(); t.clear(); }} />}
      {!outcome && <Actions t={s.found?.attack ? { ...t, says: null } : t} onCheck={() => void check()} label="Let the enemy try" disabled={!text.trim() || s.seen !== null} hint={card.hint} />}
      {!outcome && errors.length > 0 && <ProtoErrors errors={errors} text={text} />}
      {!outcome && <Searching seen={s.seen} />}
      {!outcome && s.found?.attack && <FoundView found={s.found} />}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          <pre className="commands source">{t.gaveUp ? solution : text.trimEnd()}</pre>
          {!t.gaveUp && s.found && <FoundView found={s.found} />}
          {!t.gaveUp && squeeze(text) !== squeeze(solution) && <details><summary className="small">Another way</summary><pre className="commands source">{solution}</pre></details>}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

export function WallView({ card, outcome, onAnswer }: CardProps<WallCard>) {
  const [text, setText] = useState(() => (card.starter ?? []).join('\n'));
  const [j, setJ] = useState<JudgedWall | null>(null);
  const t = useTries(onAnswer), solution = card.solution.join('\n');
  return (
    <>
      <Front text={card.prompt} />
      <Places names={card.names} />
      {!outcome && <CodeEditor lang="wall" label="Your rules, the first that fits decides" testId="wall-input" value={text} minRows={5} onChange={(v) => { setText(v); setJ(null); t.clear(); }} />}
      {!outcome && <Actions t={t} onCheck={() => { const x = judgeWall(card, text); setJ(x); t.check(x.verdict); }} label="Try every packet" disabled={!text.trim()} hint={card.hint} />}
      {!outcome && j && j.errors.length > 0 && <WallErrors errors={j.errors} text={text} />}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          <pre className="commands source">{t.gaveUp ? solution : text.trimEnd()}</pre>
          {!t.gaveUp && squeeze(text) !== squeeze(solution) && <details><summary className="small">Another way</summary><pre className="commands source">{solution}</pre></details>}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

export function DefendView({ card, outcome, onAnswer }: CardProps<DefendCard>) {
  const tree = useMemo(() => treeOf(card.tree), [card]);
  const [taken, setTaken] = useState<Measure[]>([]);
  const t = useTries(onAnswer);
  const shown = outcome && t.gaveUp ? best(tree, card.measures, card.atLeast)! : taken;
  return (
    <>
      <Front text={card.prompt} />
      <TreeView tree={tree} taken={shown} mark={!!outcome} />
      <Measures measures={card.measures} taken={shown} onChange={outcome ? undefined : (m) => { setTaken(m); t.clear(); }} />
      {!outcome && <p className="muted small">The cheapest way in has to cost at least {card.atLeast.toLocaleString('en-US')}, and you want to spend as little as possible.</p>}
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeDefend(card, taken))} />}
      {outcome && <Verdict right={!t.gaveUp}>{t.gaveUp && <p>{shown.map((m) => m.name).join(' and ')}.</p>}<Explain text={card.explain} /></Verdict>}
    </>
  );
}
