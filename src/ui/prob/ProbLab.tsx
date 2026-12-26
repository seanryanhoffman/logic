import { useMemo, useState } from 'react';
import { ask, networkProblems, readEvidence, toProblog, toWebppl, type Network } from '../../prob/network';
import { decimal, evaluate, show, type Num } from '../../prob/num';
import { curve, readNetwork, swings, writeNetwork, type SavedNetwork } from '../../prob/saved';
import { checkCondition, showCondition, tableProblem, valueIn } from '../../prob/worlds';
import { valuations } from '../../logic/truth';
import { saveFile } from '../saveFile';
import { ModelPlayground } from './Models';
import { NetworkBuilder } from './NetworkBuilder';
import { NetworkPanel } from './NetworkPanel';

type Tool = 'network' | 'sentences' | 'problog' | 'webppl';
const TOOLS: [Tool, string][] = [['network', 'Network'], ['sentences', 'Sentences'], ['problog', 'ProbLog'], ['webppl', 'WebPPL']];

const LAWN: SavedNetwork = {
  net: { vars: [{ id: 'rain', p: ['0.3'] }, { id: 'sprinkler', p: ['0.4'] }, { id: 'wet', parents: ['rain', 'sprinkler'], p: ['0.99', '0.9', '0.8', '0.05'] }] },
  question: 'rain | wet', notes: '',
};
const FIRST = {
  problog: '0.3::rain.\n0.4::sprinkler.\n0.9::wet :- rain.\n0.8::wet :- sprinkler.\n\nevidence(wet).\nquery(rain).\nquery(sprinkler).\n',
  webppl: 'Infer({method: "enumerate"}, function() {\n  var rain = flip(0.3);\n  var sprinkler = flip(0.4);\n  var wet = (rain && flip(0.9)) || (sprinkler && flip(0.8));\n  condition(wet);\n  return rain;\n})\n',
};

const KEEP = 'logic-network';
/** The network being worked on stays on this device between visits. */
const kept = (): SavedNetwork => { try { return readNetwork(localStorage.getItem(KEEP) ?? ''); } catch { return LAWN; } };
const keep = (s: SavedNetwork) => { try { localStorage.setItem(KEEP, writeNetwork(s)); } catch { /* private window: it lasts until the tab closes */ } };

/** The Lab's probability tools. */
export function ProbLab() {
  const [tool, setTool] = useState<Tool>('network');
  const [saved, setSaved] = useState(kept);
  const [programs, setPrograms] = useState(FIRST);
  const change = (s: SavedNetwork) => { setSaved(s); keep(s); };
  const openAs = (t: 'problog' | 'webppl') => {
    const [about, given = ''] = saved.question.split('|').map((x) => x.trim());
    const known = [...readEvidence(given, saved.net)];
    const asked = [...readEvidence(about!, saved.net)];
    const program = t === 'problog'
      ? [toProblog(saved.net), ...known.map(([k, v]) => `evidence(${v ? '' : '\\+'}${k}).`), ...(asked.length === 1 ? [`query(${asked[0]![1] ? '' : '\\+'}${asked[0]![0]}).`] : [`asked :- ${asked.map(([k, v]) => `${v ? '' : '\\+'}${k}`).join(', ')}.`, 'query(asked).'])].join('\n')
      : `Infer({method: "enumerate"}, function() {\n${[...toWebppl(saved.net).split('\n'), ...known.map(([k, v]) => `condition(${v ? '' : '!'}${k});`), `return ${asked.map(([k, v]) => `${v ? '' : '!'}${k}`).join(' && ')};`].map((l) => `  ${l}`).join('\n')}\n})`;
    setPrograms({ ...programs, [t]: `${program}\n` });
    setTool(t);
  };
  return (
    <section className="panel" aria-label="Probability">
      <div className="chips" role="group" aria-label="Probability tools">
        {TOOLS.map(([t, name]) => <button key={t} type="button" className={`chip${tool === t ? ' on' : ''}`} aria-pressed={tool === t} onClick={() => setTool(t)}>{name}</button>)}
      </div>
      {tool === 'network' && <NetworkTool value={saved} onChange={change} openAs={openAs} />}
      {tool === 'sentences' && <SentencesTool />}
      {(tool === 'problog' || tool === 'webppl') && (
        <>
          <p className="muted small">{tool === 'problog' ? 'ProbLog: Prolog with chances. Ask with query(…), and say what’s known with evidence(…). Answers are exact.' : 'WebPPL: a small JavaScript in which programs can toss coins. End with a call to Infer. A program that samples gives a slightly different answer each time.'} It runs inside the app.</p>
          <ModelPlayground key={tool} lang={tool} program={programs[tool]} onProgram={(p) => setPrograms({ ...programs, [tool]: p })} />
        </>
      )}
    </section>
  );
}

