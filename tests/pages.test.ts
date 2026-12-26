import { describe, expect, it } from 'vitest';
import { documentOf, scriptProblem } from '../src/js/page';
import { openPage, pageProblem } from './pages';

const t = (...js: string[]) => [{ that: 'It works.', js }];

describe('learners’ pages', () => {
  const page = { html: '<p id="n">0</p>\n<button>+</button>', css: '#n { color: rgb(1, 2, 3); }', js: 'let n = 0;\ndocument.querySelector("button").addEventListener("click", () => {\n  n++;\n  document.querySelector("#n").textContent = n;\n});' };
  it('are clicked, read and measured', async () => {
    expect(await pageProblem(page, t('is(style("#n", "color"), "rgb(1, 2, 3)");', 'await click("button");', 'await click("button");', 'is(text("#n"), "2");'))).toBeNull();
    expect(await pageProblem(page, t('await click("button");', 'is(text("#n"), "5", "The number");'))).toBe('It works. | The number should be `"5"`, but it’s `"1"`.');
    expect(await pageProblem(page, t('await click("#no");'))).toMatch(/There’s no `#no` on the page/);
    expect(await pageProblem(page, [{ that: 'wide', width: 900, js: ['is(innerWidth, 900);'] }])).toBeNull();
  });
  it('say where a script goes wrong', async () => {
    expect((await openPage({ html: '<p>a</p>', js: 'const a = 1;\n\ndocument.querySelector("#no").textContent = 1;' }))?.trouble).toMatchObject({ type: 'TypeError', line: 3 });
    expect((await openPage({ html: '<!doctype html>\n<html>\n<head><title>x</title></head>\n<body>\n<script src="app.js"></script>\n</body></html>', js: '\nnope();' }))?.trouble).toMatchObject({ type: 'ReferenceError', line: 2 });
    expect((await openPage({ html: '<button>a</button>', js: 'document.querySelector("button").onclick = () => {\n  a.b;\n};' }, { js: ['await click("button");'] }))?.trouble).toMatchObject({ line: 2 });
    expect((await openPage({ js: 'async function f() {\n  throw new Error("no");\n}\nf();' }))?.trouble).toMatchObject({ type: 'Error', text: 'no', line: 2 });
    expect(scriptProblem('let a = ;')).toMatchObject({ type: 'SyntaxError', line: 1 });
  });
  it('are stopped when they never end', async () => {
    expect((await openPage({ js: 'while (true) {}' }))?.trouble?.type).toBe('stopped');
    expect((await openPage({ js: 'for (;;) { try { for (;;) {} } catch {} }' }))?.trouble?.type).toBe('stopped');
  });
  it('can’t get out', async () => {
    const r = await openPage({
      html: '<a href="https://example.com/">x</a><form action="/send"><input name="q" value="a b"><button>go</button></form>',
      js: 'let out = "";\ntry { out += parent.document.title; } catch (e) { out += e.name; }\nconst r = await fetch("https://example.com/").catch((e) => e);\nconsole.log(out, r.message);\nawait new Promise((ok) => { const i = new Image(); i.onload = i.onerror = (e) => { console.log(e.type); ok(); }; i.src = "https://example.com/x.png"; });\nconst x = new XMLHttpRequest();\nx.open("GET", "https://example.com/");\nx.onerror = () => console.log("closed");\nx.send();',
    }, { js: ['await wait(100);', 'await click("a");', 'is(left(), "https://example.com/");', 'await click("button");', 'is(left(), "/send?q=a+b");'] });
    expect(r).toEqual({ fail: null, trouble: null, said: 'SecurityError Failed to fetch\nerror\nclosed' });
  });
  it('have a store and files of their own', async () => {
    const r = await openPage({ html: '<img src="dog.svg" alt="dog">', files: { 'dog.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="20"/>', 'a.json': '[1, 2]' }, js: 'localStorage.setItem("b", localStorage.getItem("a") + "!");\nconst r = await fetch("a.json");\nconsole.log(await r.json(), (await fetch("b.json")).status);' }, { stored: { a: 'coi' }, js: ['await wait(100);', 'is(stored("b"), "coi!");', 'is(box("img").width, 30);'] });
    expect(r).toEqual({ fail: null, trouble: null, said: '[1, 2] 404' });
  });
  it('a whole document only gets the style sheet and script it asks for', async () => {
    const whole = (more: string) => `<!doctype html>\n<html lang="jbo">\n<head>\n<title>coi</title>\n${more}\n</head>\n<body><p>a</p></body>\n</html>`;
    const css = 'p { color: rgb(9, 9, 9); }';
    expect(await pageProblem({ html: whole('<link rel="stylesheet" href="style.css">'), css }, t('is(style("p", "color"), "rgb(9, 9, 9)");', 'is(document.title, "coi");', 'is(document.documentElement.lang, "jbo");', 'is(document.compatMode, "CSS1Compat");'))).toBeNull();
    expect(await pageProblem({ html: whole(''), css }, t('is(style("p", "color"), "rgb(0, 0, 0)");'))).toBeNull();
    expect(documentOf({ id: 'a', page: { js: 'let s = "</script>";' } })).not.toContain('"</script>"');
  });
});
