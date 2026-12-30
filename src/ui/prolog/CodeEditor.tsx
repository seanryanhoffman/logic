import { useLayoutEffect, useRef } from 'react';

const PROGRAM_KEYS = [':-', ',', '.', '(', ')', '[', '|', ']', '_', '=', '\\+', '-->'];
const QUESTION_KEYS = ['(', ')', ',', '[', '|', ']', '_', '=', '\\+'];
const TAB = '⇥';
const PYTHON_KEYS = [TAB, ':', '=', '(', ')', '[', ']', "'", '"', '_', '#', '{', '}', '+', '-', '*', '/', '%', '<', '>'];
const PYTHON_LINE_KEYS = ['(', ')', '[', ']', "'", '"', '_', '.', '=', '{', '}', ':'];

const PROBLOG_KEYS = ['::', ':-', ',', ';', '.', '(', ')', '\\+', '_', '=', '<', '[', ']'];
const WEBPPL_KEYS = ['(', ')', '{', '}', '[', ']', ',', ';', ':', '=', '"', '?', '!', '&', '|', '+', '*', '<', '>'];

const JS_KEYS = [TAB, '(', ')', '{', '}', '[', ']', '=>', '=', ';', '"', '`', '${', '.', ',', ':', '?', '!', '&', '|', '<', '>', '+', '/'];
const HTML_KEYS = [TAB, '<', '>', '</', '"', '=', '/', '-', '#'];
const CSS_KEYS = [TAB, '{', '}', ':', ';', '.', '#', '-', '(', ')', ',', '%', 'px'];

const SQL_KEYS = ['SELECT ', 'FROM ', 'WHERE ', "'", ',', '*', '(', ')', '=', '<', '>', '%', '.', '_', ';'];

const CHIP_KEYS = ['(', ')', ',', '=', '[', ']', '..', '->', ':'];
const ANTT_KEYS = ['λ ', ' → ', ' × ', ' ≡ ', 'ℕ', '(', ')', '{', '}', ' : ', ' = ', '?', '[', ' | ', ']', ' ↦ ', '. ', ', ', '.0', '.1', '₁', '₂'];
const TWIG_KEYS = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r0', ', ', '[', ']', '+', '-', ':', '#'];

const C_KEYS = [TAB, '*', '&', '->', '(', ')', '[', ']', '{', '}', ';', '=', '"', "'", '\\', '%', '#', '<', '>', '+', '-', '!', '|', '/', '_'];

const SPRIG_KEYS = [TAB, '(', ')', '{', '}', '[', ']', '=', ';', '<', '>', '+', '-', '*', '/', '%', '"', ',', '!', '..'];
const STEM_KEYS = ['push ', 'get ', 'set ', 'add', 'sub', 'mul', 'less', 'same', 'not', 'dup', 'jump ', 'unless ', ':', 'print'];
const SPATI_KEYS = ['.i ', 'li ', 'goi ', 'binxo ', "ko ciska ", "va'o lo nu ", "ca'o lo nu ", "zo'u ", "tu'e ", "tu'u ", "su'i ", "vu'u ", "pi'i ", 'boi ', 'zmadu ', 'mleca ', 'du ', "'"];

const WALL_KEYS = ['allow ', 'deny ', 'from ', 'to ', 'port ', 'tcp ', 'answers', 'otherwise '];
const PROTOCOL_KEYS = ['next', 'late', 'got ', ' -> ', 'send ', 'deliver', ': ', 'sender', 'receiver'];

const RATTLE_KEYS = [TAB, '(', ')', '{', '}', '&', '*', ':', ';', '=', '<', '>', '->', '=>', '|', '!', '?', '[', ']', '#', '"', "'", '_', '+', '-', '::'];

interface Props {
  value: string;
  onChange: (v: string) => void;
  label: string;
  testId: string;
  /** One line: Enter runs it. */
  onEnter?: () => void;
  placeholder?: string;
  minRows?: number;
  /** Other keys than the language's own. */
  keys?: string[];
  /** Signs the task needs that aren't on a keyboard; they come first. */
  signs?: string[];
  lang?: 'plain' | 'js' | 'html' | 'css' | 'prolog' | 'python' | 'problog' | 'webppl' | 'sql' | 'chip' | 'twig' | 'antt' | 'c' | 'rattle' | 'sprig' | 'spati' | 'stem' | 'protocol' | 'wall';
}

