import type { Board, BoardState, GraphDef, Growth } from '../algo/board';
import type { Network } from '../prob/network';
import type { Heap } from '../sprig/heap';
import type { SqlTable } from '../sql/engine';
import type { Asked, Lang, MachineForm, Need } from '../automata/langs';
import type { Tongue } from '../logic/parse';
import type { Zone } from '../net/names';
import type { Made } from '../net/packet';
import type { Line } from '../net/protocol';
import type { Route, Telling } from '../net/routes';
import type { Style, Trouble } from '../net/window';
import type { Files, Place, Work } from '../os/disk';
import type { Box } from '../os/memory';
import type { Access, Replace, Space } from '../os/pages';
import type { Plan, Rule } from '../os/sched';
import type { Shared } from '../os/threads';
import type { TreeSystem } from '../modal/tree';
import type { Memory, Want } from '../sec/memory';
import type { Measure } from '../sec/tree';
import type { Names } from '../sec/wall';
import type { Values } from '../modal/values';
import type { System, WorldsDef } from '../modal/worlds';

// Core data types. The review log is the only source of truth for scheduling: every review is a
// permanent record, and card schedules are recomputed from those records.

/** 1 = Again, 2 = Hard, 3 = Good, 4 = Easy (FSRS ratings). */
export type Rating = 1 | 2 | 3 | 4;

/** One answered card. Never edited or deleted once written. */
export interface ReviewRecord {
  /** Random unique id; merging two logs is a union on this id. */
  id: string;
  /** Stable content id of the card, e.g. "orientation/using-the-app/ratings". */
  cardId: string;
  rating: Rating;
  /** When the answer was given, in milliseconds since 1970 (UTC). */
  reviewedAt: number;
  /** How long the answer took, in milliseconds, capped at two minutes. */
  durationMs: number;
  /** Which device recorded it. */
  deviceId: string;
  /** Which scheduler produced the schedule at the time, for future migrations. */
  scheduler: string;
}

/** Read a packet: tap the bytes that hold a field, or say what's in it. */
export interface PacketCard extends CardBase {
  kind: 'packet';
  prompt: string;
  packet: Made | string;
  /** The packet begins with IP, not with Ethernet. */
  start?: 'ip';
  /** The field, as `dissect` names it. */
  field: string;
  /** `tap` its bytes, or `say` its value. */
  ask: 'tap' | 'say';
  /** The names of the fields are shown (for `say`: next to their bytes, without the values). */
  help?: boolean;
  hint?: string;
  explain?: string;
}
/** Which line of the table does a packet follow? */
export interface ForwardCard extends CardBase {
  kind: 'forward';
  prompt?: string;
  routes: Route[];
  address: string;
  explain?: string;
}
/** Fill in what routers believe after a round, or how far everything is from one of them. */
export interface RoundsCard extends CardBase {
  kind: 'rounds';
  prompt?: string;
  links: string;
  /** Where the routers are drawn, in columns and rows. */
  at?: GraphDef['at'];
  telling?: Telling;
  /** The round that's asked about; the tables before it are shown. */
  round?: number;
  /** Instead of a round: the shortest ways from here. */
  map?: string;
  /** Which entries, as in `A.C`: A's way to C. */
  cells: string[];
  hint?: string;
  explain?: string;
}
/** Fill in the numbers of a conversation over TCP. */
export interface TalkCard extends CardBase {
  kind: 'talk';
  prompt?: string;
  script: string[];
  /** As in `3.seq` or `4.ack`. */
  ask: string[];
  hint?: string;
  explain?: string;
}
/** Play the bad line: bring a protocol to deliver something twice, to skip something, or to get stuck for ever. */
export interface MishapCard extends CardBase {
  kind: 'mishap';
  prompt: string;
  protocol: string[];
  line: Line;
  items?: number;
  aim: 'twice' | 'skipped' | 'stuck';
  explain?: string;
}
/** Write or repair a protocol; the app goes through everything that can happen. */
export interface ProtocolCard extends CardBase {
  kind: 'protocol';
  prompt: string;
  start: string[];
  line: Line;
  items?: number;
  solution: string[];
  /** The side that's given and can't be changed. */
  given?: 'sender' | 'receiver';
  /** The only messages there may be. */
  messages?: string[];
  /** The only side that may look at the clock (`late`). */
  clock?: 'sender' | 'receiver';
  /** Plausible protocols that have to fail. */
  others?: string[][];
  hint?: string;
  explain?: string;
}
/** How much may be on the way in some of the rounds? */
export interface WindowCard extends CardBase {
  kind: 'window';
  prompt?: string;
  rounds: number;
  limit: number;
  trouble?: Trouble[];
  style?: Style;
  ask: number[];
  hint?: string;
  explain?: string;
}

// Cards of the security course (src/sec/). Nothing they attack is real: it's all inside the app.

/** Something with a hole in it: a Python program that reads lines, SQL that's put together from what somebody typed, or a page that shows it. */
export interface Target {
  lang: 'python' | 'sql' | 'page';
  /** The program, the SQL or the page's HTML. In SQL and HTML, `{{name}}` stands for what's typed in the field of that name. */
  program: string[];
  fields: { name: string; label: string; /** What's in it at the start. */ start?: string; lines?: true }[];
  /** Python: a line that the program prints when it's broken. SQL: something that then stands in the result. */
  wins?: string;
  /** SQL: look here afterwards instead of at the result. */
  after?: string;
  /** Pages: what's looked for, as in a page's tests. */
  test?: string[];
  files?: Record<string, string>;
  db?: string | string[];
  with?: string[];
  css?: string[];
  js?: string[];
}
/** Find what to type so that the program does what it mustn't. */
export interface CrackCard extends CardBase {
  kind: 'crack';
  prompt: string;
  target: Target;
  /** What it means when it works. */
  done: string;
  /** Signs or words that may not be in it, and how long it may be. */
  without?: string[];
  most?: number;
  /** One line for each field. */
  solution: string[];
  /** What somebody might try, and what mustn't work. */
  others: string[][];
  hint?: string;
  explain?: string;
}
/** Write a text that runs over what lies behind a variable. */
export interface FillCard extends CardBase {
  kind: 'fill';
  prompt: string;
  memory: Memory;
  /** The program in C, to read. */
  code?: string[];
  want: Want[];
  /** Variables that must stay as they were. */
  keep?: string[];
  solution: string;
  others?: string[];
  hint?: string;
  explain?: string;
}
/** Be the enemy in a protocol, with these conversations going on. */
export interface IntruderCard extends CardBase {
  kind: 'intruder';
  prompt: string;
  protocol: string[];
  /** As in `A a e` and `B b`: the role, who plays it, and whom they mean to talk to. */
  only: string[];
  explain?: string;
}
/** Write a protocol in which the search finds no attack. */
export interface SecureCard extends CardBase {
  kind: 'secure';
  prompt: string;
  /** What has to hold. The learner writes only the messages. */
  goals: string[];
  start: string[];
  solution: string[];
  others?: string[][];
  runs?: number;
  /** At most so many messages. */
  most?: number;
  /** What may not be used: `pk`, `sk`, `k`, `h` or `g`. */
  without?: string[];
  hint?: string;
  explain?: string;
}
/** Write the rules of a firewall. */
export interface WallCard extends CardBase {
  kind: 'wall';
  prompt: string;
  names: Names;
  starter?: string[];
  solution: string[];
  /** Rules for the packets that may go either way. */
  free?: string[];
  most?: number;
  others?: string[][];
  hint?: string;
  explain?: string;
}
/** Choose measures so that the cheapest attack costs at least so much, and pay as little as possible. */
export interface DefendCard extends CardBase {
  kind: 'defend';
  prompt: string;
  tree: string[];
  measures: Measure[];
  atLeast: number;
  explain?: string;
}

