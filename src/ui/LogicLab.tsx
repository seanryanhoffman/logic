import { lazy, Suspense, useState } from 'react';
import { findCounterModel } from '../logic/models';
import { tryParse } from '../logic/parse';
import { print } from '../logic/print';
import type { Problem, ProofLineInput } from '../logic/proof';
import { isTFL, signatureOf, type Formula } from '../logic/syntax';
import { classify, entailsTFL, lettersOf } from '../logic/truth';
import type { CourseDef, ReviewRecord } from '../engine/types';
import { COURSES } from '../content';
import type { SqlDraft } from './sql/SqlLab';
import type { WebDraft } from './js/JsLab';
import type { ComputerDraft } from './chips/ComputerLab';
import type { LangDraft } from './automata/MachineLab';
import type { MetaDraft } from './meta/MetaLab';
import type { TypesDraft } from './hol/TypesLab';
import type { SystemsDraft } from './os/SystemsLab';
import type { RattleDraft } from './rattle/RattleLab';
import type { NetDraft } from './net/NetLab';
import type { SecDraft } from './sec/SecLab';
import type { SprigDraft } from './sprig/SprigLab';
import type { ModalDraft } from './modal/ModalLab';
import { KeyboardProvider, LogicInput } from './logic/keyboard';
import { ProofEditor } from './logic/ProofEditor';
import { describeModel, describeRow, MAX_TABLE_LETTERS, TruthTable } from './logic/TruthTable';

type Tab = 'sentence' | 'argument' | 'proof' | 'lojban' | 'prolog' | 'python' | 'javascript' | 'sql' | 'computer' | 'machines' | 'metalogic' | 'worlds' | 'types' | 'systems' | 'rattle' | 'compiler' | 'network' | 'security' | 'probability' | 'linux';
const ALL_TABS: [Tab, string][] = [['sentence', 'Sentence'], ['argument', 'Argument'], ['proof', 'Proof'], ['lojban', 'Lojban'], ['prolog', 'Prolog'], ['python', 'Python'], ['javascript', 'JavaScript'], ['sql', 'SQL'], ['computer', 'Computer'], ['machines', 'Machines'], ['metalogic', 'Metalogic'], ['worlds', 'Worlds'], ['types', 'Types'], ['systems', 'Systems'], ['rattle', 'Rattle'], ['compiler', 'Compiler'], ['network', 'Network'], ['security', 'Security'], ['probability', 'Probability'], ['linux', 'Linux']];
// A course that's still a draft has no tab yet.
const TABS = ALL_TABS.filter(([t]) => t !== 'rattle' || COURSES.some((c) => c.id === 'rattle'));

// The sandbox (v86 and xterm) is large, so it loads only when the Linux tab is opened.
const SandboxTerminal = lazy(() => import('../sandbox/SandboxTerminal').then((m) => ({ default: m.SandboxTerminal })));
const PythonLab = lazy(() => import('./python/PythonLab').then((m) => ({ default: m.PythonLab })));
const JsLab = lazy(() => import('./js/JsLab').then((m) => ({ default: m.JsLab })));
const ProbLab = lazy(() => import('./prob/ProbLab').then((m) => ({ default: m.ProbLab })));
const ComputerLab = lazy(() => import('./chips/ComputerLab').then((m) => ({ default: m.ComputerLab })));
const MetaLab = lazy(() => import('./meta/MetaLab').then((m) => ({ default: m.MetaLab })));
const ModalLab = lazy(() => import('./modal/ModalLab').then((m) => ({ default: m.ModalLab })));
const TypesLab = lazy(() => import('./hol/TypesLab').then((m) => ({ default: m.TypesLab })));
const SystemsLab = lazy(() => import('./os/SystemsLab').then((m) => ({ default: m.SystemsLab })));
const SecLab = lazy(() => import('./sec/SecLab').then((m) => ({ default: m.SecLab })));
const NetLab = lazy(() => import('./net/NetLab').then((m) => ({ default: m.NetLab })));
const SprigLab = lazy(() => import('./sprig/SprigLab').then((m) => ({ default: m.SprigLab })));
const RattleLab = lazy(() => import('./rattle/RattleLab').then((m) => ({ default: m.RattleLab })));
const MachineLab = lazy(() => import('./automata/MachineLab').then((m) => ({ default: m.MachineLab })));
const SqlLab = lazy(() => import('./sql/SqlLab').then((m) => ({ default: m.SqlLab })));
const PrologLab = lazy(() => import('./prolog/PrologLab').then((m) => ({ default: m.PrologLab })));
const LojbanLab = lazy(() => import('./lojban/LojbanLab').then((m) => ({ default: m.LojbanLab })));

