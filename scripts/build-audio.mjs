// Makes the audio clips for every Lojban text the courses show: node scripts/build-audio.mjs
// Needs espeak-ng and ffmpeg (not needed to run or test the app: the clips are committed). Only
// missing clips are made and unused ones dropped, so a small content change is a small diff.
// Add --all to make every clip again, for a new voice or speed.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { clipName, practiceLojban, sameSounds, SHARDS, shardOf, shownLojban, spellingToIpa } from '../src/lang/audio.ts';

const run = promisify(execFile);
const DIR = 'packs/lojban/audio';
const WORDS_PER_MINUTE = '135'; // eSpeak's default, 175, is fast for a learner
const sounds = JSON.parse(readFileSync('packs/lojban/sounds.json', 'utf8'));
const fresh = process.argv.includes('--all');

const courses = readdirSync('content', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => JSON.parse(readFileSync(join('content', d.name, 'course.json'), 'utf8')));
const read = (f) => JSON.parse(readFileSync(join('content/lojban', f), 'utf8'));
const wanted = [...new Set([...shownLojban(courses), ...practiceLojban(read('readings.json'), read('prompts.json'))].map((t) => clipName(t.text)))].filter(Boolean).sort();

mkdirSync(DIR, { recursive: true });
const file = (n) => join(DIR, `${String(n).padStart(2, '0')}.json`);
const old = Array.from({ length: SHARDS }, (_, n) => (!fresh && existsSync(file(n)) ? JSON.parse(readFileSync(file(n), 'utf8')) : {}));

async function clip(name) {
  const args = ['-v', sounds.voice, '-s', WORDS_PER_MINUTE, '-z'];
  const ipa = (await run('espeak-ng', [...args, '-q', '--ipa', name])).stdout.trim().replace(/\s+/g, ' ');
  const got = sameSounds(ipa);
  const want = sameSounds(spellingToIpa(name, sounds));
  if (got !== want) throw new Error(`eSpeak says "${name}" as ${got}, not ${want}`);
  // A word that ends in a vowel is stressed on its second-to-last syllable, not counting y.
  if (/^\S*[aeiou]$/.test(name) && !/^\w?[aeiou'iu]*$/.test(name)) {
    const vowels = [...(ipa.split('ˈ')[1] ?? '').matchAll(/aɪ|eɪ|ɔɪ|aʊ|[aeiouɛɔ]/g)].length;
    if (vowels !== 2) throw new Error(`eSpeak stresses "${name}" wrongly: ${ipa}`);
  }
  const { stdout: wav } = await run('espeak-ng', [...args, '--stdout', name], { encoding: 'buffer', maxBuffer: 1 << 26 });
  const mp3 = execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', '22050', '-c:a', 'libmp3lame', '-b:a', '24k', '-bitexact', '-map_metadata', '-1', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', 'pipe:1'], { input: wav, maxBuffer: 1 << 26 });
  return [ipa, mp3.toString('base64')];
}

const out = Array.from({ length: SHARDS }, () => ({}));
let made = 0;
const problems = [];
const queue = [...wanted];
await Promise.all(Array.from({ length: Math.max(2, cpus().length) }, async () => {
  for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
    const n = shardOf(name);
    try {
      if (!old[n][name]) made++;
      out[n][name] = old[n][name] ?? (await clip(name));
    } catch (e) {
      problems.push(e.message);
    }
  }
}));
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
let bytes = 0;
out.forEach((clips, n) => {
  const text = `{\n${Object.keys(clips).sort().map((k) => `${JSON.stringify(k)}: ${JSON.stringify(clips[k])}`).join(',\n')}\n}\n`;
  bytes += text.length;
  writeFileSync(file(n), text);
});
console.log(`${wanted.length} clips (${made} new), ${Math.round(bytes / 1024)} KB`);
