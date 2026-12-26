// Runs inside a learner's page before anything else. The page lives in a closed-off frame: it can't
// reach the app or the internet. This gives it a store of its own, answers its fetches from the
// card's files, reports what it writes to the console and where it goes wrong, and holds the tools
// that a card's tests use.
(function (settings) {
  'use strict';
  const { id, files, stored, firstLine, width } = settings;
  const tell = (m) => parent.postMessage({ page: id, ...m }, '*');
  const lines = [];
  let trouble = null;

  const show = (v, inside = []) => {
    if (typeof v === 'string') return JSON.stringify(v);
    if (typeof v === 'function') return `function${v.name ? ` ${v.name}` : ''}`;
    if (typeof v !== 'object' || v === null) return String(v);
    if (v instanceof Element) return `<${v.localName}${v.id ? ` id="${v.id}"` : v.className ? ` class="${v.className}"` : ''}>`;
    if (v instanceof Error) return `${v.name}: ${v.message}`;
    if (v instanceof Event) return `${v.constructor.name} ${v.type}`;
    if (inside.includes(v)) return '[circular]';
    const go = (x) => show(x, [...inside, v]);
    if (Array.isArray(v) || v instanceof NodeList || v instanceof HTMLCollection) return `[${[...v].map(go).join(', ')}]`;
    if (v instanceof Map) return `Map {${[...v].map(([k, x]) => `${go(k)} => ${go(x)}`).join(', ')}}`;
    if (v instanceof Set) return `Set {${[...v].map(go).join(', ')}}`;
    return `{${Object.keys(v).map((k) => `${/^[\w$]+$/.test(k) ? k : JSON.stringify(k)}: ${go(v[k])}`).join(', ')}}`;
  };
  const log = (...xs) => {
    const said = xs.map((x) => (typeof x === 'string' ? x : show(x))).join(' ');
    if (lines.length < 200) { lines.push(said); tell({ said }); }
  };
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) console[k] = log;

  const failed = (e, line, col) => {
    if (e && e.over) { trouble = { type: 'stopped', text: '', line: 0, col: 0 }; tell({ trouble }); return; }
    trouble ??= e instanceof Error || (e && e.name && e.message) ? { type: String(e.name), text: String(e.message), line, col } : { type: 'thrown', text: show(e), line, col };
    tell({ trouble });
  };
  const mine = (n) => (n >= firstLine ? n - firstLine + 1 : 0);
  // It's shown under the page, so the browser needn't put it among the app's own errors as well.
  addEventListener('error', (e) => { if (e.error || e.message) { e.preventDefault(); failed(e.error ?? new Error(e.message), mine(e.lineno), e.colno); } });
  addEventListener('unhandledrejection', (e) => {
    e.preventDefault();
    const at = /:(\d+):(\d+)\)?$/m.exec(String(e.reason?.stack ?? ''));
    failed(e.reason, at ? mine(Number(at[1])) : 0, at ? Number(at[2]) : 0);
  });

  // Every loop calls this; one that never ends is stopped, or it would freeze the app with it.
  let turns = 0;
  window.__turn = () => { if (++turns > 5_000_000) { const e = new Error('stopped'); e.over = true; throw e; } };

  // A store of its own. The real one isn't there in a closed-off frame.
  const store = new Map(Object.entries(stored ?? {}));
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => store.get(String(k)) ?? null,
      setItem: (k, v) => { store.set(String(k), String(v)); },
      removeItem: (k) => { store.delete(String(k)); },
      clear: () => { store.clear(); },
      key: (i) => [...store.keys()][i] ?? null,
      get length() { return store.size; },
    },
  });
  window.fetch = async (url) => {
    await new Promise((ok) => setTimeout(ok, 30));
    const name = String(url).replace(/^\.?\//, '');
    if (/^\w+:/.test(name)) throw new TypeError('Failed to fetch');
    return files[name] === undefined ? new Response('Not Found', { status: 404 }) : new Response(files[name], { status: 200 });
  };
  window.alert = (m) => { log(`(alert) ${m}`); };
  window.confirm = () => true;
  window.prompt = () => null;

  // Leaving the page is only said, not done.
  let left = null;
  const leave = (where) => { left = where; tell({ left: where }); };
  addEventListener('click', (e) => {
    const a = e.target instanceof Element && e.target.closest('a[href]');
    if (!a || e.defaultPrevented) return;
    const to = a.getAttribute('href');
    e.preventDefault();
    if (to.startsWith('#') && to.length > 1) document.getElementById(decodeURIComponent(to.slice(1)))?.scrollIntoView();
    else leave(to);
  });
  addEventListener('submit', (e) => {
    if (e.defaultPrevented) return;
    e.preventDefault();
    leave(`${e.target.getAttribute('action') ?? ''}?${new URLSearchParams(new FormData(e.target))}`);
  });

  addEventListener('load', () => {
    const size = () => tell({ height: Math.ceil(document.documentElement.getBoundingClientRect().height) });
    new ResizeObserver(size).observe(document.documentElement);
    size();
  });

  // The tools of a card's tests.
  class Fail extends Error {}
  const wait = (ms = 0) => new Promise((ok) => setTimeout(ok, ms));
  const $$ = (s) => [...document.querySelectorAll(s)];
  const $ = (s) => {
    if (s instanceof Element) return s;
    const e = document.querySelector(s);
    if (!e) throw new Fail(`There’s no \`${s}\` on the page.`);
    return e;
  };
  const tidy = (s) => s.replace(/\s+/g, ' ').trim();
  const text = (s) => tidy($(s).textContent);
  const tools = {
    $, $$, wait, text,
    has: (s) => document.querySelector(s) !== null,
    texts: (s) => $$(s).map(text),
    style: (s, p) => getComputedStyle($(s)).getPropertyValue(p),
    box: (s) => $(s).getBoundingClientRect(),
    seen: (s) => { const e = document.querySelector(s); return !!e && e.checkVisibility() && e.getBoundingClientRect().height > 0; },
    click: async (s) => { $(s).click(); await wait(); },
    type: async (s, v) => {
      const e = $(s);
      e.focus();
      if (e.type === 'checkbox' || e.type === 'radio') { if (e.checked !== v) e.click(); } else {
        e.value = v;
        e.dispatchEvent(new Event('input', { bubbles: true }));
        e.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await wait();
    },
    key: async (k, s) => { (s ? $(s) : document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); await wait(); },
    submit: async (s) => { $(s).requestSubmit(); await wait(); },
    left: () => left,
    said: () => lines.join('\n'),
    stored: (k) => store.get(k) ?? null,
    is: (got, want, what = 'It') => { if (show(got) !== show(want)) throw new Fail(`${what} should be \`${show(want)}\`, but it’s \`${show(got)}\`.`); },
    near: (got, want, what = 'It', by = 1.5) => { if (!(Math.abs(got - want) <= by)) throw new Fail(`${what} should be about ${want}, but it’s ${Math.round(got * 10) / 10}.`); },
    ok: (x, why) => { if (!x) throw new Fail(why); },
  };
  window.__check = async (test) => {
    let fail = null;
    // A closed-off frame runs in a process of its own and hears of its size a little later.
    for (let i = 0; i < 100 && innerWidth !== width; i++) await wait(20);
    await wait(20);
    if (!trouble) {
      try { await test(tools); } catch (e) { fail = e instanceof Fail ? e.message : `The check itself went wrong: ${e.name}: ${e.message}`; }
      await wait();
    }
    tell({ done: { fail, trouble, said: lines.join('\n') } });
  };
})
