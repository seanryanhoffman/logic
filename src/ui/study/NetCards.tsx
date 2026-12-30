import { useMemo, useState } from 'react';
import type { ForwardCard, MishapCard, PacketCard, ProtocolCard, RoundsCard, TalkCard, WindowCard } from '../../engine/types';
import { askedField, givenPart, ITEMS, judgeForward, judgePacket, judgeProtocol, judgeRounds, judgeTalk, judgeWindow, layersOf, mishapNow, mishapWay, ownPart, packetBytes, roundsAnswer, tablesBefore, talkAnswer, windowsOf, type JudgedProtocol } from '../../net/cards';
import { readProtocol, type Move } from '../../net/protocol';
import { FAR, lookup, neighbours, nodesOf, readLinks } from '../../net/routes';
import { Bytes, Fields, PacketView } from '../net/Packet';
import { FindingView, ProtocolBoard, ProtocolErrors, sayLine, Trace, usePlay } from '../net/Protocol';
import { WindowChart } from '../net/Sharing';
import { TalkView } from '../net/Talk';
import { LinksView, RouteTable, SameBits, TablesView } from '../net/Ways';
import { CodeEditor } from '../prolog/CodeEditor';
import { RIGHT, Verdict, WRONG } from './CardView';
import { Rich } from './Rich';
import { Actions, AFTER_A_MISS, Front, useTries, type CardProps } from './tries';

// The cards of Course 17.

const Explain = ({ text }: { text?: string }) => (text ? <p><Rich text={text} /></p> : null);

export function PacketCardView({ card, outcome, onAnswer }: CardProps<PacketCard>) {
  const bytes = useMemo(() => packetBytes(card.packet), [card]);
  const layers = useMemo(() => layersOf(card), [card]);
  const f = askedField(card);
  const [picked, setPicked] = useState<number[]>([]);
  const [typed, setTyped] = useState('');
  const t = useTries(onAnswer);
  const tap = card.ask === 'tap';
  // The first tap marks one byte, the second everything up to there, and a third begins again.
  const pick = (i: number) => { t.clear(); setPicked(picked.length === 1 && picked[0] !== i ? Array.from({ length: Math.abs(picked[0]! - i) + 1 }, (_, k) => Math.min(picked[0]!, i) + k) : picked.length === 1 ? [] : [i]); };
  return (
    <>
      <Front text={card.prompt} />
      {outcome ? <Verdict right={!t.gaveUp}><p>{f.name.replace(/^./, (c) => c.toUpperCase())}: <code className="source">{f.value}</code></p><PacketView packet={card.packet} start={card.start} find={card.field} /><Explain text={card.explain} /></Verdict> : (
        <>
          <Bytes bytes={bytes} layers={card.help ? layers : []} on={new Set(picked)} onTap={tap ? pick : undefined} />
          {tap && <p className="muted small">Tap the first byte and the last one. If it’s a single byte, tap just that.</p>}
          {card.help && <Fields layers={layers} values={false} />}
          {!tap && <form onSubmit={(e) => { e.preventDefault(); t.check(judgePacket(card, typed)); }}><input className="source" data-testid="packet-input" aria-label="What’s in it" value={typed} onChange={(e) => { setTyped(e.target.value); t.clear(); }} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} /></form>}
          <Actions t={t} disabled={tap ? !picked.length : !typed.trim()} onCheck={() => t.check(judgePacket(card, tap ? picked : typed))} hint={card.hint} />
        </>
      )}
    </>
  );
}

export function ForwardView({ card, outcome, onAnswer }: CardProps<ForwardCard>) {
  const t = useTries(onAnswer);
  const want = lookup(card.routes, card.address);
  return (
    <>
      <Front text={card.prompt ?? `A packet for \`${card.address}\` arrives. Which line does it follow?`} />
      <RouteTable routes={card.routes} on={outcome ? want : null} onTap={outcome ? undefined : (i) => t.check(judgeForward(card, i))} />
      {!outcome && !card.routes.some((r) => r.to === 'default') && <button type="button" data-testid="no-route" onClick={() => t.check(judgeForward(card, null))}>No line fits</button>}
      {!outcome && <Actions t={t} />}
      {outcome && <Verdict right={!t.gaveUp}>{want === null ? <p>No line fits, so the packet is thrown away.</p> : <SameBits address={card.address} to={card.routes[want]!.to} />}<Explain text={card.explain} /></Verdict>}
    </>
  );
}

