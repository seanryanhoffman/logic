import { Fragment, type ReactNode } from 'react';
import { unmark } from '../../rattle/spots';

const WORDS = 'as|async|await|break|const|continue|dyn|else|enum|ensures|extern|fn|for|ghost|if|impl|in|let|loop|match|mod|move|mut|pub|ref|requires|return|static|struct|trait|type|unsafe|use|where|while|total_if|panics_only_if';
const TYPES = 'bool|char|str|String|Vec|Option|Result|Box|Self|self|[iu](?:8|16|32|64|size)|f32|f64|Some|None|Ok|Err|true|false|&mut';
const PIECES = new RegExp(`(\\/\\/.*$|"(?:[^"\\\\\\n]|\\\\.)*"|b?'(?:[^'\\\\\\n]|\\\\.)'|^\\s*#!?\\[[^\\]\\n]*\\]|\\b\\w+!|\\b(?:${WORDS})\\b|\\b(?:${TYPES})\\b)`, 'gm');
const TYPE = new RegExp(`^(${TYPES})$`);

/** Rattle's words, types, text and notes, told apart by colour. */
export function paint(text: string): ReactNode {
  return text.split(PIECES).map((p, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>;
    const cls = p.startsWith('//') ? 'c-note' : /^b?["']/.test(p) ? 'c-text' : /^\s*#/.test(p) ? 'c-if' : TYPE.test(p) ? 'c-var' : 'c-def';
    return <span key={i} className={cls}>{p}</span>;
  });
}
export const RtCode = ({ text }: { text: string }) => <pre className="commands source py">{paint(unmark(text))}</pre>;
