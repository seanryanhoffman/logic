import { alphabet, type LangForm } from '../../automata/langs';
import { CodeEditor } from '../prolog/CodeEditor';

export const FORM_NAME: Record<LangForm, string> = {
  dfa: 'Machine', nfa: 'Machine with guesses', expression: 'Expression', grammar: 'Grammar', sentences: 'Grammar of words', stack: 'Machine with a stack', turing: 'Turing machine', peg: 'Rules in order (PEG)', named: 'Language',
};
const keysOf = (form: LangForm, letters: string): string[] => {
  const ls = letters ? alphabet(letters).map((l) => (letters.includes(' ') ? `${l} ` : l)) : [];
  switch (form) {
    case 'expression': return [...ls, '|', '*', '+', '?', '(', ')', 'ε'];
    case 'grammar': return [' -> ', ' | ', 'ε', ...ls];
    case 'sentences': return [' -> ', ' | ', 'ε', ...ls];
    case 'peg': return [' <- ', ' / ', '"', '[', ']', '(', ')', '*', '+', '?', '!', '&', '.'];
    case 'turing': return [' -> ', ' R ', ' L ', ' S ', '_', ',', ...ls, 'start ', 'accept '];
    case 'stack': return [' -> ', ' push ', ' pop ', 'ε', ',', ...ls, 'start ', 'accept '];
    case 'nfa': return [' -> ', ',', 'ε', ...ls, 'start ', 'accept '];
    default: return [' -> ', ',', ...ls, 'start ', 'accept '];
  }
};

export function LangEditor({ form, letters, value, onChange, label = `Your ${FORM_NAME[form].toLowerCase()}`, onEnter }: { form: LangForm; letters: string; value: string; onChange: (v: string) => void; label?: string; onEnter?: () => void }) {
  return <CodeEditor lang="plain" label={label} testId="lang-input" minRows={form === 'expression' ? 1 : 4} onEnter={form === 'expression' ? onEnter ?? (() => {}) : undefined} keys={keysOf(form, letters)} value={value} onChange={onChange} />;
}

const PIECE = /(#.*$|->|→|<-|\b(?:start|accept|push|pop)\b|"[^"\n]*"|\[[^\]\n]*\])/gm;
/** The lines of a language, with their signs in colour. */
export function LangCode({ text }: { text: string }) {
  return <pre className="commands source">{text.split(PIECE).map((p, i) => (i % 2 ? <span key={i} className={p.startsWith('#') ? 'c-note' : /^["[]/.test(p) ? 'c-str' : 'c-def'}>{p}</span> : p))}</pre>;
}
