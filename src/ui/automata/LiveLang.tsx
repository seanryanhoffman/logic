import { useMemo, useState } from 'react';
import { EMPTY, Slip, readMachine, runStack, runTape, step, walk, type Machine } from '../../automata/machine';
import { machineOf, readExpression } from '../../automata/regex';
import { readGrammar, showWord, splitWord, trees, type Grammar, type Tree } from '../../automata/grammar';
import { readPeg, runPeg, type PegGrammar, type PegTree } from '../../automata/peg';
import type { LangForm } from '../../automata/langs';
import { Rich } from '../study/Rich';
import { LangCode, LangEditor } from './LangEditor';
import { MachineView } from './MachineView';
import { TreeView } from './Trees';

type Read =
  | { form: 'dfa' | 'nfa' | 'stack' | 'turing'; machine: Machine }
  | { form: 'expression'; machine: Machine }
  | { form: 'grammar' | 'sentences'; grammar: Grammar }
  | { form: 'peg'; peg: PegGrammar }
  | { slip: Slip };

export function readLang(form: LangForm, text: string): Read {
  try {
    switch (form) {
      case 'dfa': case 'nfa': case 'stack': case 'turing': return { form, machine: readMachine(text, form) };
      case 'expression': return { form, machine: machineOf(readExpression(text)) };
      case 'grammar': case 'sentences': return { form, grammar: readGrammar(text, form === 'sentences') };
      case 'peg': return { form, peg: readPeg(text) };
      default: throw new Slip('This language has no rules to show.');
    }
  } catch (e) {
    return { slip: e instanceof Slip ? e : new Slip(String(e)) };
  }
}

export function SlipNote({ slip, text }: { slip: Slip; text: string }) {
  const line = slip.line ? text.split('\n')[slip.line - 1] : undefined;
  return <div className="hint" role="status" data-testid="slip">{line !== undefined && <p className="small">Line {slip.line}: <code className="math">{line.trim()}</code></p>}<p><Rich text={slip.message} /></p></div>;
}

export function Steps({ at, last, onGo }: { at: number; last: number; onGo: (n: number) => void }) {
  return (
    <div className="actions steps">
      <button type="button" disabled={at === 0} onClick={() => onGo(at - 1)}>Back</button>
      <button type="button" disabled={at >= last} onClick={() => onGo(at + 1)}>Step</button>
      <button type="button" className="link small" disabled={at >= last} onClick={() => onGo(last)}>To the end</button>
      <span className="muted small">{at} of {last}</span>
    </div>
  );
}

/** The word, with what's been read dimmed and the next letter marked. */
export function Tape({ letters, at }: { letters: readonly string[]; at: number }) {
  return <p className="tape" aria-label={`Read so far: ${at} of ${letters.length}`}>{letters.length ? letters.map((l, i) => <span key={i} className={i < at ? 'read' : i === at ? 'now' : ''}>{l}</span>) : <span className="now">{EMPTY}</span>}</p>;
}
const Verdict = ({ yes, children }: { yes: boolean; children: React.ReactNode }) => <p className={`says ${yes ? 'yes' : 'no'}`} data-testid="lang-says">{children}</p>;

function RunMachine({ machine, word, draw = true }: { machine: Machine; word: string[]; draw?: boolean }) {
  const path = useMemo(() => walk(machine, word), [machine, word]);
  const [at, setAt] = useState(0);
  const now = path[at]!;
  const used = at ? machine.arrows.flatMap((a, i) => (path[at - 1]!.includes(a.from) && (a.read === word[at - 1] || (a.read === EMPTY && now.includes(a.from))) && now.includes(a.to) && step(machine, path[at - 1]!, word[at - 1]!).includes(a.to) ? [i] : [])) : [];
  const yes = path.at(-1)!.some((s) => machine.accept.has(s));
  return (
    <>
      {draw && <MachineView machine={machine} on={now} used={used} />}
      <Tape letters={word} at={at} />
      <Steps at={at} last={word.length} onGo={setAt} />
      {at === word.length && <Verdict yes={yes}>{!now.length ? 'There’s nowhere to go, so the word isn’t taken.' : yes ? 'The word has been read and the state accepts: taken.' : 'The word has been read, but the state doesn’t accept: not taken.'}</Verdict>}
    </>
  );
}