function NetworkTool({ value, onChange, openAs }: { value: SavedNetwork; onChange: (s: SavedNetwork) => void; openAs: (t: 'problog' | 'webppl') => void }) {
  const { net, question, notes } = value;
  const [message, setMessage] = useState('');
  const problems = useMemo(() => networkProblems(net), [net]);
  const answer = useMemo((): { p: Num } | { say: string } => {
    if (problems.length) return { say: '' };
    if (!question.trim() || !question.split('|')[0]!.trim()) return { say: 'Write what you’d like to know, such as the name of a thing.' };
    try {
      const p = ask(net, question);
      return p ? { p } : { say: 'What’s given can’t happen in this network.' };
    } catch (e) {
      return { say: (e as Error).message };
    }
  }, [net, question, problems]);
  return (
    <>
      <p className="muted small">Say what there is, what each thing depends on, and how likely it is. Then ask. It stays on this device; save a copy to keep it elsewhere.</p>
      {problems.length ? <p className="hint" role="status">{problems[0]}</p> : <NetworkPanel net={net} tables={false} />}
      <label className="logic-input">
        <span>Ask: the chance of something, and after a bar | what’s known (put ! in front for “not”)</span>
        <input type="text" className="number-input wide" data-testid="net-question" value={question} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => onChange({ ...value, question: e.target.value })} />
      </label>
      {'p' in answer ? <p className="answer-number" data-testid="net-answer">{show(answer.p)}</p> : answer.say && <p className="hint" role="status">{answer.say}</p>}
      {'p' in answer && <Matters net={net} question={question} now={answer.p} />}
      <h3>The network</h3>
      <NetworkBuilder net={net} open onChange={(n) => onChange({ ...value, net: n })} />
      <label className="logic-input">
        <span>Notes: what this is about, and where each number comes from</span>
        <textarea rows={4} data-testid="net-notes" value={notes} onChange={(e) => onChange({ ...value, notes: e.target.value })} />
      </label>
      <div className="actions wrap">
        <button type="button" onClick={() => saveFile('network.json', writeNetwork(value))}>Save a copy</button>
        <label className="button">Open a copy<input type="file" accept="application/json,.json" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void f.text().then((t) => { onChange(readNetwork(t)); setMessage(''); }).catch((x: Error) => setMessage(x.message));
        }} /></label>
        <button type="button" className="link" disabled={!('p' in answer)} onClick={() => openAs('problog')}>As ProbLog</button>
        <button type="button" className="link" disabled={!('p' in answer)} onClick={() => openAs('webppl')}>As WebPPL</button>
      </div>
      {message && <p className="error small" role="alert">{message}</p>}
    </>
  );
}

const pc = (x: Num) => `${decimal(x.x * 100, 1)}%`;

