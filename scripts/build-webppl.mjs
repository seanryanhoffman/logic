// Makes public/webppl/webppl-<version>.js: WebPPL (MIT) and the libraries it needs in one file for the
// browser, with their licences beside it. Needs npm and a connection.
//   node scripts/build-webppl.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { rolldown } from 'rolldown';

const VERSION = '0.9.15';
const dir = mkdtempSync(join(tmpdir(), 'webppl-'));
writeFileSync(join(dir, 'package.json'), '{}');
// assert, events and util stand in for Node's own modules.
execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', `webppl@${VERSION}`, 'assert@2.1.0', 'util@0.12.5', 'events@3.3.0'], { cwd: dir, stdio: 'inherit' });

// What the app calls (see src/prob/webppl.ts). A program is stopped by counting the steps of WebPPL's
// own runner, so the limit is the same on every device.
writeFileSync(join(dir, 'entry.js'), `
var main = require('webppl/src/main');
var util = require('webppl/src/util');
var bundles;
globalThis.webpplRun = function (code, options) {
  bundles = bundles || main.parsePackageCode([]);
  util.seedRNG(options.seed);
  var steps = options.steps, over = false;
  function runner(t) {
    while (t && !over) { if (--steps < 0) { over = true; options.stopped(); return; } t = t(); }
  }
  function failed(e) { if (!over) { over = true; options.failed(e); } }
  var assets = main.compile(code, { bundles: bundles, filename: 'program' });
  main.prepare(assets, function (s, value) { if (!over) { over = true; options.done(value); } }, { baseRunner: runner, errorHandlers: [failed] }).run();
};
`);

const used = new Set();
const bundle = await rolldown({
  input: join(dir, 'entry.js'),
  cwd: dir,
  platform: 'browser',
  transform: { define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"', 'process.env.NODE_DEBUG': 'undefined' } },
  onwarn: () => {},
  plugins: [{
    name: 'webppl',
    resolveId(id) { return /^(fs|path|child_process|os|module|mongodb)$/.test(id) ? `\0empty:${id}` : null; },
    load(id) {
      if (id.startsWith('\0empty:')) return 'module.exports = {};';
      const m = /^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(id);
      if (m) used.add(m[1]);
      if (!/webppl\/src\/.*\.js$/.test(id)) return null;
      // Its own programs are read from disk; here they go into the file.
      return readFileSync(id, 'utf8').replace(/fs\.readFileSync\(__dirname \+ '([^']+)', 'utf8'\)/g, (_, f) => JSON.stringify(readFileSync(dirname(id) + f, 'utf8')));
    },
  }],
});
// Node's `process` isn't there in a browser. The stand-in is local to this file.
const intro = 'var process = { env: {}, argv: [], versions: {}, nextTick: function (f) { setTimeout(f, 0); }, exit: function () { throw Error("exit"); }, stdout: { write: function () {} }, stderr: {} };';
const { output } = await bundle.generate({ format: 'iife', minify: true, name: 'webpplBundle', intro });
mkdirSync('public/webppl', { recursive: true });
writeFileSync(`public/webppl/webppl-${VERSION}.js`, output[0].code);

const notes = [`webppl-${VERSION}.js holds WebPPL ${VERSION} (https://github.com/probmods/webppl) and the libraries it uses, put into one file by scripts/build-webppl.mjs. Their licences:`];
for (const d of [...used].sort()) {
  const p = JSON.parse(readFileSync(join(d, 'package.json'), 'utf8'));
  const file = readdirSync(d).find((f) => /^(licen[sc]e|copying)/i.test(f));
  const text = file ? readFileSync(join(d, file), 'utf8').trim() : `(No licence file in the package; its package.json says: ${JSON.stringify(p.license ?? p.licenses)}. By ${typeof p.author === 'string' ? p.author : (p.author?.name ?? 'its contributors')}.)`;
  notes.push(`${p.name} ${p.version}\n${'='.repeat(p.name.length + p.version.length + 1)}\n\n${text}`);
}
writeFileSync('public/webppl/LICENSES.txt', notes.join('\n\n\n') + '\n');
if (existsSync(dir)) rmSync(dir, { recursive: true });
console.log(`${output[0].code.length} characters, ${used.size} packages`);