// Card kinds. Wherever the app can work an answer out (a truth table, whether an argument is
// valid, which rule a proof line uses, which line of a proof is wrong) the content gives the
// question and the app computes the answer, so a typo in the content can't teach a wrong answer.
export const CARD_KINDS = ['basic', 'choice', 'symbolize', 'truthtable', 'tfl', 'rule', 'fixproof', 'proof', 'task', 'evaluate', 'countermodel', 'word', 'places', 'listen', 'say', 'write', 'think', 'update', 'program', 'query', 'predict', 'code', 'output', 'arrange', 'tap', 'growth', 'number', 'chances', 'network', 'independent', 'model', 'sql', 'rows', 'result', 'chip', 'wires', 'bits', 'asm', 'trace', 'language', 'walk', 'belongs', 'derive', 'example', 'pump', 'set', 'build', 'express', 'resolve', 'steps', 'page', 'worlds', 'kripke', 'tree', 'values', 'reduce', 'lambda', 'typeof', 'hol', 'holproof', 'antt', 'c', 'cout', 'schedule', 'translate', 'evict', 'race', 'sync', 'disk', 'promise', 'spots', 'runs', 'rattle', 'sprig', 'stem', 'stack', 'brackets', 'live', 'share', 'heap', 'packet', 'forward', 'rounds', 'talk', 'mishap', 'protocol', 'window', 'crack', 'fill', 'intruder', 'secure', 'wall', 'defend'] as const;
export type CardKind = (typeof CARD_KINDS)[number];

interface CardBase {
  id: string;
  /** Shown after the answer, whatever it was. */
  notes?: string;
  /** A small label above the card, where the question alone doesn't say which language it's about. */
  kicker?: string;
}

/** Recall: think of the answer, reveal it, rate yourself. */
export interface BasicCard extends CardBase {
  kind: 'basic';
  front: string;
  back: string;
}

/** Pick one. `answer` is the index of the right choice. `show` is an optional proof or formulas to look at. */
export interface ChoiceCard extends CardBase {
  kind: 'choice';
  prompt: string;
  choices: string[];
  answer: number;
  show?: string[];
  explain?: string;
}

/** Write an English sentence in logic. Graded by meaning, so any equivalent formula counts. */
export interface SymbolizeCard extends CardBase {
  kind: 'symbolize';
  prompt: string;
  /** What each sentence letter, predicate (written like `L(x, y)`) or name stands for. */
  key: Record<string, string>;
  /** For first-order sentences: what the quantifiers range over, e.g. "people". */
  domain?: string;
  /** The language, where it isn't seen from □ or ◇ in the answer, and the arrows that are taken for granted. */
  tongue?: Tongue;
  system?: System;
  answer: string;
  explain?: string;
}

/** Fill in a truth table, cell by cell. */
export interface TruthTableCard extends CardBase {
  kind: 'truthtable';
  formula: string;
  /** Every connective's column (the book's complete table) or only the main connective's. */
  columns?: 'all' | 'main';
}

/**
 * A yes-or-no question about TFL sentences, answered by the app's truth tables:
 * classify (one sentence), valid (premises then conclusion), equivalent (two), consistent (any number).
 */
export interface TflCard extends CardBase {
  kind: 'tfl';
  ask: 'classify' | 'valid' | 'equivalent' | 'consistent';
  sentences: string[];
  prompt?: string;
}

/** Name the rule used on one line of a correct proof. Proofs are written "| A ∧ B : PR" (see logic/barproof.ts). */
export interface RuleCard extends CardBase {
  kind: 'rule';
  proof: string[];
  /** The line to name, counted from 1. */
  line: number;
}

/** Which rules a proof may use: TFL's basic rules; TFL's basic and derived rules; those plus FOL's basic
 *  quantifier and identity rules; everything, quantifier conversion included; everything and the rules of
 *  K, T, S4 or S5 for □ and ◇; or only what intuitionistic logic accepts. */
export type RuleSet = 'tfl-basic' | 'tfl' | 'fol-basic' | 'all' | 'K' | 'T' | 'S4' | 'S5' | 'int';

/** Find the one wrong line in a proof. The checker decides which line it is. */
export interface FixProofCard extends CardBase {
  kind: 'fixproof';
  proof: string[];
  /** The rules that are allowed, if using another one is the mistake. */
  rules?: RuleSet;
  explain: string;
}

/** Write a whole proof; the proof checker grades it line by line. */
export interface ProofCard extends CardBase {
  kind: 'proof';
  premises: string[];
  conclusion: string;
  rules: RuleSet;
  /** The sentences are about numbers: 0, ′, +, × and < may be used. */
  numbers?: true;
  /** A proof that the checker accepts, shown on request. */
  solution: string[];
  hint?: string;
}

/** Do something in the sandbox's terminal; a script inside the sandbox checks it. */
export interface TaskCard extends CardBase {
  kind: 'task';
  /** What to do, in lesson markup. */
  prompt: string;
  /** Shell run as root before the task is shown, to put files in place. Must be safe to repeat. */
  setup?: string;
  /** Shell run as root in the learner's home folder: exit 0 when the task is done; otherwise print
   *  a hint about what's missing. `$SHELL_CWD` holds the folder the learner's shell is in. */
  check: string;
  /** Commands that do the task, typed one per line at the learner's prompt. Keys pressed inside an
   *  editor are spelled out: `nano a.txt<Enter>milk<Ctrl-O><Enter><Ctrl-X>`. */
  solution: string[];
  hint?: string;
}

/**
 * A small model, written with named objects: `domain` lists them, `names` says which object each
 * name refers to, and `preds` gives each predicate's extension (a list of objects for a one-place
 * predicate, a list of lists for more places, true or false for a sentence letter). `key` says in
 * English what the predicates mean.
 */
export interface ModelDef {
  domain: string[];
  names?: Record<string, string>;
  preds: Record<string, string[] | string[][] | boolean>;
  key?: Record<string, string>;
}

/** Is this sentence true in this model? The app works the answer out. */
export interface EvaluateCard extends CardBase {
  kind: 'evaluate';
  model: ModelDef;
  sentence: string;
  prompt?: string;
}

/** Build a model that makes the premises true and the conclusion false; the model checker grades it. */
export interface CounterModelCard extends CardBase {
  kind: 'countermodel';
  premises: string[];
  conclusion: string;
  prompt?: string;
  hint?: string;
}

// Language cards. The Lojban in them is written bare, without «guillemets»; tests parse all of it and
// check that every piece has audio, and that words, meanings and places agree with the dictionary.

export interface Phrase {
  jbo: string;
  en: string;
}

/** A vocabulary word. `ask` is what to come up with: its meaning (seen and heard), or the word itself (typed). */
export interface WordCard extends CardBase {
  kind: 'word';
  word: string;
  meaning: string;
  ask: 'meaning' | 'word';
  /** Shown after the answer. */
  example?: Phrase;
}

/** Put a predicate's places in order. `places` lists a short label for each, in order. */
export interface PlacesCard extends CardBase {
  kind: 'places';
  word: string;
  places: string[];
}

/** Hear `text` without seeing it: pick it out of `hear` (which includes it), or type it. */
export interface ListenCard extends CardBase {
  kind: 'listen';
  text: string;
  hear?: string[];
  en?: string;
}

/** Say something aloud, record it, and compare with the model. Rated by the learner. */
export interface SayCard extends CardBase {
  kind: 'say';
  text: string;
  en: string;
  tip?: string;
}

