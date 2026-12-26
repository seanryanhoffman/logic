import type { PageFiles } from '../engine/types';
import harness from './harness.js?raw';
import { guarded, syntaxProblem } from './source';
import type { JsError } from './engine';

// Learners' web pages. A page is made into one document and opened in a closed-off frame of the real
// browser (`sandbox`, and a policy that allows no connections); harness.js goes in first. The tests
// open every page of the course the same way (tests/pages.ts).

export interface PageJob {
  id: string;
  page: PageFiles;
  /** What's in the page's store when it opens. */
  stored?: Record<string, string>;
  /** A check to run on it: the body of an async function that gets the harness's tools. */
  test?: string;
  /** How wide the frame is that it's checked in. */
  width?: number;
}

export interface PageDone { fail: string | null; trouble: JsError | null; said: string }
export type PageMessage = { page: string; said?: string; trouble?: JsError; left?: string; height?: number; done?: PageDone };

const POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:";
const inScript = (s: string) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
const svg = (s: string) => `data:image/svg+xml,${encodeURIComponent(s)}`;

/** Whether the learner's HTML is a whole document, or only what goes in its body. */
export const isWhole = (html: string): boolean => /<!doctype|<html\b/i.test(html);

/** What keeps the page's script from running at all. */
export const scriptProblem = (js: string | undefined): JsError | null => {
  const p = js?.trim() ? syntaxProblem(js) : null;
  return p && { type: 'SyntaxError', ...p };
};

/** The page as one document. */
export function documentOf({ id, page, stored, test, width }: PageJob): string {
  const files = page.files ?? {};
  const js = page.js?.trim() && !scriptProblem(page.js) ? page.js : '';
  // Pictures come along inside the page.
  const html = (page.html ?? '').replace(/(<img\b[^>]*?\bsrc\s*=\s*)(["'])(?:\.\/)?([^"']+)\2/gi, (all, a: string, _q, name: string) => (files[name] !== undefined && name.endsWith('.svg') ? `${a}"${svg(files[name])}"` : all));
  const style = `<style>\n${(page.css ?? '').replace(/<\/style/gi, '')}\n</style>`;
  // The learner's script starts on a line of its own, so that lines in errors can be counted from there.
  const script = `<script type="module">\n${inScript(guarded(js, '__turn()'))}\n</script>`;
  const head = (firstLine: number) => `<meta http-equiv="Content-Security-Policy" content="${POLICY}"><script>${inScript(harness)}(${json({ id, files, stored, firstLine, width })});</script>`;
  const check = test === undefined ? '' : `<script>addEventListener('load', () => __check(async ({ $, $$, wait, text, has, texts, style, box, seen, click, type, key, submit, left, said, stored, is, near, ok }) => {\n${inScript(test)}\n}));</script>`;
  const build = (firstLine: number) => {
    if (!isWhole(html)) return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page</title>${head(firstLine)}${style}</head><body>\n${html}\n${js ? script : ''}${check}</body></html>`;
    // In a whole document, the style sheet and the script only count where the page asks for them.
    const linked = html
      .replace(/<link\b[^>]*\bhref\s*=\s*["'](?:\.\/)?style\.css["'][^>]*>/i, (tag) => (/rel\s*=\s*["']stylesheet["']/i.test(tag) ? style.replace('<style>', '<style data-from="style.css">') : tag))
      .replace(/<script\b[^>]*\bsrc\s*=\s*["'](?:\.\/)?app\.js["'][^>]*>\s*<\/script>/i, () => (js ? script : ''));
    // Our own part goes in where the head opens, or before everything when there's none.
    const put = /<head\b[^>]*>/i.exec(linked) ?? /<html\b[^>]*>/i.exec(linked) ?? /<!doctype[^>]*>/i.exec(linked);
    const at = put ? put.index + put[0].length : 0;
    return `${linked.slice(0, at)}${head(firstLine)}${linked.slice(at)}${check}`;
  };
  const first = build(0);
  const line = js ? first.slice(0, first.indexOf('<script type="module">\n')).split('\n').length + 1 : 1;
  return build(line);
}

/** Opens a page out of sight, runs its check and brings back what came of it. It stands on its own, because the tests run its text in a browser. */
export function checkInFrame(doc: string, id: string, width: number, limit: number): Promise<PageDone | null> {
  return new Promise((ok) => {
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts allow-forms');
    // Not beyond the edge of the screen: browsers put off drawing what's out there, and with it telling the frame its size.
    f.style.cssText = `position:fixed;left:0;top:0;border:0;width:${width}px;height:700px;opacity:0;pointer-events:none;z-index:-1`;
    f.tabIndex = -1;
    f.setAttribute('aria-hidden', 'true');
    const end = (d: PageDone | null) => { clearTimeout(timer); removeEventListener('message', heard); f.remove(); ok(d); };
    const heard = (e: MessageEvent) => { if (e.source === f.contentWindow && e.data?.page === id && e.data.done) end(e.data.done as PageDone); };
    const timer = setTimeout(() => end(null), limit);
    addEventListener('message', heard);
    f.srcdoc = doc;
    document.body.append(f);
    void f.offsetWidth;
  });
}
