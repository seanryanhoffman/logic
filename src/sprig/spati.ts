import { BUILTIN, MOST, SprigError, type At, type BinOp, type Expr, type Program, type Stmt } from './read';

// Spati: the language of Course 16 in Lojban. Every program is a Lojban text that camxes accepts, and its tree is a
// Sprig tree, so that all later stages stay as they are. It has only whole numbers: no lists, no truth values in names.
//
//   li mu goi xy                                   let x = 5;
//   xy binxo li xy su'i pa                         x = x + 1;
//   ko ciska li xy                                 print(x);
//   ko ciska lu coi munje li'u                     writes the text and ends the line
//   ko ciska lo mokca be li xy ce'o li ybu         dot(x, y);    with vimcu: undot(x, y);
//   va'o lo nu li xy zmadu li mu zo'u tu'e … tu'u  if x > 5 { … }
//   .i va'o nai ku zo'u tu'e … tu'u                else { … }
//   ca'o lo nu … zo'u tu'e … tu'u                  while … { … }
//   li ma'o fy boi xy boi ybu zo'u tu'e … tu'u     fn f(x, y) { … }
//   li xy danfu                                    return x;

export interface Piece { text: string; at: At; /** How it's written in the program. */ raw: string }

const DIGITS: Record<string, string> = { no: '0', pa: '1', re: '2', ci: '3', vo: '4', mu: '5', xa: '6', ze: '7', bi: '8', so: '9', dau: '10' };
const letter = (w: string) => /^(?:[bcdfgjklmnprstvxz]y|[aeiouy]bu|y'y)$/.test(w);
const digit = (w: string) => Object.hasOwn(DIGITS, w) && w !== 'dau';
/** The words that mean something to Spati. */
export const SPATI_WORDS = ['i', "ni'o", 'li', "lo'o", 'goi', 'cu', 'binxo', 'danfu', 'ko', 'ciska', 'vimcu', 'lu', "li'u", 'lo', 'mokca', 'be', "be'o", "ce'o", "va'o", "ca'o", 'nai', 'ku', 'nu', 'kei', "zo'u", "tu'e", "tu'u", 'na', 'zmadu', 'mleca', 'du', 'ge', 'ga', 'gi', "su'i", "vu'u", "pi'i", "fe'i", "na'u", 've', 'dilcu', "te'u", "bi'e", 'vei', "ve'o", "va'a", "ni'u", "ma'o", 'boi', "ku'e", "pe'o", "mo'e", 'batke'] as const;
const KNOWN = new Set<string>(SPATI_WORDS);
const known = (w: string) => KNOWN.has(w) || letter(w) || digit(w) || w === 'dau';

/** Short words may be written together, such as `lonu` or `pano`. */
function split(w: string): string[] | null {
  if (known(w)) return [w];
  const best: (string[] | null)[] = [[]];
  for (let i = 1; i <= w.length; i++) {
    best[i] = null;
    for (let j = Math.max(0, i - 5); j < i; j++) if (best[j] && known(w.slice(j, i)) && !best[i]) best[i] = [...best[j]!, w.slice(j, i)];
  }
  return best[w.length]!;
}

/** The words of a text. What stands between `lu` and `li'u` stays one piece. */
export function piecesOf(text: string): Piece[] {
  const out: Piece[] = [];
  let quote: { at: At; from: number } | null = null;
  let start = 0;
  text.split('\n').forEach((line, n) => {
    for (const m of line.matchAll(/[^\s.]+/g)) {
      const raw = m[0];
      const w = raw.toLowerCase().replace(/[’`h]/g, "'");
      const at: At = { line: n + 1, col: m.index + 1, len: raw.length };
      if (quote) {
        if (w !== "li'u") continue;
        out.push({ text: '"', raw: text.slice(quote.from, start + m.index).replace(/\s+/g, ' ').trim(), at: quote.at });
        quote = null;
      }
      const parts = split(w);
      if (!parts) { out.push({ text: w, raw, at }); continue; }
      let col = at.col;
      for (const p of parts) { out.push({ text: p, raw: p, at: { line: at.line, col, len: p.length } }); col += p.length; }
      if (w === 'lu') quote = { at, from: start + m.index + raw.length };
    }
    start += line.length + 1;
  });
  const lines = text.split('\n');
  out.push({ text: '', raw: '', at: { line: lines.length, col: lines.at(-1)!.length + 1, len: 1 } });
  return out;
}

const REL: Record<string, [BinOp, BinOp]> = { zmadu: ['>', '<='], mleca: ['<', '>='], du: ['==', '!='] };
const OPS: Record<string, BinOp> = { "su'i": '+', "vu'u": '-', "pi'i": '*' };
/** Where something new begins, after a mistake. */
const FRESH = ['i', "ni'o"];

/** The tree of a program in Spati. With `errors`, it goes on after a mistake at the next sentence. */
export function parseSpati(text: string, errors?: SprigError[]): Program {
  const words = piecesOf(text);
  let i = 0;
  const now = () => words[i]!;
  const is = (...t: string[]) => t.includes(now().text);
  const ended = () => i === words.length - 1;
  const next = () => (ended() ? now() : words[i++]!);
  const fail = (message: string, at = now().at): never => { throw new SprigError(message, at); };
  const shown = () => (ended() ? 'the end of the program' : now().text === '"' ? 'a text' : `\`${now().raw}\``);
  const want = (t: string, why: string): Piece => {
    if (is(t)) return next();
    const last = words[i - 1];
    if (!ended() && !known(now().text) && now().text !== '"') strange();
    return fail(`Here \`${t}\` is missing${why}.${ended() ? '' : ` Instead there’s ${shown()}.`}`, last ? { line: last.at.line, col: last.at.col + last.at.len, len: 1 } : undefined);
  };
  const strange = (): never => fail(`Spati doesn’t know the word \`${now().raw}\`.`);
  const may = (...t: string[]) => { if (is(...t)) next(); };

  /** Letters in a row are one name, digits after them too. */
  function name(): { name: string; at: At } {
    const at = now().at;
    let s = '';
    while (letter(now().text) || (s && digit(now().text))) s += next().text.replace("'", 'h');
    if (!s) fail(`Here a name should stand, a letter such as \`xy\`, not ${shown()}.`);
    return { name: s, at };
  }
  const operand = () => letter(now().text) || digit(now().text) || is('dau', 'vei', "va'a", "ni'u", "ma'o", "mo'e", "pe'o");
  function number(): Expr {
    const at = now().at;
    const minus = is("ni'u");
    if (minus) next();
    let s = '';
    if (is('dau')) { next(); s = '10'; } else while (digit(now().text)) s += DIGITS[next().text];
    if (!s) fail(`After \`ni'u\` a number should stand, not ${shown()}.`);
    if (letter(now().text)) fail('Between a number and a letter a sign is missing, such as `pi\'i`.');
    if (Number(s) > 32767) fail(`${s} is too big: numbers go up to 32767.`, at);
    const n: Expr = { k: 'num', n: Number(s), at };
    return minus ? { k: 'un', op: '-', a: n, at } : n;
  }
  /** `ni'u` and `dau` are digits to Lojban, so they'd stick to a letter or number that isn't closed. */
  const close = () => { if (is("ni'u", 'dau') || digit(now().text)) fail(`Put \`boi\` before \`${now().raw}\`. Otherwise it still belongs to \`${words[i - 1]!.raw}\`.`); may('boi'); };
  function one(): Expr {
    const at = now().at;
    if (digit(now().text) || is('dau', "ni'u")) { const e = number(); close(); return e; }
    if (letter(now().text)) { const n = name(); close(); return { k: 'name', ...n }; }
    if (is('vei')) { next(); const e = mekso(); may("ve'o"); return e; }
    if (is("mo'e")) { next(); want('lo', ' after `mo\'e`'); want('batke', ' after `lo`'); may('ku'); const open = !is("te'u"); may("te'u"); if (open && is('goi')) fail('Before `goi` close the button with `te\'u`. Otherwise the name would be the button’s, not the number’s.'); return { k: 'call', f: 'key', args: [], at }; }
    may("pe'o");
    if (is("va'a")) {
      next();
      const a = some("`va'a`");
      if (a.length > 1) fail('`va\'a` turns the sign of one number. Close it with `ku\'e` before the next one.', at);
      return { k: 'un', op: '-', a: a[0]!, at };
    }
    if (is("ma'o")) {
      next();
      const f = name();
      const closed = is('boi') ? 'boi' : is("te'u") ? "te'u" : null;
      may('boi', "te'u");
      if (!operand()) fail(`What is \`${f.name}\` applied to? After \`boi\` its inputs should stand.`, f.at);
      if (!closed) fail(`Close the function’s name with \`${is("va'a", "ma'o", "pe'o") ? "te'u" : 'boi'}\`: \`ma'o ${words.slice(words.findIndex((w) => w.at === f.at), i).map((w) => w.raw).join(' ')} ${is("va'a", "ma'o", "pe'o") ? "te'u" : 'boi'} …\``, f.at);
      // To Lojban these are signs like plus, so `fy boi va'a xy` would be one expression.
      if (closed === 'boi' && is("va'a", "ma'o", "pe'o")) fail(`Before \`${now().raw}\` the function’s name has to be closed with \`te'u\` instead of \`boi\`.`, words[i - 1]!.at);
      const args = some('the inputs of `' + f.name + '`');
      if (args.length > MOST) fail(`A function takes at most ${MOST} inputs.`, f.at);
      return { k: 'call', f: f.name, args, at };
    }
    if (!ended() && !known(now().text) && now().text !== '"') strange();
    return fail(`Here a number should stand, not ${shown()}.`);
  }
  /** Everything up to `ku'e`, or as long as there's more. To Lojban a sign may begin an expression too (`su'i pa` is one),
   *  so before a sign only `ku'e` can end the row. */
  function some(what: string): Expr[] {
    const out = [one()];
    while (operand()) out.push(one());
    if (is(...Object.keys(OPS), "na'u", "fe'i")) fail(`Close ${what} with \`ku'e\` before \`${now().raw}\`. Otherwise Lojban takes \`${now().raw} …\` as one more input.`);
    may("ku'e");
    return out;
  }
  function sign(): BinOp | null {
    if (is("fe'i")) fail('`fe\'i` divides exactly: 7 `fe\'i` 2 is three and a half, and Spati has only whole numbers. For the quotient write `na\'u dilcu`.');
    if (is("na'u")) {
      next();
      const rest = is('ve');
      if (rest) next();
      want('dilcu', ` after \`${rest ? 've' : 'na\'u'}\``);
      may("te'u");
      return rest ? '%' : '/';
    }
    const op = OPS[now().text];
    if (op) next();
    return op ?? null;
  }
  const bin = (op: BinOp, a: Expr, b: Expr): Expr => ({ k: 'bin', op, a, b, at: a.at });
  function tight(): Expr {
    const a = one();
    if (!is("bi'e")) return a;
    next();
    const op = sign() ?? fail(`After \`bi'e\` a sign should stand, such as \`pi'i\`, not ${shown()}.`);
    return bin(op, a, tight());
  }
  /** From left to right, all signs alike, as Lojban has it. */
  function mekso(): Expr {
    let a = tight();
    for (;;) {
      const op = sign();
      if (!op) { if (operand()) fail('Between two numbers a sign is missing, such as `su\'i`.'); return a; }
      a = bin(op, a, tight());
    }
  }
  /** `li` with a number after it, or just a name. */
  function sumti(): Expr {
    if (letter(now().text)) { const n = name(); may('boi'); return { k: 'name', ...n }; }
    want('li', ' before the number');
    const e = mekso();
    may("lo'o");
    return e;
  }
  function condition(): Expr {
    const at = now().at;
    if (is('ge', 'ga')) {
      const op = next().text === 'ge' ? 'and' : 'or';
      const a = condition();
      want('gi', ` between the two halves of \`${op === 'and' ? 'ge' : 'ga'}\``);
      return { k: 'bin', op, a, b: condition(), at };
    }
    const a = sumti();
    may('cu');
    const not = is('na');
    if (not) next();
    const r = REL[now().text] ?? fail(`Here \`zmadu\`, \`mleca\` or \`du\` should stand, not ${shown()}.`);
    next();
    return bin(r[not ? 1 : 0], a, sumti());
  }
  function event(): Expr {
    want('lo', '');
    want('nu', ' after `lo`');
    const c = condition();
    may('kei');
    may('ku');
    return c;
  }
  function block(): Stmt[] {
    want("zo'u", ' after the condition');
    return body();
  }
  function body(): Stmt[] {
    const open = want("tu'e", ' to open the group');
    const out: Stmt[] = [];
    while (!is("tu'u")) {
      if (ended()) fail('This `tu\'e` is never closed with `tu\'u`.', open.at);
      if (is(...FRESH)) { fresh(); continue; }
      careful(() => { out.push(sentence()); stop(); });
    }
    next();
    return out;
  }
  /** `ni'o` begins a new paragraph and does the work of `.i`. */
  const fresh = () => { if (next().text === "ni'o" && is('i')) careful(() => fail('After `ni\'o` there’s no `.i`. It begins the sentence by itself.')); };
  /** Sentences are told apart by `.i`. */
  const stop = () => { if (!ended() && !is(...FRESH, "tu'u")) { if (!known(now().text)) strange(); fail(`Before the next sentence \`.i\` is missing. Here’s ${shown()}.`); } };
  const say = (f: string, args: Expr[], at: At): Stmt => ({ k: 'do', e: { k: 'call', f, args, at }, at });
  function point(): Expr[] {
    want('lo', '');
    want('mokca', ' after `lo`');
    want('be', ' after `mokca`');
    const x = sumti();
    want("ce'o", ' between the two numbers of the place');
    const y = sumti();
    may("be'o");
    may('ku');
    return [x, y];
  }
  function sentence(): Stmt {
    const at = now().at;
    if (is('ko')) {
      next();
      may('cu');
      if (is('vimcu')) { next(); return say('undot', point(), at); }
      want('ciska', ' after `ko`');
      if (is('lo')) return say('dot', point(), at);
      if (is('lu')) {
        next();
        if (!is('"')) fail('This `lu` is never closed with `li\'u`.', at);
        const s = next();
        next();
        return say('write', [{ k: 'text', s: `${s.raw}\n`, at: s.at }], at);
      }
      return say('print', [sumti()], at);
    }
    if (is("va'o")) {
      next();
      if (is('nai')) fail('There’s no `va\'o lo nu` right before this `va\'o nai`.', at);
      const c = event();
      const yes = block();
      // The other branch is a sentence of its own.
      if (FRESH.includes(now().text) && words[i + 1]?.text === "va'o" && words[i + 2]?.text === 'nai') {
        i += 3;
        may('ku');
        return { k: 'if', c, yes, no: block(), at };
      }
      return { k: 'if', c, yes, no: null, at };
    }
    if (is("ca'o")) { next(); return { k: 'while', c: event(), body: block(), at }; }
    if (is("tu'e")) return { k: 'block', body: body(), at };
    if (!is('li') && !letter(now().text)) { if (!known(now().text)) strange(); fail(`No sentence of Spati begins with \`${now().raw}\`.`); }
    const bare = !is('li');
    const e = sumti();
    if (is('goi')) {
      next();
      return { k: 'let', name: name().name, e, at };
    }
    if (is('cu')) { next(); if (!is('binxo', 'danfu')) fail(`After \`cu\`, \`binxo\` or \`danfu\` should stand, not ${shown()}.`); }
    if (is('binxo')) {
      if (!bare || e.k !== 'name') fail('Only a name can get a new value, and it stands without `li`.', at);
      next();
      return { k: 'set', name: (e as { name: string }).name, e: sumti(), at };
    }
    if (is('danfu')) { next(); return { k: 'return', e, at }; }
    if (is("zo'u")) fail('A function can’t stand inside something else, and it begins with `li ma\'o` and its name.', at);
    if (e.k !== 'call' || Object.hasOwn(BUILTIN, e.f)) fail(ended() || is(...FRESH, "tu'u") ? 'This number is worked out, but nothing is done with it.' : `What about this number? After it \`goi\` or \`danfu\` could stand, but not ${shown()}.`, ended() || is(...FRESH, "tu'u") ? at : now().at);
    return { k: 'do', e, at };
  }
  /** `li ma'o fy boi xy zo'u tu'e … tu'u` */
  function fn(): Program['fns'][number] | null {
    if (!is('li') || !["ma'o", "pe'o"].includes(words[i + 1]?.text ?? '')) return null;
    const from = i;
    const e = sumti();
    if (!is("zo'u") || e.k !== 'call') { i = from; return null; }
    const params = e.args.map((a) => (a.k === 'name' ? a.name : fail('The inputs of a function are names, each closed with `boi`.', a.at)));
    const twice = params.find((p, k) => params.indexOf(p) !== k);
    if (twice) fail(`Two inputs are called \`${twice}\`.`, e.at);
    next();
    return { name: e.f, params, body: body(), at: e.at };
  }
  /** After a mistake: on to the next sentence, over groups that are open. */
  function careful(what: () => void): void {
    if (!errors) { what(); return; }
    const from = i;
    try { what(); } catch (e) {
      if (!(e instanceof SprigError)) throw e;
      errors.push(e);
      let deep = 0;
      for (let k = from; k < i; k++) deep += words[k]!.text === "tu'e" ? 1 : words[k]!.text === "tu'u" ? -1 : 0;
      for (deep = Math.max(0, deep); !ended(); next()) {
        if (is("tu'e")) deep++;
        else if (is("tu'u")) { if (!deep) return; deep--; } else if (!deep && is(...FRESH) && i > from) return;
      }
    }
  }
  const out: Program = { fns: [], main: [] };
  while (!ended()) {
    if (is(...FRESH)) { fresh(); continue; }
    careful(() => {
      if (is("tu'u")) { const at = next().at; fail('This `tu\'u` closes nothing.', at); }
      const f = fn();
      if (f) out.fns.push(f); else out.main.push(sentence());
      stop();
    });
  }
  return out;
}

const DIGIT = ['no', 'pa', 're', 'ci', 'vo', 'mu', 'xa', 'ze', 'bi', 'so'];
/** A Sprig tree in Spati, with every closing word that may be needed. Lists and truth values can't be said. */
export function toSpati(p: Program): string {
  const cant = (what: string): never => { throw new Error(`Spati has no ${what}.`); };
  const lerfu = (n: string) => (n.match(/[bcdfgjklmnprstvxz]y|[aeiouy]bu|yhy|no|pa|re|ci|vo|mu|xa|ze|bi|so/g) ?? cant(`name ${n}`)).map((x) => (x === 'yhy' ? ".y'y." : x.endsWith('bu') ? `.${x}` : x)).join(' ');
  const digits = (n: number) => [...String(n)].map((d) => DIGIT[Number(d)]).join('');
  const op = (o: BinOp) => ({ '+': "su'i", '-': "vu'u", '*': "pi'i", '/': "na'u dilcu te'u", '%': "na'u ve dilcu te'u" })[o as '+'] ?? cant(`sign ${o} in numbers`);
  const num = (e: Expr): string => {
    switch (e.k) {
      case 'num': return `${digits(e.n)} boi`;
      case 'name': return `${lerfu(e.name)} boi`;
      case 'un': return e.op === '-' ? (e.a.k === 'num' ? `ni'u ${digits(e.a.n)} boi` : `va'a ${num(e.a)} ku'e`) : cant('`not` in numbers');
      case 'bin': return `vei ${num(e.a)} ${op(e.op)} ${num(e.b)} ve'o`;
      case 'call': return e.f === 'key' ? "mo'e lo batke ku te'u" : `ma'o ${lerfu(e.f)} te'u ${e.args.map(num).join(' ')} ku'e`;
      default: return cant(e.k);
    }
  };
  const li = (e: Expr) => `li ${num(e)} lo'o`;
  const cond = (e: Expr): string => {
    if (e.k !== 'bin') return cant('such condition');
    if (e.op === 'and' || e.op === 'or') return `${e.op === 'and' ? 'ge' : 'ga'} ${cond(e.a)} gi ${cond(e.b)}`;
    const r = Object.entries(REL).find(([, v]) => (v as string[]).includes(e.op)) ?? cant('such condition');
    return `${li(e.a)} cu ${r[1][1] === e.op ? 'na ' : ''}${r[0]} ${li(e.b)}`;
  };
  const group = (b: readonly Stmt[]) => `tu'e ${b.map(stmt).join(' .i ')} tu'u`;
  const stmt = (s: Stmt): string => {
    switch (s.k) {
      case 'let': return `${li(s.e)} goi ${lerfu(s.name)}`;
      case 'set': return `${lerfu(s.name)} binxo ${li(s.e)}`;
      case 'return': return s.e ? `${li(s.e)} cu danfu` : cant('empty return');
      case 'if': return `va'o lo nu ${cond(s.c)} kei ku zo'u ${group(s.yes)}${s.no ? ` .i va'o nai ku zo'u ${group(s.no)}` : ''}`;
      case 'while': return `ca'o lo nu ${cond(s.c)} kei ku zo'u ${group(s.body)}`;
      case 'block': return group(s.body);
      case 'do': {
        const e = s.e;
        if (e.k !== 'call') return cant('such sentence');
        if (e.f === 'print') return `ko ciska ${li(e.args[0]!)}`;
        if (e.f === 'dot' || e.f === 'undot') return `ko ${e.f === 'dot' ? 'ciska' : 'vimcu'} lo mokca be ${li(e.args[0]!)} ce'o ${li(e.args[1]!)} be'o ku`;
        if (e.f === 'write') return e.args[0]!.k === 'text' ? `ko ciska lu ${e.args[0].s.trim()} li'u` : cant('lists');
        return li(e);
      }
      default: return cant('lists');
    }
  };
  return [...p.fns.map((f) => `li ma'o ${lerfu(f.name)} te'u ${f.params.map((x) => `${lerfu(x)} boi`).join(' ')} ku'e lo'o zo'u ${group(f.body)}`), ...p.main.map(stmt)].join('\n.i ');
}
