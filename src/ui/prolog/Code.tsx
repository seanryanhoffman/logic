import { Fragment } from 'react';

const PIECES = /(%.*$|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b[A-Z_]\w*|:-|-->)/gm;

/** A Prolog program or question, with variables, quoted text and comments told apart by colour. */
export function Code({ text, inline = false }: { text: string; inline?: boolean }) {
  const inner = text.split(PIECES).map((p, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>;
    const cls = p.startsWith('%') ? 'c-note' : p.startsWith('"') || p.startsWith("'") ? 'c-text' : p === ':-' || p === '-->' ? 'c-if' : 'c-var';
    return <span key={i} className={cls}>{p}</span>;
  });
  return inline ? <code className="prolog">{inner}</code> : <pre className="commands prolog">{inner}</pre>;
}
