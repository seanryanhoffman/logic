import { useLayoutEffect, useRef } from 'react';

const PROGRAM_KEYS = [':-', ',', '.', '(', ')', '[', '|', ']', '_', '=', '\\+', '-->'];
const QUESTION_KEYS = ['(', ')', ',', '[', '|', ']', '_', '=', '\\+'];

interface Props {
  value: string;
  onChange: (v: string) => void;
  label: string;
  testId: string;
  /** One line: Enter runs it. */
  onEnter?: () => void;
  placeholder?: string;
  minRows?: number;
}

/** A plain code box with a row of the signs a phone keyboard hides. A new line keeps its indent. */
export function CodeEditor({ value, onChange, label, testId, onEnter, placeholder, minRows = 4 }: Props) {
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
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    if (onEnter) {
      e.preventDefault();
      onEnter();
      return;
    }
    const line = value.slice(0, box.current!.selectionStart).split('\n').pop()!;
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
          ref={box} data-testid={testId} className="prolog" value={value} placeholder={placeholder}
          rows={onEnter ? 1 : Math.max(minRows, value.split('\n').length + 1)}
          autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
          onChange={(e) => onChange(tidyQuotes(e.target.value))} onKeyDown={onKeyDown}
        />
      </label>
      <div className="sandbox-keys" role="toolbar" aria-label={`Signs for ${label.toLowerCase()}`}>
        {(onEnter ? QUESTION_KEYS : PROGRAM_KEYS).map((k) => (
          <button key={k} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(k === ':-' || k === '-->' ? ` ${k} ` : k)}>{k}</button>
        ))}
      </div>
    </div>
  );
}

/** Phones turn straight quotes into curly ones, which Prolog can't read. */
const tidyQuotes = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/—/g, '--');
