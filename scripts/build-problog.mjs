// Makes public/problog/problog-<version>.zip: the parts of ProbLog (Apache 2.0) that read and ground a
// program, for src/prob/driver.py to use inside Pyodide. Its solvers need compiled code, so they stay
// out; driver.py does that step. Needs python3 with pip, and a connection.
//   node scripts/build-problog.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const VERSION = '2.3.0';
const dir = mkdtempSync(join(tmpdir(), 'problog-'));
execFileSync('python3', ['-m', 'pip', 'download', '--no-deps', '--only-binary', ':all:', '--platform', 'manylinux_2_28_x86_64', '-d', dir, `problog==${VERSION}`], { stdio: 'inherit' });
mkdirSync('public/problog', { recursive: true });
execFileSync('python3', ['-I', '-c', `
import glob, sys, zipfile
wheel, out = glob.glob(sys.argv[1] + '/*.whl')[0], sys.argv[2]
KEEP = 'clausedb constraint core cycles engine engine_builtin engine_stack engine_unify errors eval_nodes evaluator extern formula logic parser program pypl util version'.split()
a = zipfile.ZipFile(wheel)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    def put(name, data):
        z.writestr(zipfile.ZipInfo(name, (2020, 1, 1, 0, 0, 0)), data, zipfile.ZIP_DEFLATED, 9)
    for n in sorted(a.namelist()):
        part = n.split('/')
        lib = part[:2] == ['problog', 'library'] and len(part) == 3 and n.endswith(('.py', '.pl')) and 'nlp' not in n
        if lib or (len(part) == 2 and part[0] == 'problog' and part[1][:-3] in KEEP) or n.endswith('licenses/LICENSE'):
            put('problog/LICENSE' if n.endswith('LICENSE') else n, a.read(n))
    # The original also loads its command-line tasks here, which aren't in this copy.
    put('problog/__init__.py', '''"""ProbLog ${VERSION}, cut down for the browser by scripts/build-problog.mjs, which changed only this file."""
import os
import sys

sys.setrecursionlimit(10000)


def root_path(*args):
    return os.path.abspath(os.path.join(os.path.dirname(__file__), "..", *args))


library_paths = [root_path("problog", "library")]
''')
`, dir, `public/problog/problog-${VERSION}.zip`]);
rmSync(dir, { recursive: true });
