import { useMemo, useState } from 'react';
import { determinize, difference, lettersOf, smallest, writeMachine, type Machine } from '../../automata/machine';
import { expressionOf, writeExpression } from '../../automata/regex';
import { show, type LangForm } from '../../automata/langs';
import { FORM_NAME, LangEditor } from './LangEditor';
import { SlipNote, TryWord, readLang } from './LiveLang';
import { MachineView } from './MachineView';

type Form = Exclude<LangForm, 'dfa' | 'sentences' | 'named'>;
export interface LangDraft { form: Form; texts: Partial<Record<Form, string>>; word: string; other?: { form: 'nfa' | 'expression'; text: string } }

const FORMS: [Form, string][] = [['nfa', 'Machine'], ['expression', 'Expression'], ['grammar', 'Grammar'], ['stack', 'With a stack'], ['turing', 'Turing machine'], ['peg', 'Rules in order']];
const FIRST: Record<Form, { text: string; word: string; about: string }> = {
  nfa: { text: 'start even\naccept even\neven 0 -> even\neven 1 -> odd\nodd 0 -> odd\nodd 1 -> even', word: '1011', about: 'One arrow a line: a state, a letter, `->`, a state. ε moves without reading, and two arrows may share a letter.' },
  expression: { text: '(a|b)*abb', word: 'babb', about: 'Letters, `|` for “or”, `*` for “any number of times”, and brackets.' },
  grammar: { text: 'S -> ( S ) S | ε', word: '(()())', about: 'Each rule says what a kind may be replaced by. Spaces go between the signs.' },
  stack: { text: 'start A\naccept B\nA a -> A push a\nA b -> A push b\nA ε,a,b -> B\nB a -> B pop a\nB b -> B pop b', word: 'abba', about: 'After the state an arrow can say `pop X` and `push X`. A word is taken if the stack is empty at the end.' },
  turing: { text: '# Adds one to a number in binary.\nstart right\naccept done\nright 0,1 -> R right\nright _ -> L add\nadd 1 -> 0 L add\nadd 0,_ -> 1 S done', word: '1011', about: 'An arrow says what’s read, what’s written (if it changes), `L`, `R` or `S`, and the next state. An empty square is `_`.' },
  peg: { text: 'sum    <- number ("+" number)*\nnumber <- "0" / [1-9] [0-9]*', word: '12+0+7', about: 'The notation of camxes. `/` tries its choices in order and keeps the first that fits.' },
};

/** Machines, expressions and grammars to write, try, turn into one another and compare. */
export function MachineLab({ value, onChange }: { value: LangDraft | null; onChange: (d: LangDraft) => void }) {
  const draft = value ?? { form: 'nfa' as Form, texts: {}, word: FIRST.nfa.word };
  const { form } = draft;
  const text = draft.texts[form] ?? FIRST[form].text;
  const read = useMemo(() => readLang(form, text), [form, text]);
  const set = (d: Partial<LangDraft>) => onChange({ ...draft, ...d });
  const write = (f: Form, t: string) => set({ form: f, texts: { ...draft.texts, [f]: t }, word: draft.word });
  const regular = 'machine' in read && (form === 'nfa' || form === 'expression') ? read.machine : null;
  const [problem, setProblem] = useState('');
  const turn = (f: Form, make: (m: Machine) => string) => { try { setProblem(''); write(f, make(regular!)); } catch (e) { setProblem((e as Error).message); } };
  return (
    <section className="panel" aria-label="Machines">
      <div className="tabs small-tabs" role="tablist" aria-label="What to write">
        {FORMS.map(([f, name]) => <button key={f} type="button" role="tab" aria-selected={form === f} className={form === f ? 'on' : ''} onClick={() => { setProblem(''); set({ form: f, word: FIRST[f].word }); }}>{name}</button>)}
      </div>
      <p className="muted small">{FIRST[form].about.split('`').map((p, i) => (i % 2 ? <code key={i}>{p}</code> : p))}</p>
      <LangEditor form={form} letters="" label={FORM_NAME[form]} value={text} onChange={(t) => write(form, t)} />
      {'slip' in read ? <SlipNote slip={read.slip} text={text} /> : <TryWord read={read} word={draft.word} onWord={(word) => set({ word })} />}
      {regular && (
        <>
          <p className="label">Turn it into</p>
          <div className="actions">
            <button type="button" onClick={() => turn('nfa', (m) => writeMachine(determinize(m)))}>A machine without guesses</button>
            <button type="button" onClick={() => turn('nfa', (m) => writeMachine(smallest(m)))}>The smallest machine</button>
            {form === 'expression'
              ? <button type="button" onClick={() => turn('nfa', writeMachine)}>A machine, part by part</button>
              : <button type="button" onClick={() => turn('expression', (m) => writeExpression(expressionOf(m)))}>An expression</button>}
          </div>
          {problem && <p className="error small" role="alert">{problem}</p>}
          <Compare first={regular} other={draft.other} onOther={(other) => set({ other })} />
        </>
      )}
      {form === 'peg' && <CamxesNote onLoad={(t) => { set({ form: 'peg', texts: { ...draft.texts, peg: t }, word: 'mi nelci lo mlatu' }); }} />}
    </section>
  );
}

