import type { OutputCard, PythonTest } from '../engine/types';
import { block, tidy } from '../python/explain';
import type { AskResult, JsError, RunJob, RunResult } from './engine';
import { before } from './source';

// The plain-English side of running JavaScript: what an error means, what a test found, and how a
// program's output is written on a card.

/** What an error means, in lesson markup. */
export function explain(e: JsError, program = ''): string {
  const here = e.line > 0 && !e.file ? before(program, e.line, e.col) : null;
  const t = e.text;
  let m: RegExpExecArray | null;
  if (e.type === 'thrown') return `The program threw \`${t}\` itself, and nothing caught it.`;
  if (e.type === 'waiting') return 'The program waits for something that never comes: a promise that’s never settled.';
  if (e.type === 'InternalError') return /memory/.test(t) ? 'The program used up its memory. Something grows without end.' : `The engine gave up: ${t}.`;
  // Pages run in the reader's own browser: Chrome and Edge word these errors one way, Safari another.
  if ((m = /^Cannot (?:read|set) properties of (undefined|null)(?: \((?:reading|setting) '(.+)'\))?/.exec(t) ?? /^(undefined|null) is not an object/.exec(t))) {
    if (m[1] === 'null') return 'Something here is `null`. Most often a `querySelector` found nothing: is there a slip in the selector, or a missing dot or `#`?';
    return m[2] ? `What stands before \`.${m[2]}\` is \`undefined\` here, and \`undefined\` has no \`${m[2]}\`.` : 'Something here is `undefined`, and `undefined` has no properties.';
  }
  if ((m = /^Can't find variable: (.+)$/.exec(t))) return explain({ ...e, type: 'ReferenceError', text: `${m[1]} is not defined` }, program);
  if ((m = /^(?:Cannot access '(.+)' before initialization|Cannot access uninitialized variable.*)$/.exec(t))) return `${m[1] ? `\`${m[1]}\`` : 'A name'} is used before the line that makes it has run.`;
  if (/^Assignment to constant variable|^Attempted to assign to readonly property/.test(t)) return 'A name made with `const` can’t be given another value. Use `let` if it has to change.';
  if (e.type === 'ReferenceError') {
    if ((m = /^'?(.+?)'? is not defined$/.exec(t))) {
      const other: Record<string, string> = { print: 'In JavaScript it’s `console.log`.', True: 'It’s written `true`.', False: 'It’s written `false`.', None: 'It’s written `null` or `undefined`.', len: 'It’s `.length`, after the name.', str: 'It’s `String(…)`, or a template.', int: 'It’s `Number(…)`.', range: 'JavaScript has no `range`; use a `for` loop.', document: 'There’s no page here, only a program. `document` works on cards about pages.', window: 'There’s no page here, only a program.', localStorage: 'There’s no page here, only a program.', require: 'That’s an older way to load files; use `import`.' };
      return `There’s no \`${m[1]}\` here. ${other[m[1]!] ?? 'A slip in the spelling, or a name that was never made with `let` or `const`, or only inside other brackets `{ }`.'}`;
    }
    if (/^this is not initialized|this/.test(t)) return 'A class that extends another has to call `super(…)` before it uses `this`.';
    if ((m = /^'?(.+?)'? is not initialized$/.exec(t))) return `\`${m[1]}\` is used before the line that makes it has run.`;
  }
  if (e.type === 'TypeError') {
    if (/^cannot read property 'Symbol\.iterator' of/.test(t)) return 'What’s taken apart or gone through here is `undefined` or `null`, not a list.';
    if ((m = /^cannot (read|set) property '(.+)' of (undefined|null)$/.exec(t))) return `${here ? `\`${here}\`` : 'What stands before it'} is \`${m[3]}\` here, and \`${m[3]}\` has no \`${m[2]}\`.`;
    if (/not a function/.test(t)) return `${here ? `\`${here}\`` : 'What’s called here'} isn’t a function, so it can’t be called. ${here?.includes('.') ? 'Is the name after the dot right, and is it that kind of value?' : 'Look at what it holds.'}`;
    if ((m = /^'(.+)' is read-only$/.exec(t))) return `\`${m[1]}\` was made with \`const\`, so it can’t be given another value. Use \`let\` if it has to change.`;
    if (/is not iterable/.test(t)) return 'What’s gone through here isn’t a list, text, Map or Set. For an object, use `Object.keys`, `Object.values` or `Object.entries`.';
    if (/must be invoked with 'new'/.test(t)) return 'A class needs `new` before its name.';
    if (/cannot convert to object|undefined or null/.test(t)) return 'It got `undefined` or `null` where an object was needed.';
    if (/empty array/.test(t)) return '`reduce` on an empty list needs a value to start with, as its second argument.';
    if (/bigint/i.test(t)) return 'A number and a bigint (such as `5n`) can’t be mixed in one sum.';
    if (/Failed to fetch/.test(t)) return 'There was no answer. Programs here can only fetch the card’s own files.';
    if (/circular/.test(t)) return 'It contains itself, so it can’t be written as JSON.';
    if (/no setter|read-only/.test(t)) return 'That property can be read but not changed.';
    if (/could not find|private/.test(t)) return 'That’s a private field (`#`), which only its own class can use.';
  }
  if (e.type === 'RangeError') {
    if (/recursion|call stack/.test(t)) return 'The function calls itself over and over without coming to an end. Is there a case where it doesn’t call itself, and does every call get closer to it?';
    if (/length|count|digits/.test(t)) return 'A number is out of range: a length or count can’t be negative or enormous.';
  }
  if (e.type === 'SyntaxError') {
    if (/JSON/.test(t) || (/expecting property name|unexpected (character|data|token)/.test(t) && e.file)) return 'The text isn’t proper JSON. Names and text need double quotes, and there may be no comma after the last item.';
    if (/unexpected end of string/.test(t)) return 'Some text isn’t closed: the quote at its end is missing.';
    if (/missing initializer/.test(t)) return 'A `const` needs its value straight away.';
    if (/redefinition|redeclaration/.test(t)) return 'The same name is made twice. To give it a new value, leave out `let` or `const` the second time.';
    if (/variable name expected/.test(t)) return 'A name was expected here. Words that JavaScript uses itself, such as `class` or `new`, can’t be names.';
    if (/return not in a function/.test(t)) return '`return` only makes sense inside a function.';
    if (/assignment left-hand side/.test(t)) return 'Only a name or a property can be given a value. For “is equal to”, write `===`.';
    if (/token in expression: ''|end of input/.test(t)) return 'The program stops too early. Is a `}`, `)` or `]` missing?';
    if (/could not find export/i.test(t)) return 'That file doesn’t export that name.';
    if ((m = /^expecting '(.+)'$/.exec(t))) return m[1] === ';' ? 'Something is wrong just before this: two things stand next to each other with nothing between them.' : `A \`${m[1]}\` is missing here.`;
    if ((m = /unexpected token(?: in expression)?: '(.+)'/.exec(t))) return `\`${m[1]}\` can’t stand here. Something may be missing before it.`;
    return 'This isn’t JavaScript as it’s written. Look at this place, and just before it.';
  }
  if (/there is no file/.test(t)) return 'Is the name right? It starts with `./`, and the file has to be on the card.';
  return t ? `The program threw this error itself, or something it used did: ${t}` : 'The program threw this error itself.';
}

