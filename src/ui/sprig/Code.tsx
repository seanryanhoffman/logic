import { Fragment, type ReactNode } from 'react';
import type { SprigError } from '../../sprig/read';
import { Rich } from '../study/Rich';

const PIECES = /(\/\/.*$|"[^"\n]*"|'.'|\b(?:let|fn|if|else|while|for|in|return|and|or|not)\b|\b(?:true|false)\b|\b[A-Za-z_]\w*(?=\())/gm;
/** Sprig's words, texts and notes, told apart by colour. */
export function paintSprig(text: string): ReactNode {
  return text.split(PIECES).map((p, i) => (i % 2 ? <span key={i} className={p.startsWith('//') ? 'c-note' : /^["']/.test(p) ? 'c-text' : /^(let|fn|if|else|while|for|in|return|and|or|not)$/.test(p) ? 'c-def' : 'c-var'}>{p}</span> : <Fragment key={i}>{p}</Fragment>));
}
export const SprigCode = ({ text }: { text: string }) => <pre className="commands source py">{paintSprig(text)}</pre>;
export const paintStem = (text: string): ReactNode => text.split(/((?:\/\/|#).*$|^\s*\w+:|\b[a-z]+\b(?=\s|$))/gm).map((p, i) => (i % 2 ? <span key={i} className={/^(\/\/|#)/.test(p) ? 'c-note' : p.endsWith(':') ? 'c-var' : 'c-def'}>{p}</span> : <Fragment key={i}>{p}</Fragment>));

/** What's wrong with a program and where: the line, with the place marked below it. */
export function SprigErrors({ errors, text }: { errors: readonly SprigError[]; text: string }) {
  const lines = text.split('\n');
  return (
    <div className="pl-notes" data-testid="program-notes" role="status">
      {errors.slice(0, 3).map((e, i) => (
        <div key={i} className="mistake">
          <p className="small"><strong>Line {e.at.line}. </strong></p>
          <pre className="source at">{`${lines[e.at.line - 1] ?? ''}\n${' '.repeat(Math.max(0, e.at.col - 1))}${'^'.repeat(Math.max(1, Math.min(e.at.len, 40)))}`}</pre>
          <p><Rich text={e.message} /></p>
        </div>
      ))}
      {errors.length > 3 && <p className="muted small">And {errors.length - 3} more.</p>}
    </div>
  );
}