/** Which of the numbers the answer hangs on, and the answer as one of them goes from 0 to 1. */
function Matters({ net, question, now }: { net: Network; question: string; now: Num }) {
  const all = useMemo(() => swings(net, question), [net, question]);
  const [picked, setPicked] = useState('');
  const one = all.find((s) => s.name === picked) ?? all[0];
  const [at, setAt] = useState<number | null>(null);
  const points = useMemo(() => (one ? curve(net, one, question) : []), [net, one, question]);
  if (!one) return null;
  const i = at ?? Math.round(one.p.x * 20);
  const [W, H, L, B] = [320, 150, 34, 20];
  const x = (k: number) => L + (k / 20) * (W - L - 8);
  const y = (p: number) => 8 + (1 - p) * (H - B - 8);
  const path = points.reduce((s, p, k) => (p ? `${s}${s && points[k - 1] ? 'L' : 'M'}${x(k)} ${y(p.x)}` : s), '');
  const here = points[i];
  return (
    <details className="matters" data-testid="matters">
      <summary>How much each number matters</summary>
      <p className="muted small">The answer is {pc(now)} now. Here is where it goes if one number is ten points lower or higher. Tap a row to see more.</p>
      <div className="table-wrap">
        <table className="truth grid">
          <thead><tr><th>Number</th><th>Now</th><th>The answer</th></tr></thead>
          <tbody>
            {all.slice(0, 12).map((s) => (
              <tr key={s.name} className={s === one ? 'on' : ''}>
                <th scope="row"><button type="button" className="link small" aria-pressed={s === one} onClick={() => { setPicked(s.name); setAt(null); }}>{s.name}</button></th>
                <td>{pc(s.p)}</td><td>{pc(s.low)} to {pc(s.high)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="label">The answer, as “{one.name}” goes from 0 to 100%</p>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`From ${points[0] ? pc(points[0]) : 'no answer'} to ${points[20] ? pc(points[20]) : 'no answer'}`}>
        {[0, 0.5, 1].map((p) => <g key={p}><line className="grid-line" x1={L} x2={W - 8} y1={y(p)} y2={y(p)} /><text x={L - 5} y={y(p) + 3.5} textAnchor="end">{p * 100}%</text><text x={x(p * 20)} y={H - 4} textAnchor={p === 1 ? 'end' : 'middle'}>{p * 100}%</text></g>)}
        <line className="cross" x1={x(i)} x2={x(i)} y1={8} y2={H - B} />
        <path className="series" d={path} />
        {here && <circle className="dot" cx={x(i)} cy={y(here.x)} r="4.5" />}
      </svg>
      <label className="slider"><span>With “{one.name}” at {i * 5}%: <strong>{here ? pc(here) : 'no answer'}</strong></span><input type="range" min={0} max={20} value={i} onChange={(e) => setAt(Number(e.target.value))} /></label>
    </details>
  );
}

function SentencesTool() {
  const [n, setN] = useState(2);
  const letters = ['A', 'B', 'C'].slice(0, n);
  const [cells, setCells] = useState<string[]>(['0.3', '0.2', '0.1', '0.4']);
  const [asked, setAsked] = useState('P(A | B)');
  const rows = valuations(letters);
  const result = useMemo((): { say: string; ok?: boolean } => {
    let p: Num[];
    try { p = cells.map((c) => evaluate(c)); } catch { return { say: 'Every row needs a chance.' }; }
    const t = tableProblem(p);
    if (t) return { say: t };
    if (!asked.trim()) return { say: '' };
    const w = { letters, p };
    try {
      return { say: show(valueIn(asked, w), 'chance'), ok: true };
    } catch (e) {
      try {
        const c = checkCondition(asked, w);
        return { say: `${showCondition(asked)}: ${c.ok ? 'true' : 'false'}.${c.say ? ` ${c.say.replace(/`/g, '')}.` : ''}`, ok: true };
      } catch {
        return { say: (e as Error).message };
      }
    }
  }, [cells, asked, n]); // eslint-disable-line react-hooks/exhaustive-deps -- letters follow n
  const size = (k: number) => { setN(k); setCells(Array.from({ length: 2 ** k }, () => String(1 / 2 ** k))); };
  return (
    <>
      <p className="muted small">Give every way the letters can be true or false a chance, together 1. Then ask for the chance of any sentence.</p>
      <div className="chips">{[1, 2, 3].map((k) => <button key={k} type="button" className={`chip${k === n ? ' on' : ''}`} aria-pressed={k === n} onClick={() => size(k)}>{k} letter{k > 1 && 's'}</button>)}</div>
      <div className="table-wrap">
        <table className="truth chances">
          <thead><tr>{letters.map((l) => <th key={l}>{l}</th>)}<th className="main">Chance</th></tr></thead>
          <tbody>{rows.map((v, i) => <tr key={i}>{letters.map((l) => <td key={l} className="letter">{v.get(l) ? 'T' : 'F'}</td>)}<td><input type="text" className="chance-input" aria-label={`Chance of row ${i + 1}`} value={cells[i] ?? ''} autoComplete="off" onChange={(e) => setCells(cells.map((c, k) => (k === i ? e.target.value : c)))} /></td></tr>)}</tbody>
        </table>
      </div>
      <label className="logic-input">
        <span>Ask, such as P(A -&gt; B), P(A | B) or P(A &amp; B) = P(A) * P(B)</span>
        <input type="text" className="number-input wide" data-testid="sentence-question" value={asked} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => setAsked(e.target.value)} />
      </label>
      <p className={result.ok ? 'answer-number' : 'hint'} role="status" data-testid="sentence-answer">{result.say}</p>
    </>
  );
}
