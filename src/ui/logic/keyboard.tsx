import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { tryParse, prettifyInput, type Tongue } from '../../logic/parse';
import { print } from '../../logic/print';
import { ALL_RULES, HOL_ONLY, MODAL_RULES, TFL_BASIC, TFL_DERIVED } from '../../logic/proof';

// A tap keyboard for logic symbols. It sits above the phone's own keyboard while a formula or rule
// field has focus, and its keys insert at the cursor without taking focus away from the field.

/** `numbers`: a formula of arithmetic. `sets`: a set, or something said about sets. `modal`, `time`, `agents`:
 *  the languages of Course 12. `boxrule`: a rule, those for □ and ◇ included. `term`, `type`, `hol`, `holrule`: a λ-term,
 *  its type, a sentence of higher-order logic, and a rule in a proof of one. */
export type Mode = 'formula' | 'rule' | 'boxrule' | 'holrule' | 'term' | 'type' | 'hol' | 'numbers' | 'sets' | 'modal' | 'time' | 'agents';
export const modeFor = (t: Tongue): Mode => (t === true ? 'numbers' : t || 'formula');
const isRule = (m: Mode) => m === 'rule' || m === 'boxrule' || m === 'holrule';
const isHol = (m: Mode) => m === 'term' || m === 'type' || m === 'hol' || m === 'holrule';
const tongueFor = (m: Mode): Tongue => (m === 'numbers' ? true : m === 'modal' || m === 'time' || m === 'agents' ? m : false);
interface Target {
  el: HTMLInputElement;
  mode: Mode;
  /** Sets the field's text and puts the cursor at `caret` once the new text is on screen. */
  set: (value: string, caret: number) => void;
}

const Ctx = createContext<{ target: Target | null; setTarget: (t: Target | null | ((t: Target | null) => Target | null)) => void } | null>(null);

export function KeyboardProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);
  return (
    <Ctx.Provider value={{ target, setTarget }}>
      {children}
      {target && <SymbolBar target={target} />}
    </Ctx.Provider>
  );
}

const FORMULA_KEYS = ['¬', '∧', '∨', '→', '↔', '⊥', '∀', '∃', '=', '(', ')', ','];
const KEYS: Record<Exclude<Mode, 'rule' | 'boxrule' | 'holrule'>, string[]> = {
  modal: ['□', '◇', '¬', '∧', '∨', '→', '↔', '(', ')', '⊥', '□→', '◇→', '∀', '∃', '='],
  time: ['F ', 'G ', 'P ', 'H ', '¬', '∧', '∨', '→', '↔', '(', ')', ' U ', 'X ', 'AG ', 'AF ', 'EG ', 'EF '],
  agents: ['Ka ', 'Kb ', 'Kc ', '¬', '∧', '∨', '→', '↔', '(', ')', 'E ', 'C ', '[', ']', 'Ba '],
  formula: FORMULA_KEYS,
  term: ['λ', '. ', '(', ')', ',', '.0', '.1', 'elim ', '[', '|', ']', '↦', 'inl ', 'inr ', 'absurd '],
  type: ['→', '×', '⊎', '(', ')', 'Unit', '⊥', 'A', 'B', 'C'],
  hol: ['∀', '∃', 'λ', '. ', '(', ')', ',', '¬', '∧', '∨', '→', '↔', '=', '⊥', ':'],
  numbers: ['0', '′', '+', '×', '=', '<', '(', ')', '¬', '∧', '∨', '→', '↔', '∀', '∃'],
  sets: ['{', '}', ',', '⟨', '⟩', '∅', '(', ')', '∪', '∩', '\\', '×', '𝒫(', '∈', '⊆', '='],
};
const RULE_KEYS = ['PR', 'AS', ...ALL_RULES];
/** ∀E, ∃I and =E may name a term, after a colon. */
const TERM_KEYS = ['–', ', ', ': ', 'λ', '. ', '(', ')', '¬', '∧', '∨', '→', '=', '∀', '∃'];

/** Space hidden at the bottom of the window by the phone's keyboard (iOS keeps fixed bars behind it). */
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setInset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);
  return inset;
}

