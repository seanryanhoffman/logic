// node antt/pack.mjs ANTT-FOLDER antt.wasm : writes public/antt/ (the program and the library, packed, and the licences).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const [antt, wasm] = process.argv.slice(2);
const out = new URL('../public/antt/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const pack = (name, data) => { const z = gzipSync(data, { level: 9 }); writeFileSync(join(out, name), z); console.log(name, data.length, '->', z.length); };

pack('antt.wasm.bin', readFileSync(wasm));
const files = (at, d = '') => readdirSync(join(at, d), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))
  .flatMap((f) => (f.isDirectory() ? files(at, `${d}${f.name}/`) : f.name.endsWith('.antt') ? [[d + f.name, readFileSync(join(at, d, f.name), 'utf8')]] : []));
// `native` is the part about the computer's own numbers and lists, which `omega`, `grind` and Rattle's contracts need.
const library = [...files(join(antt, 'lib/src')), ...files(join(antt, 'lib/native/src')).map(([p, t]) => [`native:${p}`, t])];
pack('lib.json.bin', Buffer.from(JSON.stringify(Object.fromEntries(library))));

// Licences: AnTT's own, those of the work it follows or contains, and those of the crates compiled into it.
const parts = [];
const add = (title, path) => parts.push(`${'='.repeat(80)}\n${title}\n${'='.repeat(80)}\n\n${readFileSync(path, 'utf8').trim()}\n`);
parts.push('AnTT (github.com/anthropics/rattle, folder antt) was compiled for the browser for the app "logic", with the changes in antt/antt.patch and\nantt/shim of github.com/seanryanhoffman/logic. This file holds its licence, its notices, and the licences of what is compiled into it.\n');
add('AnTT', join(antt, 'LICENSE'));
if (existsSync(join(antt, '../NOTICE'))) add('Rattle: NOTICE', join(antt, '../NOTICE'));
add('AnTT: NOTICE.md', join(antt, 'NOTICE.md'));
for (const p of readdirSync(join(antt, 'third_party')).sort()) for (const f of existsSync(join(antt, 'third_party', p)) ? readdirSync(join(antt, 'third_party', p)).sort() : []) if (/^(LICENSE|NOTICE|COPYRIGHT)/.test(f)) add(`third_party/${p}/${f}`, join(antt, 'third_party', p, f));
const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--filter-platform', 'wasm32-wasip1'], { cwd: antt, maxBuffer: 1 << 28 }).toString());
const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n])), byId = new Map(meta.packages.map((p) => [p.id, p])), used = new Set();
const go = (id) => { if (used.has(id)) return; used.add(id); for (const d of nodes.get(id).deps) if (d.dep_kinds.some((k) => k.kind === null)) go(d.pkg); };
go(meta.packages.find((p) => p.name === 'antt-web').id);
for (const p of [...used].map((id) => byId.get(id)).filter((p) => p.source).sort((a, b) => (a.name < b.name ? -1 : 1))) {
  const dir = p.manifest_path.replace(/\/Cargo\.toml$/, '');
  for (const f of readdirSync(dir).sort()) if (/^(LICEN[CS]E|UNLICENSE|COPYING|NOTICE)/i.test(f)) add(`${p.name} ${p.version} (${p.license}): ${f}`, join(dir, f));
}
parts.push(`${'='.repeat(80)}\nThe Rust standard library\n${'='.repeat(80)}\n\nCopyright (c) The Rust Project Contributors. MIT or Apache License 2.0 (the text of the latter stands above); see\ngithub.com/rust-lang/rust, COPYRIGHT.\n`);
writeFileSync(join(out, 'LICENSES.txt'), parts.join('\n'));
console.log('LICENSES.txt', parts.length, 'parts');