/** Write a sentence in Lojban. Graded by which words fill which places, so word order can differ. */
export interface WriteCard extends CardBase {
  kind: 'write';
  /** The English to say. */
  en: string;
  answer: string;
  /** Other sentences that are just as right. */
  also?: string[];
  hint?: string;
  /** Set for Lojprob: its parser reads the answer, its trap checker looks at it, and what it claims is compared. */
  lang?: 'lojprob';
}

/** Say a whole change of mind in Lojprob: a starting belief, the clues, their overlaps, and where it
 *  ends. The app reads the passage, looks for traps and follows the sum. */
export interface UpdateCard extends CardBase {
  kind: 'update';
  /** The story to tell, in English. */
  prompt: string;
  /** One way to say it: its sentences in order, without «.i». */
  solution: string[];
  /** The learner's own story: it has to add up and use at least this many clues, whatever it's about. */
  own?: number;
  hint?: string;
}

/** A picture or a Lojban question to answer in Lojban, with no English until it's answered. Graded like writing. */
export interface ThinkCard extends CardBase {
  kind: 'think';
  /** Emoji, one line per row. */
  show?: string;
  /** A question in Lojban. */
  ask?: string;
  answer: string;
  also?: string[];
  /** What the answer means, shown afterwards. */
  en: string;
  hint?: string;
}

// Prolog cards. The programs and questions run in the real SWI-Prolog, in the app and in the tests
// (tests/prolog-course.test.ts), which prove that every answer written here is what Prolog says.

/** A question the learner's program is tried on. */
export interface ProgramTest {
  ask: string;
  /** Every answer, written as Prolog writes them ("X = ann"); empty when the answer is false. */
  gives: string[];
  /** Only the first answers matter: there may be more, or no end to them. */
  first?: boolean;
  /** The answers have to come in this order. */
  ordered?: boolean;
  /** What the program has to print. */
  prints?: string;
  /** Facts to use in place of the card's `given`, so a program can't just list the answers. */
  with?: string[];
}

/** Write (or repair) a program; it passes when every test question gets the right answers. */
export interface ProgramCard extends CardBase {
  kind: 'program';
  prompt: string;
  /** Clauses that are already there and can't be changed. */
  given?: string[];
  /** What's in the editor to begin with. */
  starter?: string[];
  tests: ProgramTest[];
  solution: string[];
  hint?: string;
}

/** Write the question that gets what's asked for out of a program. Right when its answers match. */
export interface QueryCard extends CardBase {
  kind: 'query';
  prompt: string;
  program: string[];
  answer: string;
  /** The variables the prompt names; any others in the learner's question don't count. */
  about?: string[];
  hint?: string;
}

/** Say what Prolog will answer. The right choice is Prolog's own reply (`summary` in prolog/explain.ts). */
export interface PredictCard extends CardBase {
  kind: 'predict';
  program?: string[];
  ask: string;
  choices: string[];
  answer: number;
  explain?: string;
}

// Python cards. The programs run in the real Python (Pyodide), in the app and in the tests
// (tests/python-course-*.test.ts), which prove every answer and output written here.

/** One thing a program is tried on: something to ask it, or what it prints when it's run. */
export interface PythonTest {
  /** An expression (or statement) looked at after the program has run. Without it, the running itself counts. */
  ask?: string;
  /** The value `ask` should have, written as Python writes it. */
  gives?: string;
  /** What should be printed, by `ask` or by the program. Prompts of input() don't count. */
  prints?: string;
  /** The error it should stop with. */
  raises?: string;
  /** Lines typed at input(). */
  input?: string[];
  /** Code to use in place of the card's `given`, so a program can't just write out the answer. */
  with?: string[];
  /** Files to use in place of the card's. */
  files?: Record<string, string>;
  /** Files the program should leave behind, with what's in them. */
  leaves?: Record<string, string>;
  /** The most steps `ask` may take (a step is about one time round a loop, or one call). */
  most?: number;
}

/** Write (or repair) a Python program; it passes when every test comes out right. */
export interface CodeCard extends CardBase {
  kind: 'code';
  /** Python, unless it says otherwise. */
  lang?: 'js';
  /** JavaScript only: the learner writes this file, and `given` is the program that uses it. */
  file?: string;
  prompt: string;
  /** Lines that run first and can't be changed. */
  given?: string[];
  starter?: string[];
  files?: Record<string, string>;
  /** Names the program may not use, such as `sorted` where sorting is the task; `in` stands for asking whether something is in a list. */
  without?: string[];
  tests: PythonTest[];
  solution: string[];
  hint?: string;
}

/** Say what a program prints, or what a line typed after it gives. Typed, or picked when there are choices. */
export interface OutputCard extends CardBase {
  kind: 'output';
  lang?: 'js';
  program: string[];
  ask?: string;
  input?: string[];
  files?: Record<string, string>;
  /** Exactly what comes out (`outputOf` in python/explain.ts). An error is written as its name. */
  answer: string;
  choices?: string[];
  explain?: string;
}

/** Put shuffled lines in order. Any order that passes the tests is right. */
export interface ArrangeCard extends CardBase {
  kind: 'arrange';
  lang?: 'js';
  prompt: string;
  given?: string[];
  files?: Record<string, string>;
  /** One right order. */
  lines: string[];
  /** Lines that don't belong. */
  extra?: string[];
  tests: PythonTest[];
  explain?: string;
}

/** Do an algorithm by hand: tap things on a drawing in the order it would touch them. */
export interface TapCard extends CardBase {
  kind: 'tap';
  prompt: string;
  board: Board;
  state?: BoardState;
  /** Shown beside the drawing. */
  program?: string[];
  /** Every order that's right, each as names of things in the drawing. */
  answers: string[][];
  /** Python that works the answers out, into `answers`. The tests run it. */
  by: string[];
  explain?: string;
}

/** Say how a program's work grows with n; the steps it really takes are shown afterwards. */
export interface GrowthCard extends CardBase {
  kind: 'growth';
  prompt?: string;
  program: string[];
  /** The call that's measured, written with n. */
  call: string;
  /** What n stands for, in a few words. */
  size: string;
  choices: Growth[];
  answer: Growth;
  /** Steps at a few sizes, as the app counts them. */
  measured: [n: number, steps: number][];
  explain?: string;
}

// SQL cards. The queries run in the real SQLite, in the app and in the tests (tests/sql-course.test.ts).
// A database is named (a file in content/sql/files/) or given as the lines of SQL that build it.

/** Something tried on the tables a learner made, after their SQL has run. */
export interface SqlCheck {
  /** A statement: facts to put in, or a question whose answer has to be the one the solution gives. */
  do: string;
  /** It has to be refused by a rule of the tables. */
  refused?: true;
  /** The most steps (SQLite's own count) it may take. */
  most?: number;
  /** What's behind it, said when it goes wrong. */
  why?: string;
}

/** Write a query, or statements that make or change tables. Right when the tables come out as the solution's do. */
export interface SqlCard extends CardBase {
  kind: 'sql';
  prompt: string;
  db?: string | string[];
  /** SQL that changes the data before it's shown. */
  with?: string[];
  /** Other data to try the answer on: lines that change the database further. Without them a lucky guess could pass. */
  others?: string[][];
  /** Tables whose rows are shown from the start. */
  show?: string[];
  starter?: string[];
  solution: string[];
  /** The rows have to come in this order. */
  ordered?: true;
  /** The columns have to be called what the solution calls them. */
  headings?: true;
  /** For SQL that changes things: a question that shows whether it did. */
  after?: string;
  checks?: SqlCheck[];
  /** Words that may not, or have to, be used. */
  without?: string[];
  uses?: string[];
  hint?: string;
  explain?: string;
  /** The same question for Prolog, over the same facts. The tests compare the two answers. */
  twin?: { rules?: string[]; ask: string; /** Its variables in the order of the SQL's columns, if that isn't the order in which they first come. */ show?: string[] };
}