export const isSlip = (e: JsError | null | undefined): boolean => e?.type === 'SyntaxError' && !e.file;

/** What a program prints, the way cards write it: an error at the end is only named. */
export function outcome(r: Pick<RunResult, 'said' | 'error' | 'stopped'>): string {
  const end = r.error ? (r.error.type === 'thrown' ? `Uncaught ${r.error.text}` : r.error.type) : r.stopped ? 'never stops' : '';
  return [tidy(r.said), end].filter(Boolean).join('\n');
}

/** What a lesson shows under a program. An endless one is cut short. */
export function screenOf(r: Pick<RunResult, 'said' | 'error' | 'stopped'>): string {
  return r.stopped ? [...tidy(r.said).split('\n').slice(0, 3), '…'].join('\n') : outcome(r);
}

export const asked = (a: AskResult): string => [outcome(a), a.value ?? ''].filter(Boolean).join('\n') || 'undefined';

export const outputJob = (c: Pick<OutputCard, 'program' | 'ask' | 'files'>): RunJob => ({
  program: c.program.join('\n'), files: c.files, asks: c.ask === undefined ? undefined : [{ ask: c.ask }],
});
export const outputOf = (c: Pick<OutputCard, 'ask'>, r: RunResult): string => (c.ask === undefined || !r.asks.length ? outcome(r) : asked(r.asks[0]!));

