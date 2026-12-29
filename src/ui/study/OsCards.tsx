import { useEffect, useMemo, useState } from 'react';
import type { CCard, CoutCard, DiskCard, EvictCard, RaceCard, ScheduleCard, SyncCard, TranslateCard } from '../../engine/types';
import type { Judged } from '../../meta/cards';
import { endOf, samePrint } from '../../os/c';
import { aimed, diskAnswer, diskOf, evictOf, explainTranslate, judgeDisk, judgeSchedule, judgeSync, judgeTranslate, judgeVisit, readNumber, say, scheduleOf, threadsOf, touches, wayTo, type JudgedC, type JudgedSync } from '../../os/cards';
import type { CResult } from '../../os/c';
import { startC, tryC } from '../../os/client';
import { halfway, WRONGS, type Place, type Wrong } from '../../os/disk';
import { REPLACE } from '../../os/pages';
import { allFinished, blocked, sayMemory } from '../../os/threads';
import { CCode, CScreen, GivenC, Says } from '../os/CCode';
import { DiskView, sayWork, Touches } from '../os/DiskView';
import { LessonC } from '../os/Lesson';
import { AddressBits, SpaceView, VisitTable, write } from '../os/SpaceView';
import { Moves, sayShared, ThreadsView, useRun } from '../os/Threads';
import { Jobs, ruleText, Timeline, Why } from '../os/Timeline';
import { CodeEditor } from '../prolog/CodeEditor';
import { Files } from '../python/PyCode';
import { Options, RIGHT, Verdict, WRONG } from './CardView';
import { Rich } from './Rich';
import { Actions, AFTER_A_MISS, Front, useTries, type CardProps } from './tries';

const Explain = ({ text }: { text?: string }) => (text ? <p><Rich text={text} /></p> : null);
const same = (a: string, b: string[]) => a.replace(/\s/g, '') === b.join('').replace(/\s/g, '');
const ACCESS = { read: 'read', write: 'write to', run: 'run what’s at' } as const;

/** What a program was started with, when it isn't what was asked for. */
function TestShown({ j }: { j: JudgedC }) {
  const t = j.test;
  if (!t || !j.run) return null;
  return (
    <div className="c-test">
      {t.args && <p className="small">Started with: <code className="source">{t.args.map((a) => (/\s|^$/.test(a) ? `"${a}"` : a)).join(' ')}</code></p>}
      {t.input !== undefined && <><p className="muted small">Typed in:</p><pre className="py-screen quiet">{t.input.replace(/\n$/, '')}</pre></>}
      <Files files={t.files} />
      {t.prints !== undefined && <><p className="muted small">It should print:</p><pre className="py-screen quiet">{t.prints || '(nothing)'}</pre></>}
      {(j.run.out || !endOf(j.run)) && <><p className="muted small">What it did:</p><CScreen run={j.run} brief /></>}
    </div>
  );
}