/** Tap the rows of a table that a query keeps. */
export interface RowsCard extends CardBase {
  kind: 'rows';
  prompt?: string;
  db?: string | string[];
  with?: string[];
  /** The query that gives the rows to tap; its first column tells them apart. */
  from: string;
  /** The query to read. Its first column says which rows it keeps. */
  sql: string[];
  /** What `from` gives, and the places of the rows that are kept, as SQLite says. */
  data: SqlTable;
  answer: number[];
  /** Other tables the query looks at, shown beside it. */
  show?: string[];
  explain?: string;
}

// Cards about chips and Twig, the computer of Course 8 (src/chips/). The answers are the simulator's own:
// tests/computers-course.test.ts builds every chip and runs every program.

/** Build a chip. Right when it does what the solution does, for every input or for very many. */
export interface ChipCard extends CardBase {
  kind: 'chip';
  prompt: string;
  /** The chips it may be made of. */
  parts: string[];
  /** Its first line is given to the learner, who writes the rest. */
  solution: string[];
  /** Lines that are there from the start, instead of only the first. */
  starter?: string[];
  /** The most NAND gates, and the most of them one after another. */
  most?: number;
  deep?: number;
  /** Inputs that are always tried, before the random ones. For a chip that remembers, one tick after the other. */
  tries?: Record<string, number>[];
  hint?: string;
  explain?: string;
}

/** Follow the values through a drawn chip: tap every part that gives a 1. */
export interface WiresCard extends CardBase {
  kind: 'wires';
  prompt?: string;
  chip: string[];
  set: Record<string, number>;
  explain?: string;
}

export type BitsAs = 'plain' | 'signed' | 'hex' | 'letter' | 'twig';
/** A few neighbouring bits with a name, from the left. */
export type BitField = [name: string, bits: number];

/** Set the bits by hand, or (with `gives`) read them. */
export interface BitsCard extends CardBase {
  kind: 'bits';
  prompt: string;
  width: number;
  /** The bits, as a number from 0. */
  value: number;
  /** What's to be typed when the bits are shown. */
  gives?: string;
  /** How the answer is explained afterwards: as which kinds of number. */
  as?: BitsAs[];
  fields?: BitField[];
  explain?: string;
}

/** What Twig holds before a program starts: registers, memory from an address on, the key held down. */
export interface TwigGiven { regs?: Record<string, number>; mem?: Record<string, number[]>; key?: number }

/** Write a program for Twig. Right when it leaves what the solution leaves in the places that count. */
export interface AsmCard extends CardBase {
  kind: 'asm';
  prompt: string;
  /** Different starting points; the first is shown. */
  given?: TwigGiven[];
  /** Where to look at the end: "r1", "20", "100..104", "text" or "screen". */
  look: string[];
  starter?: string[];
  solution: string[];
  /** The most steps, and the most instructions. */
  most?: number;
  size?: number;
  hint?: string;
  explain?: string;
}

/** Say what a program for Twig leaves behind. */
export interface TraceCard extends CardBase {
  kind: 'trace';
  prompt?: string;
  program: string[];
  given?: TwigGiven;
  /** One of the places of `look` in AsmCard. */
  ask: string;
  answer: string;
  choices?: string[];
  explain?: string;
}

// Cards about machines, expressions and grammars (src/automata/). What belongs to a language, where a
// machine goes and whether two of them are the same is always worked out by the app.

/** Write a machine, an expression or a grammar. Right when it takes the same words as the solution. */
export interface LanguageCard extends CardBase, Asked {
  kind: 'language';
  prompt: string;
  /** Something to start from: it's shown, but can't be changed. */
  show?: Lang[];
  starter?: string[];
  hint?: string;
  explain?: string;
}

/** Follow a machine through a word by tapping where it is after each letter; with guesses, every place it can be. */
export interface WalkCard extends CardBase {
  kind: 'walk';
  prompt?: string;
  form: Extract<MachineForm, 'dfa' | 'nfa'>;
  machine: string[];
  word: string;
  explain?: string;
}

/** Tap the words that belong to a language. */
export interface BelongsCard extends CardBase {
  kind: 'belongs';
  prompt?: string;
  lang: Lang;
  /** Hides the language itself, when the prompt describes it. */
  hidden?: boolean;
  words: string[];
  explain?: string;
}

/** Get from a grammar's first kind to a word, one rule at a time; with `trees: 2`, in two ways that differ. */
export interface DeriveCard extends CardBase {
  kind: 'derive';
  prompt?: string;
  grammar: string[];
  /** Its letters are whole words. */
  sentences?: boolean;
  word: string;
  trees?: 2;
  explain?: string;
}

/** Find a word that meets every need. The languages in `show` are shown. */
export interface ExampleCard extends CardBase {
  kind: 'example';
  prompt: string;
  letters: string;
  needs: Need[];
  show?: Lang[];
  /** The most letters it may have. */
  most?: number;
  solution: string;
  hint?: string;
  explain?: string;
}

/**
 * The pumping game: choose a word of the language with at least `states` letters; the app splits it
 * in the way that's worst for you; then say how often the middle has to stand for the word to fall out.
 */
export interface PumpCard extends CardBase {
  kind: 'pump';
  prompt: string;
  lang: Lang;
  letters: string;
  states: number;
  solution: string;
  hint?: string;
  explain?: string;
}

/** Say what a query gives (`resultOf` in sql/explain.ts), typed or picked. */
export interface ResultCard extends CardBase {
  kind: 'result';
  prompt?: string;
  db?: string | string[];
  with?: string[];
  sql: string[];
  answer: string;
  choices?: string[];
  show?: string[];
  explain?: string;
}

// Probability cards. The sums are worked out exactly by the app (src/prob/), and every network is
// worked out again in ProbLog and WebPPL by tests/probability-course.test.ts.

/** Something to look at beside a question: a network, or a small table. */
export interface ShowsData {
  net?: Network;
  /** A table of counts or chances: the first row is the headings. */
  grid?: string[][];
}

/** Type a number: a fraction, a decimal, a percentage, or a sum that comes to it. */
export interface NumberCard extends CardBase, ShowsData {
  kind: 'number';
  prompt: string;
  /** A sum the app works out, such as "1 - (5/6)^4"; or, with `net`, a question to it: "rain | wet". */
  answer: string;
  /** 'chance' (the default) also shows a percentage; 'number' doesn't. */
  as?: 'chance' | 'number';
  /** How far off still counts, when it isn't a matter of rounding. */
  within?: number;
  /** Python that reaches the same number by another road, on its last line. The tests run it; the learner can too. */
  check?: string[];
  explain?: string;
}

/** Fill in a chance for every way some sentences can be true or false, so that the conditions hold. */
export interface ChancesCard extends CardBase {
  kind: 'chances';
  prompt: string;
  letters: string[];
  /** What the letters stand for. */
  key?: Record<string, string>;
  /** Such as "P(A) = 1/2" or "P(A & B) != P(A) * P(B)". */
  conditions: string[];
  /** Chances that meet them, in truth-table order (all true first). */
  solution: string[];
  hint?: string;
  explain?: string;
}

/** Build a network from a description: which things depend on which, and with what chances. */
export interface NetworkCard extends CardBase {
  kind: 'network';
  prompt: string;
  answer: Network;
  /** The arrows are given, and only the chances are asked. */
  arrows?: boolean;
  explain?: string;
}