function Compare({ first, other, onOther }: { first: Machine; other: LangDraft['other']; onOther: (o: LangDraft['other']) => void }) {
  const read = useMemo(() => (other ? readLang(other.form, other.text) : null), [other]);
  const result = useMemo(() => {
    if (!read || !('machine' in read)) return null;
    const letters = [...new Set([...lettersOf(first), ...lettersOf(read.machine)])].sort();
    try { return { d: difference(first, read.machine, letters) }; } catch (e) { return { error: (e as Error).message }; }
  }, [first, read]);
  if (!other) return <button type="button" className="link" onClick={() => onOther({ form: 'expression', text: '' })}>Compare it with another</button>;
  return (
    <>
      <p className="label">Compared with</p>
      <div className="tabs small-tabs" role="tablist" aria-label="The other one">
        {(['expression', 'nfa'] as const).map((f) => <button key={f} type="button" role="tab" aria-selected={other.form === f} className={other.form === f ? 'on' : ''} onClick={() => onOther({ form: f, text: f === 'nfa' ? 'start A\naccept A\n' : '' })}>{f === 'nfa' ? 'A machine' : 'An expression'}</button>)}
      </div>
      <LangEditor form={other.form} letters="" label="The other one" value={other.text} onChange={(text) => onOther({ ...other, text })} />
      {read && ('slip' in read ? other.text.trim() && <SlipNote slip={read.slip} text={other.text} /> : result && (
        <div data-testid="compared">
          {'error' in result ? <p className="hint">{result.error}</p> : !result.d ? <p className="says yes">They take exactly the same words. That’s proved, not only tried.</p> : <p className="says no">They differ. The shortest word that shows it is <code className="math">{show(result.d.word, '')}</code>: the {result.d.first ? 'first' : 'second'} takes it, the {result.d.first ? 'second' : 'first'} doesn’t.</p>}
          {read.form === 'nfa' && 'machine' in read && <MachineView machine={read.machine} />}
        </div>
      ))}
      <button type="button" className="link small" onClick={() => onOther(undefined)}>Stop comparing</button>
    </>
  );
}

/** Lojban's whole official grammar is in the same notation, so it can be opened here and changed. */
function CamxesNote({ onLoad }: { onLoad: (t: string) => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const load = async () => {
    setState('busy');
    try { onLoad((await import('../../../packs/lojban/grammar.peg?raw')).default); setState('idle'); } catch { setState('failed'); }
  };
  return (
    <>
      <p className="label">The real thing</p>
      <p className="muted small">camxes, Lojban’s grammar, is written in this notation. You can open the whole of it here, read it, change a rule and see what happens. It’s a copy.</p>
      <div className="actions"><button type="button" disabled={state === 'busy'} onClick={() => void load()}>{state === 'busy' ? 'Opening…' : 'Open camxes’s grammar'}</button></div>
      {state === 'failed' && <p className="error small">It couldn’t be opened. Is there a connection? Once opened, it stays on this device.</p>}
    </>
  );
}