export function RoundsView({ card, outcome, onAnswer }: CardProps<RoundsCard>) {
  const links = useMemo(() => readLinks(card.links), [card]);
  const nodes = nodesOf(links);
  const [typed, setTyped] = useState(card.cells.map(() => ''));
  const t = useTries(onAnswer);
  const want = useMemo(() => roundsAnswer(card), [card]);
  const cut = card.telling?.cut && card.round !== undefined && card.round > card.telling.cut.after ? card.telling.cut.line : undefined;
  const who = card.cells[0]!.split('.')[0]!;
  const said = (e: { cost: number }) => (e.cost >= FAR ? 'no way' : e.cost);
  return (
    <>
      <Front text={card.prompt ?? (card.map ? `How far is each of these from ${card.map}, by the shortest way?` : `These are the tables after round ${card.round! - 1}. What’s in them after round ${card.round}?`)} />
      <LinksView links={links} at={card.at} off={cut} bare={links.every(([, , c]) => c === 1)} />
      {cut && <p className="small">The line between {cut[0]} and {cut[1]} is broken now.</p>}
      {!card.map && <TablesView tables={tablesBefore(card)} nodes={nodes} />}
      {!outcome && (
        <form onSubmit={(e) => { e.preventDefault(); t.check(judgeRounds(card, typed)); }}>
          {card.cells.map((c, i) => { const [a, b] = c.split('.'); return <label key={c} className="field inline">{card.map ? `To ${b}` : `${a}’s way to ${b}`}<input className="source" data-testid={`cell-${c}`} inputMode="numeric" value={typed[i]} onChange={(e) => { setTyped(typed.map((x, k) => (k === i ? e.target.value : x))); t.clear(); }} autoComplete="off" /></label>; })}
          {!card.map && <p className="muted small">{who} hears from {neighbours(cut ? links.filter(([a, b]) => !(cut.includes(a) && cut.includes(b))) : links, who).map(([n]) => n).join(' and ') || 'nobody'}. Type {FAR} for “no way there”.</p>}
          <button className="hidden-submit" tabIndex={-1} aria-hidden="true" />
        </form>
      )}
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeRounds(card, typed))} hint={card.hint} />}
      {outcome && <Verdict right={!t.gaveUp}><ul className="whys">{card.cells.map((c, i) => <li key={c}>{c.split('.').join(' to ')}: <b>{said(want[i]!)}</b>{want[i]!.via && want[i]!.via !== c.split('.')[1] && <span className="muted">, by way of {want[i]!.via}</span>}</li>)}</ul><Explain text={card.explain} /></Verdict>}
    </>
  );
}

const PART = { seq: 'seq', ack: 'ack', size: 'bytes' } as const;
export function TalkCardView({ card, outcome, onAnswer }: CardProps<TalkCard>) {
  const [typed, setTyped] = useState(card.ask.map(() => ''));
  const t = useTries(onAnswer);
  const want = useMemo(() => talkAnswer(card), [card]);
  const name = (a: string) => { const [l, w] = a.split('.'); return `Line ${l}, ${PART[w as keyof typeof PART]}`; };
  return (
    <>
      <Front text={card.prompt ?? 'Fill in the numbers that are missing.'} />
      <TalkView script={card.script} hide={outcome ? [] : card.ask} />
      {!outcome && (
        <form onSubmit={(e) => { e.preventDefault(); t.check(judgeTalk(card, typed)); }}>
          {card.ask.map((a, i) => <label key={a} className="field inline">{name(a)}<input className="source" data-testid={`talk-${a}`} inputMode="numeric" value={typed[i]} onChange={(e) => { setTyped(typed.map((x, k) => (k === i ? e.target.value : x))); t.clear(); }} autoComplete="off" /></label>)}
          <button className="hidden-submit" tabIndex={-1} aria-hidden="true" />
        </form>
      )}
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeTalk(card, typed))} hint={card.hint} />}
      {outcome && <Verdict right={!t.gaveUp}><p>{card.ask.map((a, i) => <span key={a}>{i > 0 && '. '}{name(a)}: <b>{want[i]}</b></span>)}.</p><Explain text={card.explain} /></Verdict>}
    </>
  );
}

