import { Fragment } from 'react';
import type { PagePart } from '../../engine/types';
import { PyCode } from '../python/PyCode';

const WORDS = 'async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|finally|for|from|function|get|if|import|in|instanceof|let|new|of|return|set|static|super|switch|this|throw|try|typeof|var|void|while|yield|interface|type';
const JS = new RegExp(`(\\/\\/.*$|\\/\\*[\\s\\S]*?\\*\\/|"(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*'|\`(?:[^\`\\\\]|\\\\.)*\`|(?<![.\\w$])(?:${WORDS}|true|false|null|undefined|NaN|Infinity)(?![\\w$]|\\s*:))`, 'gm');
const HTML = /(<!--[\s\S]*?-->|"[^"\n]*"|<\/?[a-zA-Z][\w-]*|(?<=[\w"/-])\s*\/?>|<!doctype[^>]*>)/gi;
const CSS = /(\/\*[\s\S]*?\*\/|"[^"\n]*"|[\w-]+(?=\s*:[^{}]*[;}\n])|@[\w-]+)/g;

function classOf(p: string, lang: PagePart): string {
  if (/^(\/\/|\/\*|<!--)/.test(p)) return 'c-note';
  if (/^["'`]/.test(p)) return 'c-text';
  if (lang === 'js' && /^(true|false|null|undefined|NaN|Infinity)$/.test(p)) return 'c-var';
  return lang === 'css' && !p.startsWith('@') ? 'c-var' : 'c-def';
}

/** Some JavaScript, HTML or CSS, with its parts told apart by colour. */
export function WebCode({ text, lang = 'js', inline = false }: { text: string; lang?: PagePart; inline?: boolean }) {
  const inner = text.split(lang === 'js' ? JS : lang === 'html' ? HTML : CSS).map((p, i) => (i % 2 ? <span key={i} className={classOf(p, lang)}>{p}</span> : <Fragment key={i}>{p}</Fragment>));
  return inline ? <code className="source">{inner}</code> : <pre className={`commands source py ${lang}`}>{inner}</pre>;
}

/** A program in the language of its card. */
export function Code({ lang, text, inline }: { lang?: 'js'; text: string; inline?: boolean }) {
  return lang === 'js' ? <WebCode text={text} inline={inline} /> : <PyCode text={text} inline={inline} />;
}

/** Code from earlier lessons that an example builds on, named and folded away. */
export function FoldedJs({ lines }: { lines: string[] }) {
  const names = lines.flatMap((l) => /^(?:export )?(?:async )?(?:function|class|const|let) (\w+)/.exec(l)?.[1] ?? []);
  return <details className="py-files"><summary>As before: {names.map((n, i) => <Fragment key={n}>{i > 0 && ', '}<code>{n}</code></Fragment>)}</summary><WebCode text={lines.join('\n')} /></details>;
}