/** A workbench: check a sentence, test an argument, write a proof, write Lojban, or practise in the Linux sandbox. */
export function LogicLab({ records, courses }: { records: readonly ReviewRecord[]; courses: readonly CourseDef[] }) {
  const [tab, setTab] = useState<Tab>('sentence');
  const [sentence, setSentence] = useState('');
  const [premises, setPremises] = useState<string[]>(['']);
  const [conclusion, setConclusion] = useState('');
  const [lines, setLines] = useState<ProofLineInput[]>([{ depth: 0, formula: '', rule: 'PR' }]);
  const [lojban, setLojban] = useState('');
  const [program, setProgram] = useState<string | null>(null);
  const [script, setScript] = useState<string | null>(null);
  const [web, setWeb] = useState<WebDraft | null>(null);
  const [machine, setMachine] = useState<ComputerDraft | null>(null);
  const [lang, setLang] = useState<LangDraft | null>(null);
  const [meta, setMeta] = useState<MetaDraft | null>(null);
  const [modal, setModal] = useState<ModalDraft | null>(null);
  const [types, setTypes] = useState<TypesDraft | null>(null);
  const [systems, setSystems] = useState<SystemsDraft | null>(null);
  const [rattle, setRattle] = useState<RattleDraft | null>(null);
  const [sec, setSec] = useState<SecDraft | null>(null);
  const [net, setNet] = useState<NetDraft | null>(null);
  const [sprig, setSprig] = useState<SprigDraft | null>(null);
  const [query, setQuery] = useState<SqlDraft | null>(null);
  const [problem, setProblem] = useState<Problem | undefined>(undefined);

  const startProof = (p: Problem) => {
    setProblem(p);
    setLines(p.premises.length ? p.premises.map((f) => ({ depth: 0, formula: print(f), rule: 'PR' })) : [{ depth: 0, formula: '', rule: '' }]);
    setTab('proof');
  };

  return (
    <KeyboardProvider>
      <main className="page lab">
        <h1>Lab</h1>
        <p className="lede">Check a sentence and its truth table, test an argument, write a proof, write Lojban, run Prolog, Python, JavaScript or SQL, make a web page, build chips, machines and grammars, calculate with sets, let a prover work, draw worlds and ask what’s true in them, work out λ-terms and prove things in AnTT, work with chances, write C and look inside an operating system{TABS.some(([t]) => t === 'rattle') && ', write contracts and prove them'}, take a compiler apart, look into packets and protocols, play the enemy and keep one out, or try things on the practice Linux computer.</p>
        <div className="tabs" role="tablist" aria-label="Tools">
          {TABS.map(([t, name]) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {name}
            </button>
          ))}
        </div>
        {tab === 'sentence' && <SentenceTool value={sentence} onChange={setSentence} />}
        {tab === 'argument' && (
          <ArgumentTool premises={premises} setPremises={setPremises} conclusion={conclusion} setConclusion={setConclusion} onProve={startProof} />
        )}
        {tab === 'proof' && (
          <section className="panel" aria-label="Proof">
            {problem ? (
              <p className="goal">
                Goal: {problem.premises.map((f) => print(f)).join(', ')} ⊢ {print(problem.conclusion)}{' '}
                <button className="link" onClick={() => setProblem(undefined)}>Clear goal</button>
              </p>
            ) : (
              <p className="muted small">Write any proof, or set a goal on the Argument tab and press “Prove it”.</p>
            )}
            <ProofEditor lines={lines} onChange={setLines} problem={problem} />
            <Help />
          </section>
        )}
        {tab === 'lojban' && (
          <Suspense fallback={<p className="muted small">Loading…</p>}>
            <LojbanLab value={lojban} onChange={setLojban} />
          </Suspense>
        )}
        {tab === 'prolog' && (
          <Suspense fallback={<p className="muted small">Loading…</p>}>
            <PrologLab value={program} onChange={setProgram} />
          </Suspense>
        )}
        {tab === 'python' && (
          <Suspense fallback={<p className="muted small">Loading…</p>}>
            <PythonLab value={script} onChange={setScript} />
          </Suspense>
        )}
        {tab === 'computer' && (
          <Suspense fallback={<p className="muted small">Loading…</p>}>
            <ComputerLab value={machine} onChange={setMachine} />
          </Suspense>
        )}
        {tab === 'sql' && (
          <Suspense fallback={<p className="muted small">Loading…</p>}>
            <SqlLab value={query} onChange={setQuery} records={records} courses={courses} />
          </Suspense>
        )}
        {tab === 'machines' && <Suspense fallback={<p className="muted small">Loading…</p>}><MachineLab value={lang} onChange={setLang} /></Suspense>}
        {tab === 'metalogic' && <Suspense fallback={<p className="muted small">Loading…</p>}><MetaLab value={meta} onChange={setMeta} /></Suspense>}
        {tab === 'worlds' && <Suspense fallback={<p className="muted small">Loading…</p>}><ModalLab value={modal} onChange={setModal} /></Suspense>}
        {tab === 'types' && <Suspense fallback={<p className="muted small">Loading…</p>}><TypesLab value={types} onChange={setTypes} /></Suspense>}
        {tab === 'systems' && <Suspense fallback={<p className="muted small">Loading…</p>}><SystemsLab value={systems} onChange={setSystems} /></Suspense>}
        {tab === 'rattle' && <Suspense fallback={<p className="muted small">Loading…</p>}><RattleLab value={rattle} onChange={setRattle} /></Suspense>}
        {tab === 'security' && <Suspense fallback={<p className="muted small">Loading…</p>}><SecLab value={sec} onChange={setSec} /></Suspense>}
        {tab === 'network' && <Suspense fallback={<p className="muted small">Loading…</p>}><NetLab value={net} onChange={setNet} /></Suspense>}
        {tab === 'compiler' && <Suspense fallback={<p className="muted small">Loading…</p>}><SprigLab value={sprig} onChange={setSprig} /></Suspense>}
        {tab === 'javascript' && <Suspense fallback={<p className="muted small">Loading…</p>}><JsLab value={web} onChange={setWeb} /></Suspense>}
        {tab === 'probability' && <Suspense fallback={<p className="muted small">Loading…</p>}><ProbLab /></Suspense>}
        {tab === 'linux' && (
          <section className="panel" aria-label="Linux sandbox">
            <p className="muted small">
              A small Linux computer running inside the app. Nothing here can touch your real files, so try anything; Reset puts it back
              as new. The same machine is used by the command-line tasks, and each task starts it fresh.
            </p>
            <Suspense fallback={<p className="muted small">Loading the sandbox…</p>}>
              <SandboxTerminal height={20} />
            </Suspense>
          </section>
        )}
      </main>
    </KeyboardProvider>
  );
}