/** Can one thing tell you about another, given what's known? The app reads it off the drawing. */
export interface IndependentCard extends CardBase {
  kind: 'independent';
  net: Network;
  about: [string, string];
  given?: string[];
}

/** What a ProbLog or WebPPL program should give, with other facts if `with` is there. */
export interface ModelTest {
  /** Lines to use in place of the card's `given`. */
  with?: string[];
  /** Lines added after the program: queries and evidence for ProbLog, the final Infer for WebPPL. */
  then?: string[];
  /** Each query (ProbLog) or value (WebPPL) with its chance, as a sum: "1/3". */
  gives: Record<string, string>;
}

/** Write (or repair) a probabilistic program; it passes when every test gives the right chances. */
export interface ModelCard extends CardBase {
  kind: 'model';
  lang: 'problog' | 'webppl';
  prompt: string;
  given?: string[];
  starter?: string[];
  tests: ModelTest[];
  /** How far off still counts; for programs that sample. */
  within?: number;
  solution: string[];
  hint?: string;
}

// Web pages (src/js/page.ts). They're opened in a real browser, in the app and in the tests
// (tests/javascript-course-*.test.ts).

/** What a page is made of, as text. */
export interface PageFiles {
  html?: string;
  css?: string;
  js?: string;
  /** Pictures (SVG) and data the page may ask for. */
  files?: Record<string, string>;
}
export type PagePart = 'html' | 'css' | 'js';

/** One thing that should be so on the page. */
export interface PageTest {
  /** Said in words, in lesson markup. */
  that: string;
  /** How it's found out: lines for an async function that gets the tools of src/js/harness.js. */
  js: string[];
  /** How wide the page is, in pixels; a phone's 360 unless it says otherwise. */
  width?: number;
  /** What the page's store holds when it opens. */
  stored?: Record<string, string>;
}

// Cards of the metalogic course (src/meta/). The app works every answer out.

/** Write a set (`answer`), or sets that make every fact true (`find` with `facts`). Sets are written as in src/meta/sets.ts. */
export interface SetCard extends CardBase {
  kind: 'set';
  prompt: string;
  /** Sets that have a name here. */
  given?: Record<string, string>;
  /** What to write out; it may use the names and ∪ ∩ \ × 𝒫. */
  answer?: string;
  /** Names of the sets to come up with, and what has to be true of them, such as `A ⊆ B` or `not injective(f)`. */
  find?: string[];
  facts?: string[];
  /** One way to do it, for `find`. */
  solution?: Record<string, string>;
  hint?: string;
  explain?: string;
}

/** Build a model in which some sentences are true and others false. */
export interface BuildCard extends CardBase {
  kind: 'build';
  prompt?: string;
  truths: string[];
  falses?: string[];
  /** What the predicates mean, if they mean anything. */
  key?: Record<string, string>;
  solution: ModelDef;
  hint?: string;
  explain?: string;
}

/** Write a formula that's true of exactly the right things: in the models given, or among the numbers up to `numbers`. */
export interface ExpressCard extends CardBase {
  kind: 'express';
  prompt: string;
  /** The variables that stay free. None: a sentence, true in the right models and false in the others. */
  free: string[];
  models?: ModelDef[];
  numbers?: number;
  /** A formula that does it; what it's true of is what's asked for. */
  answer: string;
  /** Symbols the answer has to do without. */
  without?: string[];
  hint?: string;
  explain?: string;
}

/** Get to the empty clause by resolution, two clauses at a time. */
export interface ResolveCard extends CardBase {
  kind: 'resolve';
  prompt?: string;
  clauses: string[];
  key?: Record<string, string>;
  hint?: string;
  explain?: string;
}

/** Put the steps of a proof in order. Every order in which each step comes after those it needs is right. */
export interface StepsCard extends CardBase {
  kind: 'steps';
  /** What's to be proved. */
  prompt: string;
  /** In a right order. `needs` are the places (from 1) of the steps it rests on: the one before it unless it says otherwise. */
  steps: { say: string; needs?: number[] }[];
  /** Steps that don't belong, each with why. */
  decoys?: { say: string; why: string }[];
  explain?: string;
}

// Cards of the course on modal and non-classical logic (src/modal/). The app works every answer out.

/** Tap the worlds at which a sentence is true. */
export interface WorldsCard extends CardBase {
  kind: 'worlds';
  prompt?: string;
  model: WorldsDef;
  formula: string;
  /** What the letters may be: □ and ◇ (the default), tenses and runs, or who knows what. */
  tongue?: Tongue;
  explain?: string;
}

/** Build worlds and arrows. The sentences are judged at world 1, the first one. */
export interface KripkeCard extends CardBase {
  kind: 'kripke';
  prompt?: string;
  truths?: string[];
  falses?: string[];
  /** True at every world. */
  everywhere?: string[];
  /** What the arrows drawn have to be, such as `transitive` or `not reflexive`. */
  laws?: string[];
  /** The arrows of this system are taken as there. */
  closed?: System;
  /** What's true stays true, and → looks ahead: intuitionistic logic. */
  grows?: true;
  /** The arrows are time, and it's a single line. */
  linear?: true;
  tongue?: Tongue;
  /** The most worlds it may take. */
  most?: number;
  key?: Record<string, string>;
  solution: WorldsDef;
  hint?: string;
  explain?: string;
}

/** Grow a tree by tapping its lines, until it's closed or shows a counter-model. */
export interface TreeCard extends CardBase {
  kind: 'tree';
  prompt?: string;
  /** Premises, then the conclusion. */
  argument: string[];
  /** K unless it says otherwise. */
  system?: TreeSystem;
  /** Ask what every line gives, and not only those with □ or ◇ in front. */
  ask?: 'all';
  explain?: string;
}

/** Fill in a table with more than two values. */
export interface ValuesCard extends CardBase {
  kind: 'values';
  prompt?: string;
  logic: Values;
  formulas: string[];
  /** Only these rows: the letters' values in alphabetical order, as in `1 ½`. */
  only?: string[];
  explain?: string;
}

// Cards of the course on higher-order logic and type theory (src/lambda/, src/antt/).

/** Work a λ-term out by tapping the part that can be done next, until nothing can. */
export interface ReduceCard extends CardBase {
  kind: 'reduce';
  prompt?: string;
  term: string;
  /** Names from the library (src/lambda/library.ts) that the term uses; they're written out before it starts. */
  uses?: string[];
  /** `outer`: always the leftmost outermost part. `inner`: an argument before the function gets it. Otherwise any order. */
  order?: 'outer' | 'inner';
  explain?: string;
}

/** Write a λ-term. What counts is what it does (`tests`) and which type it has (`type`); with neither, it has to work out to the same as the solution. */
export interface LambdaCard extends CardBase {
  kind: 'lambda';
  prompt: string;
  /** Library names that may be used. */
  uses?: string[];
  /** Sums in which M is the learner's term, such as "M 2 3 = 5"; numbers are Church's. */
  tests?: string[];
  type?: string;
  /** Names that are there, with their types. */
  env?: Record<string, string>;
  /** Names or signs it has to do without. */
  without?: string[];
  solution: string;
  hint?: string;
  explain?: string;
}

/** Say which type a term has, or that it has none. */
export interface TypeofCard extends CardBase {
  kind: 'typeof';
  prompt?: string;
  term: string;
  env?: Record<string, string>;
  explain?: string;
}

/** Put a sentence into higher-order logic. `types` says what the names in the key are, where that isn't plain. */
export interface HolCard extends CardBase {
  kind: 'hol';
  prompt: string;
  key: Record<string, string>;
  types?: Record<string, string>;
  answer: string;
  /** It has to be said with a variable for a property or relation, though something shorter may mean the same. */
  property?: true;
  /** It has to be said without `=` and `≠`. */
  noEquals?: true;
  hint?: string;
  explain?: string;
}