/** A plain code box with a row of the signs a phone keyboard hides. A new line keeps its indent. */
export function CodeEditor({ value, onChange, label, testId, onEnter, placeholder, minRows = 4, lang = 'prolog', keys, signs = [] }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current === null) return;
    box.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [value]);

  const insert = (text: string) => {
    const el = box.current;
    if (!el) return;
    el.focus();
    const at = el.selectionStart;
    caret.current = at + text.length;
    onChange(value.slice(0, at) + text + value.slice(el.selectionEnd));
  };
  /** Python's lines begin where they belong: Tab goes in a step, Backspace at the start of a line comes out one. */
  const pythonKey = (e: React.KeyboardEvent): boolean => {
    const el = box.current!;
    const before = value.slice(0, el.selectionStart).split('\n').pop()!;
    if (e.key === 'Tab' && !e.shiftKey && !onEnter) insert(' '.repeat(4 - (before.length % 4)));
    else if (e.key === 'Backspace' && el.selectionStart === el.selectionEnd && before && !before.trim()) {
      const n = before.length % 4 || 4;
      caret.current = el.selectionStart - n;
      onChange(value.slice(0, el.selectionStart - n) + value.slice(el.selectionStart));
    } else if (e.key === 'Enter' && !onEnter) {
      const indent = /^ */.exec(before)![0];
      const text = before.replace(/#.*$/, '').trimEnd();
      insert(`\n${/[:([{]$/.test(text) ? `${indent}    ` : /^\s*(return|break|continue|pass|raise)\b/.test(text) ? indent.slice(4) : indent}`);
    } else return false;
    e.preventDefault();
    return true;
  };
  /** JavaScript, HTML and CSS: Tab and a new line inside brackets go in two spaces, and a closing bracket comes out again. */
  const webKey = (e: React.KeyboardEvent): boolean => {
    const el = box.current!;
    const line = value.slice(0, el.selectionStart).split('\n').pop()!;
    if (e.key === 'Tab' && !e.shiftKey && !onEnter) insert('  ');
    else if (e.key === 'Enter' && !onEnter) {
      const indent = /^ */.exec(line)![0];
      insert(`\n${/[{([]\s*$|=>\s*$/.test(line) || (lang === 'html' && /<(?!br|img|input|meta|link|\/|!)[a-z][^>]*>\s*$/i.test(line)) ? `${indent}  ` : indent}`);
    } else if ((e.key === '}' || e.key === ']' || e.key === ')') && el.selectionStart === el.selectionEnd && line.length > 1 && !line.trim()) {
      const at = el.selectionStart;
      caret.current = at - 1;
      onChange(value.slice(0, at - 2) + e.key + value.slice(at));
    } else return false;
    e.preventDefault();
    return true;
  };
  const cKey = (e: React.KeyboardEvent): boolean => {
    const el = box.current!;
    const inner = lang === 'rattle' ? '    ' : '  ';
    const line = value.slice(0, el.selectionStart).split('\n').pop()!;
    if (e.key === 'Tab' && !e.shiftKey) insert(inner);
    else if (e.key === 'Enter') insert(`\n${/^ */.exec(line)![0]}${/[{(]\s*(\/\/.*)?$/.test(line) || /^\s*(if|while|for)\b.*\)\s*$|^\s*else\s*$/.test(line) ? inner : ''}`);
    else if (e.key === '}' && el.selectionStart === el.selectionEnd && line.length > 1 && !line.trim()) {
      const at = el.selectionStart;
      const back = lang === 'rattle' ? Math.min(4, line.length) : 2;
      caret.current = at - back + 1;
      onChange(value.slice(0, at - back) + e.key + value.slice(at));
    } else return false;
    e.preventDefault();
    return true;
  };
  const web = lang === 'js' || lang === 'html' || lang === 'css';
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (lang === 'c' || lang === 'rattle' || (lang === 'sprig' && !onEnter)) { if (!e.nativeEvent.isComposing && !e.ctrlKey && !e.metaKey) cKey(e); return; }
    if (web && !e.nativeEvent.isComposing && !e.ctrlKey && !e.metaKey && webKey(e)) return;
    if (web && !onEnter) return;
    if (lang === 'python' && !e.nativeEvent.isComposing && pythonKey(e)) return;
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    if (onEnter) {
      e.preventDefault();
      onEnter();
      return;
    }
    const line = value.slice(0, box.current!.selectionStart).split('\n').pop()!;
    if (lang === 'sql' || lang === 'plain' || lang === 'stem' || lang === 'protocol' || lang === 'wall' || lang === 'spati') return;
    if (lang === 'chip' || lang === 'twig' || lang === 'antt') {
      const in0 = /^ */.exec(line)![0];
      const deeper = lang === 'chip' && /^\s*(chip\b.*->.*|for\b.*:\s*)$/.test(line);
      e.preventDefault();
      insert(`\n${in0}${deeper ? '  ' : ''}`);
      return;
    }
    if (lang === 'webppl') {
      const in0 = /^ */.exec(line)![0];
      e.preventDefault();
      insert(`\n${/[{([]\s*$/.test(line) ? `${in0}  ` : in0}`);
      return;
    }
    const indent = /(:-|-->)\s*$/.test(line) ? '    ' : /\.\s*(%.*)?$/.test(line) ? '' : /^\s*/.exec(line)![0];
    if (!indent) return;
    e.preventDefault();
    insert(`\n${indent}`);
  };
  return (
    <div className="code-editor">
      <label className="logic-input">
        <span>{label}</span>
        <textarea
          ref={box} data-testid={testId} className={`source${lang === 'sql' || lang === 'antt' || lang === 'spati' || lang === 'protocol' || lang === 'wall' ? ' wrap' : ''}`} value={value} placeholder={placeholder}
          rows={onEnter ? 1 : Math.max(minRows, value.split('\n').length + 1)}
          autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
          onChange={(e) => { if (lang === 'antt') toSigns(e.target, onChange, caret); else onChange(lang === 'html' ? e.target.value : tidyQuotes(e.target.value)); }} onKeyDown={onKeyDown}
        />
      </label>
      <div className="sandbox-keys" role="toolbar" aria-label={`Signs for ${label.toLowerCase()}`}>
        {[...signs, ...(keys ?? (lang === 'js' ? (onEnter ? JS_KEYS.slice(1) : JS_KEYS) : lang === 'html' ? HTML_KEYS : lang === 'css' ? CSS_KEYS : lang === 'sql' ? SQL_KEYS : lang === 'chip' ? CHIP_KEYS : lang === 'twig' ? TWIG_KEYS : lang === 'antt' ? ANTT_KEYS : lang === 'c' ? C_KEYS : lang === 'rattle' ? RATTLE_KEYS : lang === 'sprig' ? SPRIG_KEYS : lang === 'spati' ? SPATI_KEYS : lang === 'stem' ? STEM_KEYS : lang === 'protocol' ? (signs.length ? [] : PROTOCOL_KEYS) : lang === 'wall' ? WALL_KEYS : lang === 'problog' ? PROBLOG_KEYS : lang === 'webppl' ? WEBPPL_KEYS : lang === 'python' ? (onEnter ? PYTHON_LINE_KEYS : PYTHON_KEYS) : onEnter ? QUESTION_KEYS : PROGRAM_KEYS))].map((k) => (
          <button key={k} type="button" onMouseDown={(e) => e.preventDefault()} aria-label={k === TAB ? 'Indent' : undefined} onClick={() => insert(k === TAB ? (web || lang === 'c' || lang === 'sprig' ? '  ' : '    ') : k === ':-' || k === '-->' ? ` ${k} ` : k)}>{k.trim()}</button>
        ))}
      </div>
    </div>
  );
}

/** AnTT has only the signs themselves, so `->`, `|->` and `\\` turn into them as they're typed. */
const signs = (s: string) => s.replace(/\|->/g, '↦').replace(/->/g, '→').replace(/\\/g, 'λ').replace(/’/g, "'");
function toSigns(el: HTMLTextAreaElement, onChange: (v: string) => void, caret: { current: number | null }) {
  const before = signs(el.value.slice(0, el.selectionStart));
  const next = before + signs(el.value.slice(el.selectionStart));
  if (next !== el.value) caret.current = before.length;
  onChange(next);
}

/** Phones turn straight quotes into curly ones, which neither language can read. */
const tidyQuotes = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/—/g, '--');