function RunStack({ machine, word }: { machine: Machine; word: string[] }) {
  const path = useMemo(() => runStack(machine, word), [machine, word]);
  const [went, setAt] = useState(0);
  if (!path) return <><MachineView machine={machine} on={[machine.start]} /><Verdict yes={false}>No way through takes this word: not taken.</Verdict></>;
  // The machine may be edited while its run is shown, and the new run may be shorter.
  const at = Math.min(went, path.length - 1);
  const now = path[at]!;
  return (
    <>
      <MachineView machine={machine} on={[now.state]} used={now.arrow ? [machine.arrows.indexOf(now.arrow)] : []} />
      <Tape letters={word} at={word.length - now.left.length} />
      <p className="pile" aria-label={`The stack: ${now.stack.join(' ') || 'empty'}`}><span className="muted small">Stack</span> {now.stack.length ? now.stack.map((s, i) => <span key={i} className={i === now.stack.length - 1 ? 'cell top' : 'cell'}>{s}</span>) : <span className="muted small">empty</span>}</p>
      <Steps at={at} last={path.length - 1} onGo={setAt} />
      {at === path.length - 1 && <Verdict yes>Read to the end, the state accepts, and the stack is empty: taken.</Verdict>}
    </>
  );
}

function RunTape({ machine, word }: { machine: Machine; word: string[] }) {
  const run = useMemo(() => runTape(machine, word), [machine, word]);
  const [went, setAt] = useState(0);
  const last = run.steps.length - 1;
  const at = Math.min(went, last);
  const now = run.steps[at]!;
  const from = Math.max(0, now.at - 9);
  const used = at ? machine.arrows.flatMap((a, i) => (a.from === run.steps[at - 1]!.state && a.read === run.steps[at - 1]!.tape[run.steps[at - 1]!.at] ? [i] : [])) : [];
  return (
    <>
      <MachineView machine={machine} on={[now.state]} used={used} />
      <p className="tape squares" aria-label={`The tape: ${now.tape.join('')}, at square ${now.at + 1}`}>{now.tape.slice(from, from + 19).map((l, i) => <span key={i + from} className={i + from === now.at ? 'now' : ''}>{l === '_' ? ' ' : l}</span>)}</p>
      <Steps at={at} last={last} onGo={setAt} />
      {at === last && (run.count > last
        ? <Verdict yes={run.end === 'yes'}>{run.end === 'endless' ? `It hasn’t stopped after ${run.count.toLocaleString('en')} steps.` : `Only the first ${last} steps can be shown. It stops after ${run.count.toLocaleString('en')}: ${run.end === 'yes' ? 'taken' : 'not taken'}.`}</Verdict>
        : <Verdict yes={run.end === 'yes'}>{run.end === 'yes' ? 'It stops in a state that accepts: taken.' : 'There’s no arrow for this, so it stops, and the state doesn’t accept: not taken.'} {run.tape && <>On the tape: <code className="math">{run.tape}</code></>}</Verdict>)}
    </>
  );
}

function RunGrammar({ grammar, word }: { grammar: Grammar; word: string[] }) {
  const found = useMemo(() => trees(grammar, word, 3), [grammar, word]);
  const [at, setAt] = useState(0);
  const n = found.trees.length;
  if (!n) return <Verdict yes={false}>No tree gives <code className="math">{showWord(grammar, word)}</code>, so it isn’t in the language.</Verdict>;
  return (
    <>
      <Verdict yes>{n === 1 ? 'It’s in the language, with one tree.' : `It’s in the language, with ${n === 3 ? 'at least three' : 'two'} different trees.`}</Verdict>
      <TreeView tree={found.trees[at % n]!} />
      {n > 1 && <button type="button" className="link small" onClick={() => setAt((at + 1) % n)}>Show another tree ({(at % n) + 1} of {n})</button>}
    </>
  );
}