/** Write a proof in higher-order logic. */
export interface HolProofCard extends CardBase {
  kind: 'holproof';
  prompt?: string;
  premises: string[];
  conclusion: string;
  types?: Record<string, string>;
  solution: string[];
  hint?: string;
}

/** Fill the holes of an AnTT file. AnTT checks it, and then that each of `wants` is there with its type. */
export interface AnttCard extends CardBase {
  kind: 'antt';
  /** The names that contracts and proofs mostly need stand above everything (src/antt/usual.ts). */
  usual?: true;
  prompt: string;
  /** What stands above the learner's part and can't be changed. */
  given?: string[];
  start: string[];
  solution: string[];
  /** "name : type", in the words of the file. */
  wants: string[];
  /** Words that may not be used, such as a tactic that would do it all. */
  without?: string[];
  hint?: string;
  explain?: string;
}

// Cards of the course on Rattle (src/rattle/).

/** A small Rattle program: plain Rattle, or its dialect that's like Rust. `runner/crate.mjs` adds what every crate has. */
export interface Crate {
  program: string[];
  rust?: true;
  /** Rattle's own search tries every goal. Without it, all of them stay open. */
  auto?: true;
  /** AnTT: the words that its contracts use, its loop invariants, its proofs. */
  specs?: string[];
  invariants?: string[];
  proofs?: string[];
}
/** Tap the places in a program, marked ⟦like this⟧, that something is true of. */
export interface SpotsCard extends CardBase {
  kind: 'spots';
  prompt: string;
  crate: Crate;
  /** The marked places, counted from 0. */
  right: number[];
  /** What's true of them, by Rattle's own word: it refuses that line, or it leaves something to prove there. */
  because?: 'refused' | 'owes';
  explain?: string;
}
/** What does it print? `answer` is what Rattle's program printed. */
export interface RunsCard extends CardBase {
  kind: 'runs';
  prompt?: string;
  crate: Crate;
  answer: string;
  /** Other answers, for a card that offers a choice. */
  choices?: string[];
  explain?: string;
}
/** Write a program. Rattle builds and proves it on a runner; without one, it's compared with the app's own. */
export interface RattleCard extends CardBase {
  kind: 'rattle';
  prompt: string;
  start: string[];
  solution: string[];
  /** Everything of the crate but `program`. */
  crate?: Omit<Crate, 'program'>;
  /** What stands below the learner's part, such as `main`. */
  after?: string[];
  /** Lines that have to be left as they are, such as a contract. */
  keep?: string[];
  prints: string;
  /** What to look for when comparing by eye. */
  look: string[];
  hint?: string;
  explain?: string;
}

/** A statement about the learner's answer that has to be provable. */
export interface PromiseProof {
  /** In words, such as "One round keeps it". */
  claim: string;
  /** The statement and its proof, in AnTT. */
  lines: string[];
  /** What's said when it can't be proved. */
  says: string;
}
/** Write a contract or an invariant in AnTT. It's right if everything in `proofs` can be proved of it. */
export interface PromiseCard extends CardBase {
  kind: 'promise';
  prompt: string;
  /** The Rattle program it's about. */
  program?: string[];
  /** AnTT above the learner's part, besides the usual names. */
  given?: string[];
  start: string[];
  solution: string[];
  proofs: PromiseProof[];
  /** Plausible wrong answers, and which of the proofs stops each. For the tests. */
  others: { answer: string[]; fails: number }[];
  without?: string[];
  hint?: string;
  explain?: string;
}

// Cards of the course on compilers (src/sprig/).

/** Write a program in Sprig. It's run with every test and has to do what the solution does. */
export interface SprigCard extends CardBase {
  kind: 'sprig';
  prompt: string;
  /** Written in Spati, the same language in Lojban words. */
  tongue?: 'spati';
  /** Stands above the learner's part. */
  given?: string[];
  start: string[];
  solution: string[];
  /** `with` is put below the learner's part; `key` is held down. */
  tests: { with?: string[]; key?: number }[];
  /** Words that the answer has to have, or can't have. */
  uses?: string[];
  without?: string[];
  /** Plausible wrong answers that the tests have to catch. */
  others?: string[][];
  hint?: string;
  explain?: string;
}
/** Write instructions for the stack machine. */
export interface StemCard extends CardBase {
  kind: 'stem';
  prompt: string;
  start: string[];
  solution: string[];
  /** What stands in the slots at first. */
  tests: { slots?: number[] }[];
  /** What the slots are called in the task, and which of them have to be right at the end. */
  names?: string[];
  look?: number[];
  /** At most so many instructions. */
  most?: number;
  others?: string[][];
  hint?: string;
  explain?: string;
}
/** Fill in what's on the stack after some of the lines. */
export interface StackCard extends CardBase {
  kind: 'stack';
  prompt?: string;
  code: string[];
  slots?: number[];
  names?: string[];
  ask: number[];
  explain?: string;
}
/** Put brackets where the grammar puts them. */
export interface BracketsCard extends CardBase {
  kind: 'brackets';
  prompt?: string;
  expr: string;
  explain?: string;
}
/** Tap the names whose values are still needed after some of the lines. */
export interface LiveCard extends CardBase {
  kind: 'live';
  prompt?: string;
  code: string[];
  after: number[];
  hint?: string;
  explain?: string;
}
/** Share registers out so that nothing gets overwritten. */
export interface ShareCard extends CardBase {
  kind: 'share';
  prompt?: string;
  code: string[];
  registers: number;
  /** So many names don't fit and go to memory. */
  memory?: number;
  hint?: string;
  explain?: string;
}
/** Play garbage collector: what may go, what counting frees when some names let go, or in which order things are moved. */
export interface HeapCard extends CardBase {
  kind: 'heap';
  prompt: string;
  heap: Heap;
  ask: 'swept' | 'freed' | 'moved';
  dropped?: string[];
  explain?: string;
}

// Cards of the course on operating systems (src/os/).