export function CView({ card, outcome, onAnswer }: CardProps<CCard>) {
  const [program, setProgram] = useState((card.starter ?? []).join('\n'));
  const [tried, setTried] = useState<{ judged: JudgedC; result?: CResult } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const t = useTries(onAnswer);
  useEffect(() => { startC().catch((e: Error) => setProblem(e.message)); }, []);
  async function run() {
    setBusy(true);
    setProblem('');
    try {
      const r = await tryC(card, program);
      setTried(r);
      t.check(r.judged.unbuilt ? { ok: null, says: '' } : r.judged);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Front text={card.prompt} />
      <GivenC lines={card.given} label="Stands above your lines" />
      {!outcome && <CodeEditor lang="c" label="Your lines" testId="program-input" value={program} onChange={(v) => { setProgram(v); setTried(null); t.clear(); }} />}
      <GivenC lines={card.after} label="Stands below your lines" />
      {!outcome && (
        <>
          {card.watched && <p className="muted small">Every step into memory is watched, and memory that’s never given back counts as a mistake.</p>}
          <Actions t={t} onCheck={() => void run()} label={busy ? 'Running…' : 'Compile and run'} disabled={busy || !program.trim()} hint={card.hint} />
          {problem && <p className="error small" role="alert">{problem}</p>}
          {tried?.result && <Says result={tried.result} />}
          {tried && <TestShown j={tried.judged} />}
        </>
      )}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          <CCode text={t.gaveUp ? card.solution.join('\n') : program.trimEnd()} />
          {!t.gaveUp && !same(program, card.solution) && <details><summary className="small">Another way</summary><CCode text={card.solution.join('\n')} /></details>}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

export function CoutView({ card, outcome, onAnswer }: CardProps<CoutCard>) {
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const right = picked === null ? samePrint(typed, card.answer) : card.choices![picked] === card.answer;
  return (
    <>
      <CCode text={card.program.join('\n')} />
      {card.args && <p className="muted small">Started with: <code className="source">{card.args.join(' ')}</code></p>}
      {card.input && <p className="muted small">Typed in: <code className="source">{card.input.trimEnd().split('\n').join(' ⏎ ')}</code></p>}
      <Front text={card.prompt ?? 'What does this print?'} />
      {card.choices ? (
        <Options options={card.choices.map((c) => (card.answer.includes('\n') || /^[\S ]{1,24}$/.test(c) ? `\`${c.replace(/\n/g, ' ⏎ ')}\`` : c))} answer={card.choices.indexOf(card.answer)} picked={picked} onPick={(i) => { setPicked(i); onAnswer(card.choices![i] === card.answer ? RIGHT : WRONG); }} />
      ) : !outcome && (
        <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) onAnswer(right ? RIGHT : WRONG); }}>
          <label className="logic-input">
            <span>Exactly what stands on the screen</span>
            <textarea className="source" data-testid="output-input" value={typed} rows={Math.max(1, Math.min(8, typed.split('\n').length))} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (!card.answer.includes('\n') && !e.shiftKey))) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
          </label>
          <div className="actions"><button className="primary" disabled={!typed.trim()}>Check</button></div>
        </form>
      )}
      {outcome && (
        <Verdict right={right}>
          {picked === null && !right && <><p className="label">You wrote</p><pre className="py-screen quiet">{typed}</pre><p className="label">It prints</p></>}
          {picked === null && <pre className="py-screen">{card.answer}</pre>}
          <Explain text={card.explain} />
          <LessonC c={card.program} args={card.args} input={card.input} />
        </Verdict>
      )}
    </>
  );
}

export function ScheduleView({ card, outcome, onAnswer }: CardProps<ScheduleCard>) {
  const [names, setNames] = useState<(string | null)[]>([]);
  const t = useTries(onAnswer);
  const right = useMemo(() => scheduleOf(card), [card]);
  const idle = right.includes(null) || card.plan.jobs.some((j) => j.every);
  const add = (n: string | null) => { setNames([...names, n]); t.clear(); };
  return (
    <>
      <Front text={card.prompt ?? 'Who runs when? Tap a job for each unit of time.'} />
      <p className="muted small">{ruleText(card.plan)}</p>
      <Jobs plan={card.plan} />
      <Timeline jobs={card.plan.jobs} names={outcome ? right : names} length={right.length} />
      {!outcome && (
        <>
          <div className="taps" role="group" aria-label={`Who runs at time ${names.length}?`}>
            {card.plan.jobs.map((j) => <button key={j.name} type="button" disabled={names.length >= right.length} onClick={() => add(j.name)}>{j.name}</button>)}
            {idle && <button type="button" disabled={names.length >= right.length} onClick={() => add(null)}>nobody</button>}
            <button type="button" className="link" disabled={!names.length} onClick={() => { setNames(names.slice(0, -1)); t.clear(); }}>Take one back</button>
          </div>
          <Actions t={t} onCheck={() => t.check(judgeSchedule(card, names))} disabled={!names.length} />
        </>
      )}
      {outcome && <Verdict right={!t.gaveUp}><Explain text={card.explain} /><Why plan={card.plan} /></Verdict>}
    </>
  );
}