const pegTree = (t: PegTree, text: string): Tree => {
  const kids: Tree[] = [];
  let at = t.from;
  const plain = (to: number) => { const s = text.slice(at, to); if (s.trim()) kids.push(s.trim()); at = to; };
  for (const k of t.kids) { plain(k.from); if (text.slice(k.from, k.to).trim()) kids.push(pegTree(k, text)); at = k.to; }
  plain(t.to);
  return { kind: t.rule, kids };
};
function RunPeg({ peg, text }: { peg: PegGrammar; text: string }) {
  const r = useMemo(() => { try { return runPeg(peg, text); } catch (e) { return e as Slip; } }, [peg, text]);
  if (r instanceof Error) return <p className="hint"><Rich text={r.message} /></p>;
  if (r.tree) return <><Verdict yes>It fits, from beginning to end.</Verdict><TreeView tree={pegTree(r.tree, text)} /></>;
  return <Verdict yes={false}>{r.read === null ? 'It doesn’t fit.' : <>It fits only as far as <code className="math">{text.slice(0, r.read) || EMPTY}</code>, and something is left over.</>} {r.furthest < text.length ? <>The furthest it looked was before <code className="math">{text.slice(r.furthest, r.furthest + 12)}</code>.</> : 'It looked as far as the end.'}</Verdict>;
}

/** Tries a word on whatever was written. */
export function TryWord({ read, word, onWord }: { read: Exclude<Read, { slip: Slip }>; word: string; onWord: (w: string) => void }) {
  const letters = useMemo(() => {
    const w = word === EMPTY ? '' : word;
    return 'grammar' in read ? splitWord(read.grammar, w) : [...w.replace(/\s/g, '')];
  }, [read, word]);
  const key = letters.join(' ');
  return (
    <div className="try-word">
      <label className="logic-input"><span>{read.form === 'peg' || read.form === 'sentences' ? 'Text to try' : read.form === 'turing' ? 'On the tape at first' : 'Word to try'}</span>
        <input className="source" data-testid="word-input" value={word} placeholder="empty" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => onWord(e.target.value)} />
      </label>
      {'grammar' in read ? <RunGrammar key={key} grammar={read.grammar} word={letters} />
        : 'peg' in read ? <RunPeg peg={read.peg} text={word === EMPTY ? '' : word} />
          : read.form === 'stack' ? <RunStack key={key} machine={read.machine} word={letters} />
            : read.form === 'turing' ? <RunTape key={key} machine={read.machine} word={letters} />
              : read.form === 'expression' ? <Verdict yes={walk(read.machine, letters).at(-1)!.some((s) => read.machine.accept.has(s))}>{walk(read.machine, letters).at(-1)!.some((s) => read.machine.accept.has(s)) ? 'It fits.' : 'It doesn’t fit.'}</Verdict>
                : <RunMachine key={key} machine={read.machine} word={letters} />}
    </div>
  );
}

/** A machine, expression or grammar in a lesson: its lines, a word to try, and a way to change both. */
export function LessonLang({ lang, text, word: first = '', letters = '' }: { lang: LangForm; text: string[]; word?: string; letters?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [word, setWord] = useState(first === EMPTY ? '' : first);
  const source = draft ?? text.join('\n');
  const read = useMemo(() => readLang(lang, source), [lang, source]);
  return (
    <div className="live-lang" data-testid="live-lang">
      {draft === null ? <LangCode text={source} /> : <LangEditor form={lang} letters={letters} label="Change it" value={draft} onChange={setDraft} />}
      {'slip' in read ? <SlipNote slip={read.slip} text={source} /> : <TryWord read={read} word={word} onWord={setWord} />}
      <button type="button" className="link small" onClick={() => { setDraft(draft === null ? source : null); if (draft !== null) setWord(first === EMPTY ? '' : first); }}>{draft === null ? 'Change it' : 'Back to the example'}</button>
    </div>
  );
}