function SymbolBar({ target }: { target: Target }) {
  const inset = useKeyboardInset();
  const insert = (text: string) => {
    const { el } = target;
    const s = el.selectionStart ?? el.value.length;
    const e = el.selectionEnd ?? s;
    target.set(el.value.slice(0, s) + text + el.value.slice(e), s + text.length);
  };
  const setRule = (rule: string) => {
    const { el } = target;
    const words = el.value.trim().split(/\s+/);
    const cites = /\d/.test(words[0] ?? '') ? words.join(' ') : words.slice(1).join(' ');
    const v = rule === 'PR' || rule === 'AS' ? rule : `${rule} ${cites}`;
    target.set(v, v.length);
  };
  const keys = target.mode === 'rule' ? RULE_KEYS : target.mode === 'boxrule' ? ['PR', 'AS', ...MODAL_RULES, ...ALL_RULES] : target.mode === 'holrule' ? ['PR', 'AS', ...HOL_ONLY, ...TFL_BASIC, ...TFL_DERIVED] : KEYS[target.mode];
  return (
    <div className={`symbol-bar ${isRule(target.mode) ? 'rule' : target.mode}`} style={{ bottom: inset }} role="toolbar" aria-label={isRule(target.mode) ? 'Rules' : target.mode === 'sets' ? 'Set symbols' : 'Logic symbols'}>
      <div className="keys">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            tabIndex={-1}
            // Keep focus (and the phone keyboard) on the field.
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => (isRule(target.mode) ? setRule(k) : insert(k))}
          >
            {k}
          </button>
        ))}
        {isRule(target.mode) && (target.mode === 'holrule' ? TERM_KEYS : ['–', ', ']).map((k) => (
          <button key={`+${k}`} type="button" tabIndex={-1} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(k)}>{k.trim()}</button>
        ))}
      </div>
    </div>
  );
}

interface InputProps {
  value: string;
  onChange: (value: string) => void;
  mode?: Mode;
  label: string;
  placeholder?: string;
  /** Show whether the text parses, and how it reads, under the field. */
  feedback?: boolean;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
  onFocus?: () => void;
  onEnter?: () => void;
  testId?: string;
}

/** `\\A` and `\\E` are ∀ and ∃, so a `\\` becomes λ once something else follows it. */
function prettifyHol(s: string, mode: Mode): string {
  s = s.replace(/<->/g, '↔').replace(/\|->/g, '↦').replace(/->/g, '→').replace(/['’]/g, '′').replace(/\*/g, '×');
  if (mode === 'type') return s;
  if (mode === 'term') return s.replace(/\\/g, 'λ');
  return s.replace(/\\A/g, '∀').replace(/\\E/g, '∃').replace(/\\(?=[^AE])/g, 'λ').replace(/~/g, '¬').replace(/&/g, '∧').replace(/\|/g, '∨').replace(/#/g, '⊥');
}
const prettify = (s: string, mode: Mode) => (mode === 'sets' ? s.replace(/</g, '⟨').replace(/>/g, '⟩').replace(/\bP\(/g, '𝒫(') : isHol(mode) ? prettifyHol(s, mode) : prettifyInput(s, tongueFor(mode)));

/** A text field that turns typed shortcuts (->, &, ~, \A ...) into symbols and works with the symbol bar. */
export function LogicInput({ value, onChange, mode = 'formula', label, placeholder, feedback, className, inputRef, onFocus, onEnter, testId }: InputProps) {
  const ctx = useContext(Ctx);
  const own = useRef<HTMLInputElement | null>(null);
  const latest = useRef(onChange);
  latest.current = onChange;
  // Where the cursor should go after the next render, when the text was rewritten under it.
  const pendingCaret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = own.current;
    if (pendingCaret.current === null || !el) return;
    if (document.activeElement !== el) el.focus();
    el.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  });
  const setText = (v: string, caret: number) => {
    pendingCaret.current = caret;
    latest.current(v);
  };
  const parsed = feedback && value.trim() && !isHol(mode) ? tryParse(value, tongueFor(mode)) : null;
  const setRef = (el: HTMLInputElement | null) => {
    own.current = el;
    if (typeof inputRef === 'function') inputRef(el);
    else if (inputRef) inputRef.current = el;
  };
  return (
    <span className={`logic-input ${className ?? ''}`}>
      <input
        ref={setRef}
        value={value}
        aria-label={label}
        placeholder={placeholder}
        data-testid={testId}
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        onFocus={(e) => {
          const el = e.currentTarget;
          ctx?.setTarget({ el, mode, set: setText });
          onFocus?.();
        }}
        onBlur={(e) => {
          const el = e.currentTarget;
          ctx?.setTarget((t) => (t?.el === el ? null : t));
        }}
        onKeyDown={onEnter && ((e) => { if (e.key === 'Enter') onEnter(); })}
        onChange={(e) => {
          const el = e.currentTarget;
          const caret = el.selectionStart ?? el.value.length;
          const before = prettify(el.value.slice(0, caret), mode);
          const next = before + prettify(el.value.slice(caret), mode);
          if (next !== el.value) setText(next, before.length);
          else onChange(next);
        }}
      />
      {parsed && (
        <span className={`parse-note ${parsed.ok ? 'ok' : 'bad'}`} aria-live="polite">
          {parsed.ok ? `Reads as ${print(parsed.formula)}` : parsed.error}
        </span>
      )}
    </span>
  );
}
