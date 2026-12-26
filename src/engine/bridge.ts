import type { CourseDef } from './types';

// The bridge to Claude: the app writes a message to paste into claude.ai, and reads the reply back
// in, line by line, through the parser. It costs nothing and sends nothing by itself. A model's
// Lojban is often wrong, so a line the parser rejects is marked "don't learn from this".

export interface Topic {
  id: string;
  title: string;
  ask: string;
}

export const TOPICS: Topic[] = [
  { id: 'day', title: 'My day', ask: 'Ask me about my day, one simple question at a time.' },
  { id: 'cafe', title: 'In a café', ask: 'Play a waiter in a café. I am a guest. Start by greeting me.' },
  { id: 'animals', title: 'Animals', ask: 'Talk with me about animals: what they are like and what they do.' },
  { id: 'guess', title: 'Guessing game', ask: 'Think of an everyday thing or animal. I ask yes-or-no questions with "xu" to find out what it is. Start by saying you are ready.' },
  { id: 'story', title: 'A story, line by line', ask: 'We tell a story together. You write one line, I write the next.' },
];

/** The words the learner has studied, for the prompt: content words first, as the dictionary spells them. */
export function studiedWords(course: CourseDef, studied: ReadonlySet<string> | ReadonlyMap<string, unknown>): string[] {
  const out = new Set<string>();
  for (const d of course.decks) for (const c of d.cards) if (c.kind === 'word' && studied.has(c.id)) out.add(c.word);
  return [...out];
}

export function startedLessons(course: CourseDef, studied: ReadonlySet<string> | ReadonlyMap<string, unknown>): string[] {
  return course.decks.filter((d) => d.lesson && d.cards.some((c) => studied.has(c.id))).map((d) => d.title);
}

export function bridgePrompt(topic: Topic, words: readonly string[], lessons: readonly string[]): string {
  return [
    "I'm learning Lojban and want to practise in writing. Please have a conversation with me in simple Lojban.",
    '',
    `Topic: ${topic.ask}`,
    '',
    'Rules for your messages:',
    '1. Write one to three short Lojban sentences per message, then stop and wait for me.',
    '2. Put every Lojban sentence on its own line, starting with "J:". Under it, put its English on a line starting with "E:".',
    '3. Use standard Lojban that the official parser (camxes) accepts, in the current style: "lo" for descriptions, "cu" before the main predicate, dots around names.',
    '4. Use the words I know, listed below. You may add one new word per message; put its meaning on a line starting with "N:".',
    "5. If my Lojban has a mistake, first say what's wrong in one short English line starting with \"C:\", with the corrected sentence on a \"J:\" line. Then go on.",
    '6. If you are not sure that a sentence is correct Lojban, choose a simpler one.',
    '',
    `Lessons I've started: ${lessons.join('; ') || 'only the first ones'}.`,
    `Words I know: ${words.join(' ') || 'mi do ti prami nelci'}.`,
    '',
    'My app checks every "J:" line with the parser. If I send you a line it rejected, please correct it.',
  ].join('\n');
}

export interface ReplyLine {
  kind: 'jbo' | 'en' | 'new' | 'note' | 'other';
  text: string;
}
const TAGS: Record<string, ReplyLine['kind']> = { j: 'jbo', e: 'en', n: 'new', c: 'note' };

/** Splits a pasted reply into tagged lines. Bullets, quotes, bold marks and code marks around a tag don't matter. */
export function readReply(text: string): ReplyLine[] {
  const lines: ReplyLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^[\s>*•\-–`_]*([JENC])[*_`]*\s*[:：][*_`]*\s*(.+)$/i.exec(line);
    if (!m) lines.push({ kind: 'other', text: line });
    else lines.push({ kind: TAGS[m[1]!.toLowerCase()]!, text: m[2]!.replace(/^[*_`"“«]+|[*_`"”»]+$/g, '').trim() });
  }
  return lines;
}

/** The message to send back about lines the parser rejected. */
export function correctionNote(bad: readonly { text: string; stuck: string }[]): string {
  if (!bad.length) return '';
  return [
    `The Lojban parser (camxes) rejected ${bad.length === 1 ? 'this line' : 'these lines'}:`,
    ...bad.map((b) => `J: ${b.text}${b.stuck ? `   (it stops at "${b.stuck}")` : ''}`),
    'Please correct it, tell me in one English line what was wrong, and then go on with the conversation.',
  ].join('\n');
}

export const replyMessage = (jbo: string): string => `J: ${jbo.trim()}`;
