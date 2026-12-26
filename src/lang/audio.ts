import type { JournalPrompt, Reading } from '../engine/practice';
import type { CourseDef } from '../engine/types';
import type { SoundTable } from './pack';

// Spoken clips. A pack that has audio keeps it in packs/<id>/audio/: 16 files, each a list of clips
// as "name": [what it says in IPA, the MP3 in base64]. scripts/build-audio.mjs makes them with
// eSpeak NG; the app loads a file the first time it needs a clip from it. Which file a clip is in
// follows from its name, so there is no index to keep in step.

export const SHARDS = 16;
export type Shard = Record<string, [ipa: string, mp3: string]>;

/** The clip name for a text: how it's spelled, without the differences you can't hear. */
export const clipName = (text: string): string =>
  text.normalize('NFC').toLowerCase().replace(/[’‘ʼ`]/g, "'").replace(/[.,?!]/g, ' ').trim().replace(/\s+/g, ' ');

export function shardOf(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h % SHARDS;
}

/** Every Lojban text the courses show, as written: «quoted» spans, and the fields that hold bare Lojban. */
export function shownLojban(courses: readonly CourseDef[]): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  const walk = (v: unknown, where: string) => {
    if (typeof v === 'string') for (const m of v.matchAll(/«([^»]+)»/g)) out.push({ where, text: m[1]! });
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`);
  };
  const bare = (where: string, ...texts: (string | undefined)[]) => {
    for (const t of texts) if (t) out.push({ where, text: t });
  };
  for (const c of courses) {
    walk(c, c.id);
    for (const d of c.decks) {
      for (const [i, b] of (d.lesson ?? []).entries()) if (typeof b !== 'string' && 'jbo' in b) bare(`${c.id}/${d.id} lesson[${i}]`, b.jbo);
      for (const k of d.cards) {
        if (k.kind === 'word') bare(k.id, k.word, k.example?.jbo);
        else if (k.kind === 'places') bare(k.id, k.word);
        else if (k.kind === 'listen') bare(k.id, k.text, ...(k.hear ?? []));
        else if (k.kind === 'say') bare(k.id, k.text);
        else if (k.kind === 'write' || k.kind === 'think') bare(k.id, k.kind === 'think' ? k.ask : undefined, k.answer, ...(k.also ?? []));
        else if (k.kind === 'update') bare(k.id, ...k.solution);
      }
    }
  }
  return out;
}

/** The Lojban in a course's readings and daily prompts, all of which can be played. */
export function practiceLojban(readings: readonly Reading[], prompts: readonly JournalPrompt[]): { where: string; text: string }[] {
  const quoted = (s: string) => [...s.matchAll(/«([^»]+)»/g)].map((m) => m[1]!);
  return [
    ...readings.flatMap((r) => [
      ...r.lines.map((l) => ({ where: `reading ${r.id}`, text: l.jbo })),
      ...[r.intro, r.credit, ...r.questions.flatMap((q) => [q.q, q.explain ?? '', ...q.choices])].flatMap(quoted).map((text) => ({ where: `reading ${r.id}`, text })),
    ]),
    ...prompts.map((p) => ({ where: 'daily prompts', text: p.jbo })),
  ];
}

/** The IPA a pack's sound table gives for a spelling, without stress marks. */
export function spellingToIpa(text: string, sounds: SoundTable): string {
  const keys = Object.keys(sounds.letters).sort((a, b) => b.length - a.length);
  let s = clipName(text).replace(/ /g, '');
  let out = '';
  while (s) {
    const k = keys.find((x) => s.startsWith(x));
    if (!k) throw new Error(`no sound for "${s[0]}" in "${text}"`);
    out += sounds.letters[k]!.ipa;
    s = s.slice(k.length);
  }
  return out;
}

/** eSpeak and the sound table write some of the same sounds differently (aɪ and aj, wa and ua). This writes them one way.
 *  It also takes the ng sound for n before g and k, which the reference grammar allows (CLL 3.2). */
export const sameSounds = (ipa: string): string =>
  ipa.replace(/[ˈˌ\s‿|]/g, '').replace(/ɪ|j/g, 'i').replace(/ʊ|w/g, 'u').replace(/ɛ/g, 'e').replace(/ɔ/g, 'o').replace(/ɹ/g, 'r').replace(/ʔ/g, '').replace(/ː/g, '').replace(/ŋ(?=[ɡgk])/g, 'n');