/** Whether a typed answer is the output. Kinds of quotes don't matter, nor spaces inside the brackets of a list or an object. */
export function sameOutput(typed: string, want: string): boolean {
  const norm = (s: string) => tidy(s.replace(/\r/g, '').replace(/[‘’“”`"]/g, "'")).replace(/^\n+/, '').split('\n')
    .map((l) => (/^\s*(\w+(\(\d+\))? )?[[{]/.test(l) ? l.replace(/\s*([[\]{},:]|=>)\s*/g, '$1') : l)).join('\n');
  return norm(typed) === norm(want);
}

export const jobFor = (t: PythonTest, given: string[] | undefined, files: Record<string, string> | undefined, program: string, file?: string): RunJob => ({
  program,
  given: (t.with ?? given)?.join('\n'),
  files: t.files ?? files,
  file,
  asks: t.ask === undefined ? undefined : [{ ask: t.ask, gives: t.gives }],
});

/** What's wrong with a program according to one test, in lesson markup; null when it passes. */
export function judge(t: PythonTest, r: RunResult, program = ''): string | null {
  const facts = t.with ? ` Tried with \`${t.with.join('\n')}\`.` : '';
  const threw = (e: JsError) => (e.type === 'thrown' ? `throws \`${e.text}\`` : `stops with ${/^[AEIOU]/.test(e.type) ? 'an' : 'a'} ${e.type}`);
  if (r.stopped) return `The program went on without end, so it was stopped.${facts}`;
  if (r.error) return t.raises === r.error.type && t.ask === undefined ? null : 'error';
  if (r.banned) return `Do it without \`${r.banned.name}\` this time (line ${r.banned.line}).`;
  if (t.ask !== undefined) {
    const a = r.asks[0]!;
    if (a.stopped) return `\`${t.ask}\` went on without end, so it was stopped.${facts}`;
    if (a.error) return a.error.type === t.raises ? null : `\`${t.ask}\` ${threw(a.error)}${a.error.line && !a.error.file ? ` in line ${a.error.line}` : ''}. ${explain(a.error, program)}${facts}`;
    const gave = a.value ?? 'undefined';
    if (t.raises) return `\`${t.ask}\` should throw ${/^[AEIOU]/.test(t.raises) ? 'an' : 'a'} \`${t.raises}\`, but it gave \`${gave}\`.${facts}`;
    if (t.gives !== undefined && !a.same) {
      const why = a.value === null && tidy(a.said) ? ' It prints something, but it has to `return` the answer.'
        : a.value === null ? ' Is there a `return`?'
        : gave === 'Promise {}' ? ' It’s still a promise: something isn’t waited for.'
        : gave === `"${t.gives}"` || `"${gave}"` === t.gives ? ' One is text and the other isn’t.' : '';
      return `\`${t.ask}\` should give \`${t.gives}\`, but it gave \`${gave}\`.${why}${facts}`;
    }
    if (t.prints !== undefined && tidy(a.said) !== tidy(t.prints)) return `\`${t.ask}\` should print ${block(tidy(t.prints))}\nbut it printed ${block(tidy(a.said))}.${facts}`;
  } else if (t.raises) return `It should stop with a \`${t.raises}\`, but it doesn’t.${facts}`;
  else if (t.prints !== undefined && tidy(r.said) !== tidy(t.prints)) return `It should print ${block(tidy(t.prints))}\nbut it printed ${block(tidy(r.said))}.${facts}`;
  return null;
}
