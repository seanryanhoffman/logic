import { Fragment, useState } from 'react';
import { withShared } from '../../python/files';
import { Code } from '../js/Code';
import { saveFile } from '../saveFile';

const WORDS = 'False|None|True|and|as|assert|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield|match|case';
const PIECES = new RegExp(`(#.*$|[rbfRBF]{0,2}"""[\\s\\S]*?"""|[rbfRBF]{0,2}"(?:[^"\\\\\\n]|\\\\.)*"|[rbfRBF]{0,2}'(?:[^'\\\\\\n]|\\\\.)*'|\\b(?:${WORDS})\\b)`, 'gm');

/** A Python program or line, with its keywords, text and comments told apart by colour. */
export function PyCode({ text, inline = false }: { text: string; inline?: boolean }) {
  const inner = text.split(PIECES).map((p, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>;
    const cls = p.startsWith('#') ? 'c-note' : /^[rbfRBF]{0,2}["']/.test(p) ? 'c-text' : /^(False|None|True)$/.test(p) ? 'c-var' : 'c-def';
    return <span key={i} className={cls}>{p}</span>;
  });
  return inline ? <code className="source">{inner}</code> : <pre className="commands source py">{inner}</pre>;
}

/** Code that's there before the learner's own; a long piece is folded away. */
export function Given({ lines, lang, file }: { lines?: string[]; lang?: 'js'; file?: string }) {
  if (!lines) return null;
  if (lines.length <= 14) return <><p className="label">{file ? `The program that uses ${file}` : 'Runs first'}</p><Code lang={lang} text={lines.join('\n')} /></>;
  return <details className="py-files"><summary>The code that {file ? `uses ${file}` : 'runs first'} ({lines.length} lines)</summary><Code lang={lang} text={lines.join('\n')} /></details>;
}

/** Code from earlier lessons that an example builds on, named and folded away. */
export function Folded({ lines }: { lines: string[] }) {
  const names = lines.flatMap((l) => /^(?:def|class) (\w+)/.exec(l)?.[1] ?? []);
  return <details className="py-files"><summary>As before: {names.map((n, i) => <Fragment key={n}>{i > 0 && ', '}<code>{n}</code></Fragment>)}</summary><PyCode text={lines.join('\n')} /></details>;
}

/** One file; a large shared one (`@words.tsv`) is only fetched when it's opened, and shown in part. */
function FileView({ name, text }: { name: string; text: string }) {
  const shared = text.startsWith('@');
  const [loaded, setLoaded] = useState(shared ? '' : text);
  const all = loaded.replace(/\n$/, '').split('\n');
  const most = shared ? 6 : 40;
  return (
    <details className="py-files" open={!shared && all.length <= 8}
      onToggle={(e) => { if (shared && !loaded && e.currentTarget.open) void withShared({ [name]: text }).then((f) => setLoaded(f[name]!)); }}>
      <summary>The file <code>{name}</code></summary>
      <pre className="commands">{all.slice(0, most).join('\n')}</pre>
      {all.length > most && <p className="muted small">The first {most} of {all.length.toLocaleString('en')} lines.</p>}
      {shared && loaded && <button type="button" className="link small" onClick={() => saveFile(name, loaded)}>Save a copy</button>}
    </details>
  );
}

/** The files a program finds in its folder. */
export function Files({ files }: { files?: Record<string, string> }) {
  return files ? <>{Object.entries(files).map(([name, text]) => <FileView key={name} name={name} text={text} />)}</> : null;
}