export function TranslateView({ card, outcome, onAnswer }: CardProps<TranslateCard>) {
  const [text, setText] = useState('');
  const t = useTries(onAnswer);
  const s = card.space;
  const show = write(card.show);
  return (
    <>
      <Front text={card.prompt ?? `The program wants to ${ACCESS[card.access ?? 'read']} the address \`${show(card.address, s.bits)}\`. Which place in memory is that?`} />
      <SpaceView space={s} show={card.show} />
      {!outcome && (
        <>
          <label className="logic-input"><span>The place in memory</span><input className="source" data-testid="address-input" value={text} placeholder={card.show === 'bin' ? '0b…' : '0x…'} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => { setText(e.target.value); t.clear(); }} /></label>
          <Actions t={t} onCheck={() => t.check(judgeTranslate(card, card.show === 'bin' && /^[01 ]+$/.test(text) ? readNumber(`0b${text}`) : readNumber(text)))} disabled={!text.trim()} />
          <div className="actions"><button type="button" onClick={() => t.check(judgeTranslate(card, 'fault'))}>There’s no such place: a fault</button></div>
        </>
      )}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          {s.base === undefined && card.address < 2 ** s.bits && <AddressBits space={s} address={card.address} />}
          <p>{explainTranslate(card, show)}</p>
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

export function EvictView({ card, outcome, onAnswer }: CardProps<EvictCard>) {
  const [at, setAt] = useState(0);
  const [slips, setSlips] = useState(0);
  const [says, setSays] = useState('');
  const [gaveUp, setGaveUp] = useState(false);
  const v = useMemo(() => evictOf(card), [card]);
  const inside = at ? v[at - 1]!.frames : [];
  const tell = (what: 'hit' | 'room' | { out: string }) => {
    const j: Judged = judgeVisit(card, at, what);
    if (!j.ok) { setSays(j.says); setSlips(slips + 1); return; }
    setSays('');
    setAt(at + 1);
    if (at + 1 === v.length) onAnswer(slips ? AFTER_A_MISS : RIGHT);
  };
  return (
    <>
      <Front text={card.prompt ?? `Memory has room for ${card.frames} pages. The program uses these pages one after the other. What happens each time?`} />
      <p className="muted small">{REPLACE[card.rule]}{card.rule === 'clock' && ' A dot is the mark; ◂ is where the hand points.'}</p>
      <VisitTable trace={card.trace} frames={card.frames} rule={card.rule} upto={outcome ? undefined : at} />
      {!outcome && (
        <>
          <p>The program uses page <b>{card.trace[at]}</b>.</p>
          <div className="taps" role="group" aria-label="What happens?">
            <button type="button" onClick={() => tell('hit')}>It’s there</button>
            <button type="button" onClick={() => tell('room')}>There’s a free place</button>
            {inside.map((p) => p !== null && <button key={p} type="button" onClick={() => tell({ out: p })}>{p} has to go</button>)}
          </div>
          {says && <p className="hint" role="status" data-testid="test-problem"><Rich text={says} /></p>}
          <div className="actions"><button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button></div>
        </>
      )}
      {outcome && <Verdict right={!gaveUp}><p>{v.filter((x) => !x.hit).length} of {v.length} visits have to fetch their page from the disk.</p><Explain text={card.explain} /></Verdict>}
    </>
  );
}

export function RaceView({ card, outcome, onAnswer }: CardProps<RaceCard>) {
  const p = useMemo(() => threadsOf(card), [card]);
  const run = useRun(p);
  const [slips, setSlips] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  const way = useMemo(() => (outcome ? wayTo(card) : null), [card, outcome]);
  const over = allFinished(p, run.now), stuck = !over && p.names.every((_, i) => blocked(p, run.now, i));
  const there = aimed(card, p, run.now);
  const go = (i: number) => {
    const s = run.go(i);
    if (!s || outcome) return;
    if (aimed(card, p, s)) onAnswer(slips ? AFTER_A_MISS : RIGHT);
    else if (p.names.every((_, w) => blocked(p, s, w))) setSlips(slips + 1);
  };
  const moves = run.past.flatMap((x) => x.move ?? []);
  return (
    <>
      <Front text={card.prompt} />
      <ThreadsView p={p} state={run.now} onStep={go} disabled={outcome !== null} />
      {!outcome && over && !there && <p className="hint" role="status">This order ends with {sayMemory(run.now.mem) || 'everyone finished'}. That isn’t it yet.</p>}
      {!outcome && stuck && !there && <p className="hint" role="status">Nobody can go on, but that isn’t what’s asked.</p>}
      {run.slip && <p className="hint" role="status">{run.slip}</p>}
      {!outcome && (
        <div className="actions">
          <button type="button" disabled={!moves.length} onClick={run.back}>Back one step</button>
          <button type="button" disabled={!moves.length} onClick={run.again}>Start over</button>
          <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
        </div>
      )}
      {outcome && <Verdict right={!gaveUp}>{gaveUp && <p>One order that gets there:</p>}<Moves p={p} moves={gaveUp ? way ?? [] : moves} /><Explain text={card.explain} /></Verdict>}
    </>
  );
}

export function SyncView({ card, outcome, onAnswer }: CardProps<SyncCard>) {
  const edit = card.edit ?? Object.keys(card.threads);
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(edit.map((n) => [n, card.threads[n]!.join('\n')])));
  const [found, setFound] = useState<JudgedSync | null>(null);
  const t = useTries(onAnswer);
  const check = () => { const j = judgeSync(card, Object.fromEntries(edit.map((n) => [n, texts[n]!.split('\n')]))); setFound(j); t.check(j); };
  const trouble = found && !found.ok && found.trouble && 'trace' in found.trouble ? found.trouble : null;
  const keys = ['lock(', 'unlock(', 'wait(', 'signal(', 'broadcast(', 'down(', 'up(', '&', ', ', ')', ';', 'while (', 'if (', '{', '}', '=', '!', '<', '>'];
  return (
    <>
      <Front text={card.prompt} />
      <p className="shared"><span className="muted">Shared: </span>{sayShared(card.shared)}</p>
      {Object.keys(card.threads).filter((n) => !edit.includes(n)).map((n) => <GivenC key={n} lines={card.threads[n]} label={`Thread ${n}`} />)}
      {!outcome && edit.map((n) => <CodeEditor key={n} lang="c" keys={keys} label={`Thread ${n}`} testId={`thread-${n}`} minRows={2} value={texts[n]!} onChange={(v) => { setTexts({ ...texts, [n]: v }); setFound(null); t.clear(); }} />)}
      {!outcome && <Actions t={t} onCheck={check} label="Try every order" hint={card.hint} />}
      {!outcome && trouble && trouble.trace.length > 0 && found?.program && <details open={trouble.trace.length <= 12}><summary>The shortest way there</summary><Moves p={found.program} moves={trouble.trace} /></details>}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          {!t.gaveUp && found?.states !== undefined && <p>It goes right in every order: {found.states} different situations were tried.</p>}
          {Object.entries(t.gaveUp ? { ...Object.fromEntries(edit.map((n) => [n, card.threads[n]!])), ...card.solution } : Object.fromEntries(edit.map((n) => [n, texts[n]!.trimEnd().split('\n')]))).map(([n, l]) => <div key={n}><p className="label">Thread {n}</p><CCode text={l.join('\n')} /></div>)}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

export function DiskCardView({ card, outcome, onAnswer }: CardProps<DiskCard>) {
  const [picked, setPicked] = useState<string[]>([]);
  const t = useTries(onAnswer);
  const before = useMemo(() => diskOf(card), [card]);
  const work = sayWork(card.work).replace(/^./, (c) => c.toLowerCase());
  const wrong = card.ask === 'wrong';
  const disk = wrong ? halfway(before, card.work, card.arrived ?? []) : before;
  const answer = diskAnswer(card);
  const shownPicks = outcome ? answer : picked;
  const marks = wrong ? {} : (Object.fromEntries(shownPicks.map((p, i) => [p, card.ask === 'reads' ? String(i + 1) : '✓'])) as Partial<Record<Place, string>>);
  const tap = (p: string) => { setPicked(picked.includes(p) ? picked.filter((x) => x !== p) : [...picked, p]); t.clear(); };
  const arrived = card.arrived ?? [];
  return (
    <>
      <Front text={card.prompt ?? (wrong
        ? `The system was about to ${work}. The power went when only ${arrived.map(say).join(' and ') || 'nothing'} had been written. What’s wrong on the disk now?`
        : card.ask === 'reads' ? `The system has to ${work}. Nothing is in memory yet. Tap the blocks it has to read, in order.` : `The system has to ${work}. Tap every block it writes.`)} />
      <DiskView disk={disk} marks={marks} onTap={wrong || outcome ? undefined : tap} hot={wrong ? arrived : []} />
      {wrong && !outcome && <div className="wrongs" role="group" aria-label="What’s wrong">{(Object.keys(WRONGS) as Wrong[]).map((w) => <label key={w} className="check-row"><input type="checkbox" checked={picked.includes(w)} onChange={() => tap(w)} /><span>{WRONGS[w]}</span></label>)}</div>}
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeDisk(card, picked))} disabled={!wrong && !picked.length} />}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          {wrong ? <ul className="whys">{answer.map((w) => <li key={w}>{WRONGS[w as Wrong]}</li>)}{!answer.length && <li>Nothing: everything on the disk still fits together.</li>}</ul> : <Touches touches={touches(card)} />}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}
