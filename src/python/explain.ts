import type { OutputCard, PythonTest } from '../engine/types';
import type { AskResult, PyError, RunJob, RunResult } from './engine';

// Python's complaints in plain English, and the grading of the Python cards.

const quoted = (s: string) => [...s.matchAll(/'([^']*)'/g)].map((m) => m[1]!);

function syntax(t: string): string {
  const [first, second] = quoted(t);
  if (/was never closed/.test(t)) return `This \`${first}\` has no partner. Close it.`;
  if (/^unmatched|closing parenthesis/.test(t)) return `The closing \`${first}\` doesn’t match an opening bracket${second ? ` (the open one is \`${second}\`)` : ''}. Count the brackets on this line and the ones before it.`;
  if (/^unterminated.*string/.test(t)) return 'A piece of text starts here and never ends. Close it with the same kind of quote it began with.';
  if (/^expected ':'/.test(t)) return 'This line has to end with a colon `:`. Lines that begin with `if`, `for`, `while`, `def` or `class` all do.';
  if (/Maybe you meant '==' or ':='/.test(t)) return 'One `=` gives a name a value. To compare two values, write `==`.';
  if (/^expected an indented block after/.test(t)) return `After ${/after (.*?) on line/.exec(t)?.[1] ?? 'the line before'}, the next line has to be indented: start it with four spaces.`;
  if (/^unexpected indent/.test(t)) return 'This line starts further in than it should. Take the extra spaces away.';
  if (/unindent does not match/.test(t)) return 'This line’s indent doesn’t match any line above it. Lines that belong together have to start at the same place.';
  if (/Perhaps you forgot a comma/.test(t)) return 'Python can’t read this. Often a comma is missing between two values.';
  if (/^cannot assign to/.test(t)) return `Only a name can stand on the left of a single \`=\`. ${/==/.test(t) ? 'If you mean to compare, write `==`.' : ''}`.trim();
  if (/outside function/.test(t)) return `${first ? `\`${first}\`` : 'This'} only makes sense inside a function. Check that the line is indented under its \`def\`.`;
  if (/outside.*loop/.test(t)) return `${first ? `\`${first}\`` : 'This'} only makes sense inside a loop. Check the indent.`;
  if (/Missing parentheses in call to/.test(t)) return `\`${first}\` is a function, so what it gets goes in brackets: \`${first}(…)\`.`;
  if (/f-string/.test(t)) return `Something inside the braces of this f-string can’t be read. Python says: ${t}.`;
  if (/invalid character/.test(t)) return `There’s a character here that Python doesn’t use: \`${first}\`. Type it again.`;
  if (/leading zeros/.test(t)) return 'A whole number can’t start with a zero.';
  if (/invalid decimal literal/.test(t)) return 'A name can’t start with a digit, and a number can’t have letters in it.';
  if (/^invalid syntax/.test(t)) return 'Python can’t read this line. Look for a missing sign, a word too many, or something wrong at the end of the line before.';
  return `Python can’t read this line: ${t}.`;
}

function typeError(t: string): string {
  const [first, second] = quoted(t);
  const kind = (k?: string) => ({ str: 'text (`str`)', int: 'a whole number (`int`)', float: 'a decimal number (`float`)', list: 'a list', dict: 'a dictionary', tuple: 'a tuple', set: 'a set', NoneType: '`None`', bool: '`True` or `False`', function: 'a function' })[k ?? ''] ?? `\`${k}\``;
  let m = /^can only concatenate str \(not "(\w+)"\) to str/.exec(t);
  if (m) return `You can’t join text and ${kind(m[1])} with \`+\`. Turn it into text first with \`str(…)\`, or use an f-string.`;
  m = /^unsupported operand type\(s\) for (\S+?):? '(\w+)' and '(\w+)'/.exec(t);
  if (m) return `\`${m[1]}\` doesn’t work between ${kind(m[2])} and ${kind(m[3])}.${m[2] === 'NoneType' || m[3] === 'NoneType' ? ' A `None` often comes from a function that prints its answer but doesn’t `return` it.' : ''}`;
  m = /^'(\S+)' not supported between instances of '(\w+)' and '(\w+)'/.exec(t);
  if (m) return `\`${m[1]}\` can’t compare ${kind(m[2])} with ${kind(m[3])}.`;
  m = /^(.+?)\(\) missing (\d+) required positional arguments?: (.*)$/.exec(t);
  if (m) return `\`${m[1]}\` needs ${m[2] === '1' ? 'one more value' : `${m[2]} more values`}: ${m[3]!.replace(/'/g, '`')}.`;
  m = /^(.+?)\(\) takes (.+?) positional arguments? but (\d+) (?:was|were) given/.exec(t);
  if (m) return `\`${m[1]}\` takes ${m[2]} ${m[2] === '1' ? 'value' : 'values'}, but got ${m[3]}.${/\./.test(m[1]!) ? ' The object itself counts as one of them, so check that the method has `self` as its first parameter.' : ''}`;
  if (/object is not callable/.test(t)) return `You’ve put brackets after ${kind(first)}, as if it were a function. ${first === 'str' || first === 'list' || first === 'int' ? 'Perhaps you’ve used a function’s name for a value.' : 'Look for a missing sign before the bracket.'}`;
  if (/object is not subscriptable/.test(t)) return `You can’t use square brackets on ${kind(first)}.${first === 'NoneType' ? ' It’s probably the result of a function without a `return`.' : ''}`;
  if (/object is not iterable/.test(t)) return `You can’t go through ${kind(first)} one by one.${first === 'int' ? ' To count up to a number, use `range(…)`.' : ''}`;
  if (/indices must be integers/.test(t)) return `A position has to be a whole number${second ? `, not ${kind(second)}` : ''}.`;
  if (/does not support item assignment/.test(t)) return `${first === 'str' ? 'Text' : first === 'tuple' ? 'A tuple' : `A ${first}`} can’t be changed in place. Make a new one.`;
  if (/unhashable type/.test(t)) return `${first === 'list' ? 'A list' : `A ${first}`} can’t be a key of a dictionary or an element of a set, because it can change. A tuple can.`;
  return `Something has the wrong type here. Python says: ${t}.`;
}

