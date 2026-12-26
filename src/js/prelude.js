// Runs inside QuickJS before any program: the things a browser gives JavaScript and the bare
// engine doesn't (console, timers, fetch), and the way values are shown. Waiting is played: the
// clock jumps to the next timer, so nothing takes real time and the order is always the same.
(function (say, files) {
  'use strict';
  const G = globalThis;
  const { stringify, parse } = JSON;
  const { keys, getPrototypeOf, getOwnPropertyDescriptor } = Object;
  const isArray = Array.isArray;
  const text = String;
  const E = Error, M = Map, S = Set, D = Date, R = RegExp, P = Promise, W = WeakMap;
  const fnText = Function.prototype.toString;
  const MOST = 200;

  const plainKey = /^[A-Za-z_$][\w$]*$/;
  /** A value the way it would be written in a program, as far as it can be. `sorted`: for comparing, keys in order. */
  function show(v, sorted, inside = []) {
    switch (typeof v) {
      case 'string': return stringify(v);
      case 'number': return v === 0 && 1 / v < 0 ? '-0' : text(v);
      case 'bigint': return `${v}n`;
      case 'symbol': return text(v);
      case 'function': {
        const isClass = /^class\b/.test(fnText.call(v));
        return `${isClass ? 'class' : 'function'}${v.name ? ` ${v.name}` : ''}`;
      }
      case 'object': break;
      default: return text(v);
    }
    if (v === null) return 'null';
    if (inside.includes(v)) return '[circular]';
    const deeper = [...inside, v];
    const each = (xs, f) => {
      const out = [];
      for (const x of xs) {
        if (out.length === MOST) { out.push('…'); break; }
        out.push(f(x));
      }
      return out.join(', ');
    };
    const go = (x) => show(x, sorted, deeper);
    if (v instanceof E) return `${v.name}: ${v.message}`;
    if (v instanceof D) return `Date ${isNaN(v) ? 'Invalid Date' : v.toISOString()}`;
    if (v instanceof R) return text(v);
    if (v instanceof P) return 'Promise {}';
    const proto = getPrototypeOf(v);
    const own = proto && proto !== Object.prototype && getOwnPropertyDescriptor(proto, 'constructor')?.value?.name;
    if (isArray(v)) {
      const out = [];
      for (let i = 0; i < v.length; i++) {
        if (out.length === MOST) { out.push('…'); break; }
        if (i in v) { out.push(go(v[i])); continue; }
        let n = 0;
        while (i + n < v.length && !(i + n in v)) n++;
        out.push(`<${n} empty>`);
        i += n - 1;
      }
      return `[${out.join(', ')}]`;
    }
    if (v instanceof M) return `${own || 'Map'} {${each(v, ([k, x]) => `${go(k)} => ${go(x)}`)}}`;
    if (v instanceof S) return `${own || 'Set'} {${each(v, go)}}`;
    const ks = keys(v);
    if (sorted) ks.sort();
    const body = each(ks, (k) => {
      const d = getOwnPropertyDescriptor(v, k);
      return `${plainKey.test(k) ? k : stringify(k)}: ${d.get ? '[getter]' : go(d.value)}`;
    });
    return `${own ? `${own} ` : ''}{${body}}`;
  }

  // The console.
  const log = (...xs) => { say(xs.map((x) => (typeof x === 'string' ? x : show(x))).join(' ')); };
  G.console = { log, info: log, warn: log, error: log, debug: log };

  // Timers, on a clock that jumps.
  let clock = 0;
  let last = 0;
  let timers = [];
  const add = (f, ms, args, every) => {
    if (typeof f !== 'function') throw new TypeError('the first argument of a timer must be a function');
    const wait = Math.max(0, Number(ms) || 0);
    timers.push({ id: ++last, at: clock + wait, f, args, every: every ? Math.max(1, wait) : 0 });
    return last;
  };
  G.setTimeout = function setTimeout(f, ms, ...args) { return add(f, ms, args, false); };
  G.setInterval = function setInterval(f, ms, ...args) { return add(f, ms, args, true); };
  G.clearTimeout = G.clearInterval = function clearTimeout(id) { timers = timers.filter((t) => t.id !== id); };
  const next = () => {
    if (!timers.length) return false;
    const t = timers.reduce((a, b) => (b.at < a.at ? b : a));
    clock = t.at;
    // One that repeats goes to the back of the queue, as in a browser.
    timers = timers.filter((x) => x !== t);
    if (t.every) timers.push({ ...t, at: clock + t.every });
    t.f(...t.args);
    return true;
  };
  const began = D.now();
  D.now = () => began + clock;
  G.queueMicrotask = function queueMicrotask(f) { P.resolve().then(f); };

  const copy = (v, seen = new W()) => {
    if (typeof v === 'function' || typeof v === 'symbol') throw new TypeError(`${show(v)} can't be cloned`);
    if (typeof v !== 'object' || v === null) return v;
    if (seen.has(v)) return seen.get(v);
    let c;
    if (v instanceof D) return new D(v.getTime());
    if (isArray(v)) { seen.set(v, c = []); v.forEach((x, i) => { c[i] = copy(x, seen); }); return c; }
    if (v instanceof M) { seen.set(v, c = new M()); for (const [k, x] of v) c.set(copy(k, seen), copy(x, seen)); return c; }
    if (v instanceof S) { seen.set(v, c = new S()); for (const x of v) c.add(copy(x, seen)); return c; }
    seen.set(v, c = {});
    for (const k of keys(v)) c[k] = copy(v[k], seen);
    return c;
  };
  G.structuredClone = function structuredClone(v) { return copy(v); };

  // The internet, played: the card's files, and nothing else.
  class Response {
    #body; #used = false;
    constructor(body, status) { this.#body = body; this.status = status; this.ok = status >= 200 && status < 300; }
    async text() {
      if (this.#used) throw new TypeError('the body has already been read');
      this.#used = true;
      return this.#body;
    }
    async json() { return parse(await this.text()); }
  }
  G.fetch = function fetch(url) {
    return new P((ok, bad) => {
      add(() => {
        const name = text(url).replace(/^\.?\//, '');
        if (/^\w+:/.test(name)) bad(new TypeError('Failed to fetch'));
        else if (files[name] === undefined) ok(new Response('Not Found', 404));
        else ok(new Response(files[name], 200));
      }, 100, [], false);
    });
  };

  const describe = (e) => stringify(e instanceof E
    ? { type: text(e.name), text: text(e.message), stack: text(e.stack ?? '') }
    : { type: 'thrown', text: show(e), stack: '' });
  return { show: (v) => (v === undefined ? undefined : show(v)), canon: (v) => show(v, true), next, describe };
})