export interface CTest {
  args?: string[];
  input?: string;
  files?: Record<string, string>;
  /** What it has to print; spaces at the ends of lines don't count. */
  prints?: string;
  /** What `main` gives back. */
  exits?: number;
  /** Files it has to leave behind, or not (null). */
  leaves?: Record<string, string | null>;
  /** What's said when only this test fails. */
  says?: string;
}
/** Write C. It's compiled and run in the practice Linux. */
export interface CCard extends CardBase {
  kind: 'c';
  prompt: string;
  /** Lines above and below the learner's that can't be changed; the ones below usually try out a function. */
  given?: string[];
  after?: string[];
  starter?: string[];
  solution: string[];
  tests: CTest[];
  /** Runs with every step into memory watched; what isn't given back counts as a mistake too. */
  watched?: true;
  /** Words that may not be used. */
  without?: string[];
  hint?: string;
  explain?: string;
}
/** Say what a C program prints. */
export interface CoutCard extends CardBase {
  kind: 'cout';
  prompt?: string;
  program: string[];
  args?: string[];
  input?: string;
  answer: string;
  /** Pick instead of write. */
  choices?: string[];
  explain?: string;
}
/** Say who gets the processor when. */
export interface ScheduleCard extends CardBase {
  kind: 'schedule';
  prompt?: string;
  plan: Plan;
  explain?: string;
}
/** Turn a program's address into a place in memory, or say that there's none. */
export interface TranslateCard extends CardBase {
  kind: 'translate';
  prompt?: string;
  space: Space;
  address: number;
  access?: Access;
  /** How addresses are written. */
  show?: 'hex' | 'bin';
  explain?: string;
}
/** Go through the pages a program uses, and say which one has to go each time. */
export interface EvictCard extends CardBase {
  kind: 'evict';
  prompt?: string;
  trace: string[];
  frames: number;
  rule: Replace;
  explain?: string;
}
/** Find an order of the threads' steps in which something goes wrong. */
export interface RaceCard extends CardBase {
  kind: 'race';
  prompt: string;
  shared: Shared;
  threads: Record<string, string[]>;
  /** A fact that has to be true at the end, or that nobody can go on, or that two are inside at once. */
  aim: { end: string } | { stuck: true } | { crowd: true };
  explain?: string;
}
/** Write threads' steps that go right in every order. */
export interface SyncCard extends CardBase {
  kind: 'sync';
  prompt: string;
  shared: Shared;
  threads: Record<string, string[]>;
  /** The threads the learner may change; all, if it doesn't say. */
  edit?: string[];
  ends?: string[];
  always?: string[];
  /** Lines that have to stay. */
  keep?: string[];
  /** What each thread has to use, such as `wait(`; `a|b` means one of them. */
  uses?: Record<string, string[]>;
  solution: Record<string, string[]>;
  hint?: string;
  explain?: string;
}
/** Say which blocks of a disk something reads (in order) or writes, or what's wrong after a power cut. */
export interface DiskCard extends CardBase {
  kind: 'disk';
  prompt?: string;
  files: Files;
  work: Work;
  ask: 'reads' | 'writes' | 'wrong';
  /** For `wrong`: the writes that arrived before the power went. */
  arrived?: Place[];
  explain?: string;
}

/** Write a web page, or part of one; every test opens it afresh and tries it. */
export interface PageCard extends CardBase {
  kind: 'page';
  prompt: string;
  /** What's there at the start. The parts named in `edit` are the learner's; the others are shown. */
  html?: string[];
  css?: string[];
  js?: string[];
  edit: PagePart[];
  files?: Record<string, string>;
  /** The learner's parts as they could be. */
  solution: Partial<Record<PagePart, string[]>>;
  /** Shows what the page should look like. */
  goal?: boolean;
  tests: PageTest[];
  hint?: string;
}

export type CardDef =
  | SetCard
  | BuildCard
  | ExpressCard
  | ResolveCard
  | StepsCard
  | PageCard
  | NumberCard
  | ChancesCard
  | NetworkCard
  | IndependentCard
  | ModelCard
  | BasicCard
  | ChoiceCard
  | SymbolizeCard
  | TruthTableCard
  | TflCard
  | RuleCard
  | FixProofCard
  | ProofCard
  | TaskCard
  | EvaluateCard
  | CounterModelCard
  | WordCard
  | PlacesCard
  | ListenCard
  | SayCard
  | WriteCard
  | ThinkCard
  | UpdateCard
  | ProgramCard
  | QueryCard
  | PredictCard
  | CodeCard
  | OutputCard
  | ArrangeCard
  | TapCard
  | GrowthCard
  | SqlCard
  | RowsCard
  | ResultCard
  | ChipCard
  | WiresCard
  | BitsCard
  | AsmCard
  | TraceCard
  | LanguageCard
  | WalkCard
  | BelongsCard
  | DeriveCard
  | ExampleCard
  | PumpCard
  | WorldsCard
  | KripkeCard
  | TreeCard
  | ValuesCard
  | ReduceCard
  | LambdaCard
  | TypeofCard
  | HolCard
  | HolProofCard
  | AnttCard
  | CCard
  | CoutCard
  | ScheduleCard
  | TranslateCard
  | EvictCard
  | RaceCard
  | SyncCard
  | DiskCard
  | PromiseCard
  | SpotsCard
  | RunsCard
  | RattleCard
  | SprigCard
  | StemCard
  | StackCard
  | BracketsCard
  | LiveCard
  | ShareCard
  | HeapCard
  | PacketCard
  | ForwardCard
  | RoundsCard
  | TalkCard
  | MishapCard
  | ProtocolCard
  | WindowCard
  | CrackCard
  | FillCard
  | IntruderCard
  | SecureCard
  | WallCard
  | DefendCard;

/**
 * A block of lesson text. Plain strings are paragraphs, where `x` marks logic or code and *x* marks
 * emphasis. Formulas and proofs in blocks are checked before anything ships; commands in code
 * blocks are run in the sandbox by tests/sandbox.test.ts.
 */