/** What went wrong, in a sentence or two of lesson markup. */
export function explain(e: PyError): string {
  const [first, second] = quoted(e.text);
  const mean = /'([^']+)'/.exec(e.suggest)?.[1];
  switch (e.type) {
    case 'SyntaxError': case 'IndentationError': case 'TabError': return syntax(e.text);
    case 'NameError':
      if (/import/.test(e.suggest)) return `Python doesn’t know the name \`${first}\` yet. It’s a module: put \`import ${first}\` at the top.`;
      return `Python doesn’t know the name \`${first}\`. ${mean ? `Did you mean \`${mean}\`?` : 'Check the spelling, that it was given a value on an earlier line, and that text has quotes around it.'}`;
    case 'UnboundLocalError': return `\`${first}\` is given a value somewhere in this function, so inside the function it’s a name of its own, and here it has no value yet. Pass the value in as a parameter.`;
    case 'TypeError': return typeError(e.text);
    case 'ValueError':
      if (/invalid literal for int/.test(e.text)) return `\`int\` can’t make a whole number out of \`${quoted(e.text)[0]}\`.`;
      if (/could not convert string to float/.test(e.text)) return `\`float\` can’t make a number out of \`${first}\`.`;
      if (/not enough values to unpack/.test(e.text)) return `There are more names on the left than values on the right (${/\((.*)\)/.exec(e.text)?.[1] ?? ''}).`;
      if (/too many values to unpack/.test(e.text)) return 'There are more values on the right than names on the left.';
      if (/x not in list/.test(e.text)) return 'The value to remove isn’t in the list.';
      return `The value isn’t one that works here. Python says: ${e.text}.`;
    case 'IndexError': return 'There’s nothing at that position. The first element is number 0, so the last one is one less than the length.';
    case 'KeyError': return `The dictionary has no key \`${e.text}\`. Check with \`in\` first, or use \`.get(…)\`.`;
    case 'AttributeError': return first === 'NoneType' ? `This value is \`None\`, so it has no \`${second}\`. It’s probably the result of a function or method that gives nothing back.` : `${first ? `\`${first}\`` : 'This value'} has nothing called \`${second ?? ''}\`. ${mean ? `Did you mean \`${mean}\`?` : 'Check the spelling and what kind of value it is.'}`;
    case 'ZeroDivisionError': return 'That divides by zero.';
    case 'RecursionError': return 'The function keeps calling itself and never gets to an end. Check that there’s a case that stops, and that each call gets closer to it.';
    case 'ModuleNotFoundError': return `There’s no module called \`${first}\` here. Check the spelling.`;
    case 'ImportError': return `That name isn’t in the module. ${mean ? `Did you mean \`${mean}\`?` : 'Check the spelling.'}`;
    case 'FileNotFoundError': return `There’s no file called \`${first}\` in this folder.`;
    case 'EOFError': return 'The program asks for more input than there is.';
    case 'AssertionError': return e.text ? `An \`assert\` failed: ${e.text}` : 'An `assert` failed: what it checks isn’t true.';
    case 'KeyboardInterrupt': return 'The program was interrupted.';
    default: return e.text ? `Python says: ${e.text}` : 'The program raised this error itself.';
  }
}

/** Printed text as it's compared: spaces at the ends of lines and empty lines at the end don't count. */
export const tidy = (s: string): string => s.replace(/[ \t]+$/gm, '').replace(/\n+$/, '');

/** What a program shows, the way "what does it print" cards write it. */
export function outcome(r: Pick<RunResult, 'said' | 'error' | 'stopped'>): string {
  const said = tidy(r.said);
  const end = r.error ? r.error.type : r.stopped ? 'never stops' : '';
  return [said, end].filter(Boolean).join('\n');
}