function SentenceTool({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const r = value.trim() ? tryParse(value) : null;
  const f = r?.ok ? r.formula : null;
  return (
    <section className="panel" aria-label="Sentence">
      <LogicInput label="Sentence" placeholder="e.g. (P → Q) ∧ P" value={value} onChange={onChange} feedback testId="sentence-input" />
      {f && (isTFL(f) ? <TflFacts f={f} /> : <p className="muted">A first-order sentence. Truth tables only apply to TFL; test it in an argument on the Argument tab.</p>)}
      <Help />
    </section>
  );
}

function TflFacts({ f }: { f: Formula }) {
  const letters = lettersOf([f]);
  if (letters.length > MAX_TABLE_LETTERS) return <p className="muted">That has {letters.length} sentence letters; the table would have {2 ** letters.length} rows. Up to {MAX_TABLE_LETTERS} letters are shown.</p>;
  const c = classify(f);
  return (
    <>
      <p data-testid="classification">
        {c.kind === 'tautology' && 'A tautology: true on every row.'}
        {c.kind === 'contradiction' && 'A contradiction: false on every row.'}
        {c.kind === 'contingent' && `Contingent: true when ${describeRow(c.trueRow)}; false when ${describeRow(c.falseRow)}.`}
      </p>
      <TruthTable formula={f} />
    </>
  );
}

interface ArgProps {
  premises: string[];
  setPremises: (p: string[]) => void;
  conclusion: string;
  setConclusion: (c: string) => void;
  onProve: (p: Problem) => void;
}

function ArgumentTool({ premises, setPremises, conclusion, setConclusion, onProve }: ArgProps) {
  const [verdict, setVerdict] = useState<{ key: string; text: string[]; valid: boolean | null } | null>(null);
  const parsedPremises = premises.filter((p) => p.trim()).map((p) => tryParse(p));
  const parsedConclusion = conclusion.trim() ? tryParse(conclusion) : null;
  const ready = parsedConclusion?.ok && parsedPremises.every((p) => p.ok);
  const key = JSON.stringify([premises, conclusion]);
  const problem = (): Problem | null => {
    if (!ready || !parsedConclusion?.ok) return null;
    return { premises: parsedPremises.flatMap((p) => (p.ok ? [p.formula] : [])), conclusion: parsedConclusion.formula };
  };

  const test = () => {
    const p = problem();
    if (!p) return;
    const all = [...p.premises, p.conclusion];
    if (all.every(isTFL)) {
      const r = entailsTFL(p.premises, p.conclusion);
      setVerdict(r.valid
        ? { key, valid: true, text: ['Valid: no row of the truth table makes every premise true and the conclusion false.'] }
        : { key, valid: false, text: ['Invalid. This row makes every premise true and the conclusion false:', describeRow(r.row)] });
      return;
    }
    const m = findCounterModel(p.premises, p.conclusion);
    const arities = signatureOf(all).preds;
    setVerdict(m
      ? { key, valid: false, text: ['Invalid. In this interpretation every premise is true and the conclusion is false:', ...describeModel(m, arities)] }
      : { key, valid: null, text: ['No counter-model with up to 3 objects. That is evidence the argument is valid, not proof; a proof would show it.'] });
  };

  const shown = verdict?.key === key ? verdict : null;
  return (
    <section className="panel" aria-label="Argument">
      <h2>Premises</h2>
      {premises.map((p, i) => (
        <div key={i} className="premise-row">
          <LogicInput label={`Premise ${i + 1}`} value={p} onChange={(v) => setPremises(premises.map((x, j) => (j === i ? v : x)))} feedback />
          {premises.length > 1 && (
            <button type="button" className="link" aria-label={`Remove premise ${i + 1}`} onClick={() => setPremises(premises.filter((_, j) => j !== i))}>Remove</button>
          )}
        </div>
      ))}
      <button type="button" className="link" onClick={() => setPremises([...premises, ''])}>+ Add a premise</button>
      <h2 className="spaced">Conclusion</h2>
      <LogicInput label="Conclusion" value={conclusion} onChange={setConclusion} feedback />
      <div className="actions">
        <button type="button" className="primary" disabled={!ready} onClick={test}>Test validity</button>
        <button type="button" disabled={!ready} onClick={() => { const p = problem(); if (p) onProve(p); }}>Prove it</button>
      </div>
      {shown && (
        <div className={`verdict ${shown.valid === false ? 'bad' : 'ok'}`} role="status" data-testid="verdict">
          {shown.text.map((t, i) => <p key={i}>{t}</p>)}
        </div>
      )}
      <Help />
    </section>
  );
}

function Help() {
  return (
    <details className="help">
      <summary>Typing symbols</summary>
      <p>
        Tap the symbol bar, or type shortcuts: <code>~</code> ¬, <code>&amp;</code> ∧, <code>|</code> ∨, <code>-&gt;</code> →, <code>&lt;-&gt;</code> ↔,{' '}
        <code>#</code> ⊥, <code>\A</code> ∀, <code>\E</code> ∃. Names are a to r, variables s to z, predicates capital letters: <code>∀x (F(x) → G(x, a))</code>.
      </p>
      <p>
        In a proof, write the rule and the lines it cites, like <code>→E 1, 2</code> or <code>→I 3–5</code>. <code>PR</code> marks a premise and{' '}
        <code>AS</code> starts a subproof (use “+ Subproof”).
      </p>
    </details>
  );
}