export function MishapView({ card, outcome, onAnswer }: CardProps<MishapCard>) {
  const { protocol } = useMemo(() => readProtocol(card.protocol.join('\n')), [card]);
  const play = usePlay(protocol);
  const [slips, setSlips] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  const items = card.items ?? ITEMS;
  const way = useMemo(() => (outcome && gaveUp ? mishapWay(card) ?? [] : []), [card, outcome, gaveUp]);
  const wrong = play.now.step?.wrong;
  const go = (m: Move) => {
    const s = play.go(m);
    if (outcome) return;
    if (mishapNow(card, protocol, s.world, s)) onAnswer(slips ? AFTER_A_MISS : RIGHT);
    else if (s.wrong) setSlips(slips + 1);
  };
  return (
    <>
      <Front text={card.prompt} />
      <details open={!outcome || undefined}><summary className="small">The protocol</summary><pre className="commands source">{card.protocol.join('\n')}</pre></details>
      <p className="small muted">{sayLine(card.line)}</p>
      {!outcome && <ProtocolBoard p={protocol} line={card.line} items={items} world={play.now.world} onMove={wrong ? undefined : go} />}
      {!outcome && play.steps.length > 0 && <Trace steps={play.steps} />}
      {!outcome && wrong && <p className="hint" role="status">Something did go wrong, but not what’s asked for.</p>}
      {!outcome && (
        <div className="actions">
          <button type="button" disabled={!play.steps.length} onClick={play.back}>Back one step</button>
          <button type="button" disabled={!play.steps.length} onClick={play.again}>Start over</button>
          <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show the answer</button>
        </div>
      )}
      {outcome && <Verdict right={!gaveUp}>{gaveUp && <p>One way there:</p>}<Trace steps={gaveUp ? way : play.steps} /><Explain text={card.explain} /></Verdict>}
    </>
  );
}

export function ProtocolView({ card, outcome, onAnswer }: CardProps<ProtocolCard>) {
  const [text, setText] = useState(() => ownPart(card, card.start));
  const [j, setJ] = useState<JudgedProtocol | null>(null);
  const t = useTries(onAnswer);
  const given = givenPart(card), solution = ownPart(card, card.solution), items = card.items ?? ITEMS;
  const check = () => { const found = judgeProtocol(card, text); setJ(found); t.check(found.verdict); };
  return (
    <>
      <Front text={card.prompt} />
      <p className="small muted">{sayLine(card.line)}</p>
      {given && <><p className="muted small">The {card.given} is given:</p><pre className="commands source">{given}</pre></>}
      {!outcome && <CodeEditor lang="protocol" label={given ? `The ${card.given === 'sender' ? 'receiver' : 'sender'}` : 'Your protocol'} testId="protocol-input" value={text} minRows={8} onChange={(v) => { setText(v); setJ(null); t.clear(); }} />}
      {!outcome && <Actions t={t} onCheck={check} label="Try everything" disabled={!text.trim()} hint={card.hint} />}
      {!outcome && j && j.errors.length > 0 && <ProtocolErrors errors={j.errors} text={text} />}
      {!outcome && j?.found && !j.found.ok && j.found.trace && <details open><summary>The shortest way there</summary><Trace steps={j.found.trace} /></details>}
      {outcome && (
        <Verdict right={!t.gaveUp}>
          <pre className="commands source">{t.gaveUp ? solution : text.trimEnd()}</pre>
          {!t.gaveUp && j?.found && <FindingView found={j.found} items={items} />}
          {!t.gaveUp && text.replace(/\s+/g, ' ').trim() !== solution.replace(/\s+/g, ' ').trim() && <details><summary className="small">Another way</summary><pre className="commands source">{solution}</pre></details>}
          <Explain text={card.explain} />
        </Verdict>
      )}
    </>
  );
}

export function WindowView({ card, outcome, onAnswer }: CardProps<WindowCard>) {
  const [typed, setTyped] = useState(card.ask.map(() => ''));
  const t = useTries(onAnswer);
  const w = windowsOf(card);
  const chart = { rounds: card.rounds, limit: card.limit, trouble: card.trouble, styles: card.style && [card.style] };
  return (
    <>
      <Front text={card.prompt ?? 'How many packets does the sender have on the way in the rounds that are missing?'} />
      <p className="small muted">It begins with 1, doubles up to {card.limit}, and then grows by 1 a round.</p>
      <WindowChart {...chart} hide={outcome ? [] : card.ask} />
      {!outcome && (
        <form onSubmit={(e) => { e.preventDefault(); t.check(judgeWindow(card, typed)); }}>
          {card.ask.map((k, i) => <label key={k} className="field inline">Round {k}<input className="source" data-testid={`round-${k}`} inputMode="numeric" value={typed[i]} onChange={(e) => { setTyped(typed.map((x, n) => (n === i ? e.target.value : x))); t.clear(); }} autoComplete="off" /></label>)}
          <button className="hidden-submit" tabIndex={-1} aria-hidden="true" />
        </form>
      )}
      {!outcome && <Actions t={t} onCheck={() => t.check(judgeWindow(card, typed))} hint={card.hint} />}
      {outcome && <Verdict right={!t.gaveUp}><p>{card.ask.map((k) => `Round ${k}: ${w[k - 1]!.window}`).join('. ')}.</p><Explain text={card.explain} /></Verdict>}
    </>
  );
}
