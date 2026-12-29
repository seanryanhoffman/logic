import { Fragment } from 'react';
import type { CResult, CRunResult } from '../../os/c';
import { endOf, plainly } from '../../os/c';
import { Rich } from '../study/Rich';

const WORDS = 'auto|break|case|const|continue|default|do|else|enum|extern|for|goto|if|return|sizeof|static|struct|switch|typedef|union|volatile|while';
const TYPES = 'char|double|float|int|long|short|signed|unsigned|void|size_t|ssize_t|pid_t|pthread_t|pthread_mutex_t|pthread_cond_t|sem_t|FILE|uint8_t|uint32_t|NULL';
const PIECES = new RegExp(`(\\/\\/.*$|\\/\\*[\\s\\S]*?\\*\\/|"(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*'|^\\s*#\\s*\\w+(?:\\s*<[^>\\n]*>)?|\\b(?:${WORDS}|${TYPES})\\b)`, 'gm');
const TYPE = new RegExp(`^(${TYPES})$`);

/** A C program or line, with its words, types, text and comments told apart by colour. */
export function CCode({ text, inline = false }: { text: string; inline?: boolean }) {
  const inner = text.split(PIECES).map((p, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>;
    const cls = /^(\/\/|\/\*)/.test(p) ? 'c-note' : /^["']/.test(p) ? 'c-text' : TYPE.test(p) ? 'c-var' : 'c-def';
    return <span key={i} className={cls}>{p}</span>;
  });
  return inline ? <code className="source">{inner}</code> : <pre className="commands source py">{inner}</pre>;
}

export function GivenC({ lines, label }: { lines?: string[]; label: string }) {
  if (!lines) return null;
  if (lines.length <= 10) return <><p className="label">{label}</p><CCode text={lines.join('\n')} /></>;
  return <details className="py-files"><summary>{label} ({lines.length} lines)</summary><CCode text={lines.join('\n')} /></details>;
}

/** What the compiler said. Warnings only matter once there are no errors. */
export function Says({ result }: { result: CResult }) {
  const errors = result.says.filter((s) => s.kind === 'error');
  const all = errors.length ? errors : result.says;
  if (!all.length) return result.built ? null : <p className="error small">The compiler didn’t take it.</p>;
  return (
    <ul className="pl-notes" data-testid="program-notes">
      {all.map((s, i) => {
        const plain = plainly(s.text);
        return (
          <li key={i} className={s.kind === 'warning' ? 'warning' : undefined}>
            {s.line !== undefined && <strong>Line {s.line}. </strong>}{s.kind === 'warning' && 'A warning: '}{plain ? <Rich text={plain} /> : 'The compiler says:'} <code className="source">{s.text}</code>
          </li>
        );
      })}
    </ul>
  );
}

/** What a run printed, and how it ended. */
/** `brief`: how it ended has been said already. */
export function CScreen({ run, brief }: { run: CRunResult; brief?: boolean }) {
  const end = endOf(run);
  return (
    <div data-testid="reply">
      {run.out && <pre className="py-screen">{run.out.replace(/\n$/, '')}</pre>}
      {run.err.trim() && <><p className="muted small">On its line for errors (stderr):</p><pre className="py-screen quiet">{run.err.replace(/\n$/, '')}</pre></>}
      {end && !brief && <p className="error small">{run.reach?.line !== undefined && `Line ${run.reach.line}: `}<Rich text={end} /></p>}
      {run.kept !== undefined && !brief && <p className="error small">{run.kept === 1 ? 'One piece of memory from malloc is' : `${run.kept} pieces of memory from malloc are`} never given back.</p>}
      {!run.out && !run.err.trim() && !end && <p className="muted small">It ran, and printed nothing.</p>}
      {!end && run.code !== 0 && <p className="muted small">It ended with {run.code}.</p>}
      {Object.entries(run.files).map(([n, t]) => t !== null && <div key={n}><p className="muted small">The file <code>{n}</code> afterwards:</p><pre className="py-screen quiet">{t.replace(/\n$/, '')}</pre></div>)}
    </div>
  );
}