/** What a lesson shows under a program: the screen, with what was typed. An endless one is cut short. */
export function screenOf(r: Pick<RunResult, 'out' | 'error' | 'stopped'>): string {
  const out = tidy(r.out);
  if (r.stopped) return [...out.split('\n').slice(0, 3), '…'].join('\n');
  return [out, r.error?.type ?? ''].filter(Boolean).join('\n');
}

/** What a question typed after a program gives. */
export function asked(a: AskResult): string {
  return [outcome(a), a.value ?? ''].filter(Boolean).join('\n') || 'None';
}

export const outputJob = (c: Pick<OutputCard, 'program' | 'ask' | 'input' | 'files'>): RunJob => ({
  program: c.program.join('\n'), input: c.input, files: c.files, asks: c.ask === undefined ? undefined : [{ ask: c.ask }],
});

/** The right answer to an output card, worked out by running it. */
export const outputOf = (c: Pick<OutputCard, 'ask'>, r: RunResult): string => (c.ask === undefined || !r.asks.length ? outcome(r) : asked(r.asks[0]!));

/** Whether a typed answer is the output. Quotes of either kind count as the same. */
export function sameOutput(typed: string, want: string): boolean {
  const norm = (s: string) => tidy(s.replace(/\r/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/"/g, "'"));
  return norm(typed).replace(/^\n+/, '') === norm(want);
}

export const jobFor = (t: PythonTest, given: string[] | undefined, files: Record<string, string> | undefined, program: string): RunJob => ({
  program,
  given: (t.with ?? given)?.join('\n'),
  input: t.input,
  files: t.files ?? files,
  asks: t.ask === undefined ? undefined : [{ ask: t.ask, gives: t.gives }],
  leaves: t.leaves !== undefined,
});

const count = (n: number) => n.toLocaleString('en');
export const block = (s: string) => (!s ? 'nothing' : s.includes('\n') || s.length > 40 ? `\n\`${s}\`` : `\`${s}\``);

/** What's wrong with a program according to one test, in lesson markup; null when it passes. */
export function judge(t: PythonTest, r: RunResult): string | null {
  const typed = t.input?.length ? ` (typing ${t.input.map((x) => `\`${x}\``).join(', then ')})` : '';
  const facts = t.with ? ` Tried with \`${t.with.join('; ')}\`.` : '';
  if (r.stopped) return `The program went on without end${typed}, so it was stopped.`;
  if (r.error) return t.raises === r.error.type && t.ask === undefined ? null : 'error';
  if (r.banned) return `Do it without \`${r.banned.name}\` this time (line ${r.banned.line}).`;
  if (t.ask !== undefined) {
    const a = r.asks[0]!;
    if (a.stopped) return `\`${t.ask}\` went on without end, so it was stopped.${facts}`;
    if (a.error) return a.error.type === t.raises ? null : `\`${t.ask}\` stops with an error${a.error.line ? ` in line ${a.error.line}` : ''}: ${a.error.type}. ${explain(a.error)}${facts}`;
    if (t.raises) return `\`${t.ask}\` should raise \`${t.raises}\`, but it gave ${a.value === null ? 'nothing' : `\`${a.value}\``}.`;
    if (t.gives !== undefined && !a.same) {
      const gave = a.value ?? 'None';
      const why = a.value === null && tidy(a.said) ? ' It prints something, but it has to `return` the answer.'
        : a.value === null && t.gives !== 'None' ? ' Is there a `return`?'
        : gave === t.gives.replace(/^(['"])(.*)\1$/, '$2') || gave.replace(/^(['"])(.*)\1$/, '$2') === t.gives ? ' One is text and the other isn’t.' : '';
      return `\`${t.ask}\` should give \`${t.gives}\`, but it gave \`${gave}\`.${why}${facts}`;
    }
    if (t.prints !== undefined && tidy(a.said) !== tidy(t.prints)) return `\`${t.ask}\` should print ${block(tidy(t.prints))}\nbut it printed ${block(tidy(a.said))}.${facts}`;
    if (t.most !== undefined && a.steps > t.most) return `The answer is right, but \`${t.ask}\` takes ${count(a.steps)} steps, and ${count(t.most)} should be enough.${facts}`;
  } else if (t.raises) return `It should stop with \`${t.raises}\`, but it doesn’t.`;
  else if (t.prints !== undefined && tidy(r.said) !== tidy(t.prints)) {
    return `It should print ${block(tidy(t.prints))}\nbut it printed ${block(tidy(r.said))}${typed}.${facts}`;
  }
  for (const [name, want] of Object.entries(t.leaves ?? {})) {
    const got = r.files?.[name];
    if (got === undefined) return `There should be a file \`${name}\` afterwards, but there isn’t.`;
    if (tidy(got) !== tidy(want)) return `\`${name}\` should contain ${block(tidy(want))}\nbut it contains ${block(tidy(got))}`;
  }
  return null;
}