export type LessonBlock =
  | string
  | { h: string }
  | { list: string[] }
  | { formula: string; numbers?: true; tongue?: Tongue; note?: string }
  | { example: string; formula: string; tongue?: Tongue }
  /** A Lojban example with its English, and a button to hear it. */
  | Phrase
  | { proof: string[]; numbers?: true; rules?: RuleSet; note?: string }
  | { table: string }
  /** Lines typed at a terminal, shown in a terminal-style box. A line starting `$ ` is a command. */
  | { code: string[]; note?: string }
  /** A Prolog program and questions put to it, each with Prolog's reply; the learner can change both and run them. */
  | { prolog: string[]; asks?: { ask: string; gives: string }[]; note?: string }
  /** A Python program with what it prints, and lines typed after it with what they give. */
  /** An algorithm at work, one step at a time. `by` is Python that makes the steps, into `states`. */
  | { watch: Board; states: BoardState[]; by: string[]; note?: string }
  /** A JavaScript program with what it prints, and lines typed after it; like `python` below. */
  | { js: string[]; folded?: string[]; out?: string; asks?: { ask: string; gives: string }[]; files?: Record<string, string>; note?: string }
  /** A web page, live, with the parts of it that `show` names. `says` is what its script writes to the console. */
  | { page: Partial<Record<PagePart, string[]>>; show?: PagePart[]; files?: Record<string, string>; says?: string; height?: number; note?: string }
  /** Some TypeScript, only to read. `error` is the line and number of what the type checker says about it. */
  | { typed: string[]; error?: string; note?: string }
  /** `folded`: code from earlier lessons that runs first, shown only when asked for. */
  | { python: string[]; folded?: string[]; out?: string; asks?: { ask: string; gives: string }[]; input?: string[]; files?: Record<string, string>; note?: string }
  /** A chip, drawn with its values; the learner can switch its inputs and change it. `set` gives the inputs at first. */
  | { chip: string[]; set?: Record<string, number>; note?: string }
  /** A program for Twig that can be run a step at a time. */
  | { twig: string[]; given?: TwigGiven; show?: string[]; note?: string }
  /** A row of bits to switch, with the numbers it stands for. */
  | { bits: number; width: number; as?: BitsAs[]; fields?: BitField[]; note?: string }
  /** Some SQL with what it gives, or the error it stops with; the learner can change it and run it. */
  | { sql: string[]; db?: string | string[]; with?: string[]; out?: SqlTable[]; error?: string; note?: string }
  /** The tables of a database with their first rows, or only some of them. */
  | { database: string | string[]; show?: string[]; note?: string }
  /** A network, drawn, with its tables, and questions put to it ("rain | wet"); the app works out the answers. */
  | { net: Network; asks?: string[]; tables?: boolean; note?: string }
  /** A machine, expression or grammar, drawn where that's possible, with a word to try; the learner can change both. */
  | { lang: Lang['form']; text: string[]; word?: string; letters?: string; note?: string }
  /** Sets and statements about them, worked out as they're typed. `given` names sets. */
  | { sets: string[]; given?: Record<string, string>; note?: string }
  /** A formula with one free variable, and which numbers it's true of; the learner can change it. `coded` shows its number instead. */
  | { about: string; upto?: number; coded?: true; note?: string }
  /** An argument (premises, then the conclusion) taken apart into clauses and refuted by the app's prover, a step at a time. */
  | { refute: string[]; note?: string }
  /** A model, drawn if it has pairs, with sentences to try in it. */
  | { model: ModelDef; asks?: string[]; note?: string }
  /** Worlds and arrows, and a sentence with the worlds at which it's true; both can be changed. `fixed`: only the sentence. */
  | { worlds: WorldsDef; ask?: string; tongue?: Tongue; fixed?: true; note?: string }
  /** An argument and the tree that the app grows for it, a step at a time. */
  | { tree: string[]; system?: TreeSystem; note?: string }
  /** Tables with more than two values, for sentences that can be changed. */
  | { values: string[]; logic: Values; only?: string[]; note?: string }
  /** A λ-term worked out step by step; the learner can change it. `only`: just these many steps. `order` as on a `reduce` card. */
  | { lambda: string; uses?: string[]; order?: 'outer' | 'inner'; only?: number; fixed?: true; note?: string }
  /** A term with the type of each of its parts, or why it has none. */
  | { term: string; env?: Record<string, string>; note?: string }
  /** A sentence of higher-order logic, and how to read it. */
  | { hol: string; reads?: string; types?: Record<string, string>; note?: string }
  /** A worked proof in higher-order logic. */
  | { holproof: string[]; types?: Record<string, string>; note?: string }
  /** An AnTT file, which the learner can change and check. `folded` runs above it. `says`: what AnTT answers, or a part of it. */
  | { antt: string[]; folded?: string[]; says?: string[]; note?: string }
  /** A C program with what it prints. `varies`: not the same every time. `bad`: it isn't built, or it ends badly, on purpose. */
  /** `folded` stands above the program: code from earlier lessons. */
  | { c: string[]; folded?: string[]; args?: string[]; input?: string; files?: Record<string, string>; watched?: true; out?: string; varies?: true; bad?: true; note?: string }
  /** What stands in memory when a C program gets to its `//@` lines, which name what's shown (src/os/memory.ts). */
  | { memory: string[]; boxes: Box[]; note?: string }
  /** A program in Sprig with what it prints, or the mistake in it, and the stages of its way to the machine. */
  | { sprig: string[]; tongue?: 'spati'; out?: string; error?: string; show?: ('words' | 'tree' | 'stem' | 'twig' | 'window' | 'three' | 'fast')[]; key?: number; note?: string }
  /** Instructions for the stack machine, to go through step by step. */
  | { stem: string[]; slots?: number[]; names?: string[]; note?: string }
  /** An expression of Sprig and its tree; the learner can change it. */
  | { parsed: string; note?: string }
  /** Lines of names and numbers, with what's still needed, who can't share, or the registers they get. */
  | { three: string[]; show?: 'needed' | 'registers' | 'clashes'; registers?: number; note?: string }
  /** Things in memory and who holds on to them. */
  | { heap: Heap; show?: 'counts' | 'swept' | 'moved'; note?: string }
  /** A packet to look into: what to make, or its bytes. `find` marks a field. */
  | { packet: Made | string; start?: 'ip'; find?: string; note?: string }
  /** A router's table; the learner can ask it about addresses. */
  | { routes: Route[]; address?: string; note?: string }
  /** Routers telling their neighbours, round by round; `map` shows the shortest ways from one of them instead. */
  | { links: string; rounds?: number; telling?: Telling; map?: string; at?: GraphDef['at']; note?: string }
  /** Networks that belong to somebody, and whose routes to `home` they'd use. */
  | { deals: string; home: string; at?: GraphDef['at']; note?: string }
  /** A conversation over TCP, with its numbers. */
  | { talk: string[]; says?: Record<string, string>; note?: string }
  /** A protocol to try by hand and to check against everything that can happen. */
  | { protocol: string[]; line?: Line; items?: number; note?: string }
  /** How much a sender has on the way, round by round. */
  | { windows: number; limit: number; trouble?: Trouble[]; styles?: Style[]; note?: string }
  /** Two senders on one line. */
  | { sharing: [number, number]; room: number; turns: number; back?: 'half' | 'one less'; note?: string }
  /** Asking for a name from the top of the tree down. */
  | { zones: Zone[]; name: string; type?: string; remembered?: string[]; note?: string }
  /** Something to break into, right in the lesson. */
  | { crack: Target; tried?: string[]; note?: string }
  /** A piece of memory and a text that's copied into it. */
  | { overrun: Memory; listing?: string[]; entry?: string; note?: string }
  /** A protocol with its goals, for the search to attack; the learner can change it. */
  | { enemy: string[]; runs?: number; note?: string }
  /** The rules of a firewall, to try packets on. */
  | { wall: string[]; names: Names; ask?: string; note?: string }
  /** A tree of attacks and what could be done against them. */
  | { threats: string[]; measures?: Measure[]; note?: string }
  /** What passwords of some kinds are worth. */
  | { worth: { name: string; from: number; long: number }[]; note?: string }
  /** The same jobs under one rule or several. */
  | { plan: Plan; rules?: Rule[]; note?: string }
  /** An address taken apart and looked up; the learner can try others. */
  | { space: Space; address: number; access?: Access; show?: 'hex' | 'bin'; note?: string }
  | { visits: string[]; frames: number; rule: Replace; rules?: Replace[]; note?: string }
  /** Threads that can be run a step at a time, and in every order. */
  | { threads: Record<string, string[]>; shared: Shared; ends?: string[]; always?: string[]; note?: string }
  /** A small disk, and what each piece of work touches. */
  | { disk: Files; works: Work[]; arrived?: Place[]; note?: string }
  /** A Rattle program, and what Rattle did with it: printed, refused, or left open to prove (tests check it against its receipt). */
  | { crate: Crate; out?: string; refused?: string; open?: string[]; note?: string }
  /** A small table; the first row is the headings. */
  | { grid: string[][]; note?: string }
  /** A sum with what it comes to, worked out by the app. */
  | { sum: string; says?: string; as?: 'chance' | 'number'; note?: string }
  /** A ProbLog or WebPPL program and what it gives; the learner can change it and run it. */
  | { problog: string[]; gives: Record<string, string>; note?: string }
  | { webppl: string[]; gives: Record<string, string>; note?: string };

export interface DeckDef {
  id: string;
  title: string;
  /** The unit this deck belongs to, counted from 1, if the course has units. */
  unit?: number;
  /** Taught before this deck's first new card is shown. */
  lesson?: LessonBlock[];
  cards: CardDef[];
}

export interface CourseDef {
  id: string;
  title: string;
  /** Position in the course sequence; lower comes first. */
  order: number;
  units?: { n: number; title: string }[];
  /** Where the material comes from and its licence, shown on the course page. */
  source?: string;
  /** 'side' for the computer-skills side lane, which gets a small daily share of new cards
   *  alongside whichever main course is current. Main courses come one at a time, in order. */
  lane?: 'main' | 'side';
  decks: DeckDef[];
}

/** A card with its course and deck, in content order. */
export interface PlacedCard {
  card: CardDef;
  courseId: string;
  deckId: string;
  lane: 'main' | 'side';
  /** Position across all content, used to introduce new cards in order. */
  position: number;
}

export interface Settings {
  deviceId: string;
  newCardsPerDay: number;
  sessionMinutes: number;
}

export const DEFAULT_SETTINGS: Omit<Settings, 'deviceId'> = {
  newCardsPerDay: 20,
  sessionMinutes: 60,
};

/** A new day starts at 4 a.m. local time, so a late-night session counts toward the day it belongs to. */
export const DAY_START_HOUR = 4;
