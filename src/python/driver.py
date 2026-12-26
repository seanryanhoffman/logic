# Runs a learner's program inside Pyodide and reports what happened as JSON for src/python/engine.ts.
# Loaded once. Every program gets a fresh set of names and an empty folder of its own. A runaway
# program is stopped after a fixed number of steps (jumps and calls), the same on every device.
import ast
import builtins
import io
import json
import linecache
import math
import os
import shutil
import sys
import traceback

HOME = '/work'
OUTPUT_LIMIT = 8000
_TOOL = 3
_M = sys.monitoring
_EVENTS = _M.events.PY_START | _M.events.JUMP


class Stopped(BaseException):
    """Raised inside a program that has used up its steps."""


class NoMoreInput(Exception):
    pass


_left = 0


def _tick(*_):
    global _left
    _left -= 1
    if _left < 0:
        raise Stopped()


_M.use_tool_id(_TOOL, 'steps')
for _e in (_M.events.PY_START, _M.events.JUMP):
    _M.register_callback(_TOOL, _e, _tick)


def _steps(work):
    """How many steps a piece of work takes: `steps(lambda: find(xs, 7))`. The app's own `counting` module."""
    before = _left
    work()
    return before - _left - 1


_counting = type(sys)('counting', "The app's step counter.")
_counting.steps = _steps
sys.modules['counting'] = _counting


class _Out(io.TextIOBase):
    """What the program prints. `seen` is the screen, with what was typed; `said` is the printing alone."""

    def __init__(self):
        self.seen, self.said, self.size = [], [], 0

    def writable(self):
        return True

    def write(self, s):
        if not isinstance(s, str):
            raise TypeError(f'write() argument must be str, not {type(s).__name__}')
        if self.size < OUTPUT_LIMIT:
            self.seen.append(s)
            self.said.append(s)
            self.size += len(s)
            if self.size >= OUTPUT_LIMIT:
                self.seen.append('\n…')
        return len(s)

    def take(self):
        r = ''.join(self.seen), ''.join(self.said)
        self.seen, self.said, self.size = [], [], 0
        return r


_out = _Out()
_typed = []


def _input(prompt=''):
    if not _typed:
        raise NoMoreInput()
    line = _typed.pop(0)
    _out.seen.append(f'{prompt}{line}\n')
    return line


_ns = {}
_texts = {}


def _fresh(files):
    global _ns
    os.chdir('/')
    shutil.rmtree(HOME, ignore_errors=True)
    os.makedirs(HOME)
    os.chdir(HOME)
    if HOME not in sys.path:
        sys.path.insert(0, HOME)
    for name, module in list(sys.modules.items()):
        if (getattr(module, '__file__', None) or '').startswith(HOME):
            del sys.modules[name]
    for name, text in files.items():
        if '/' in name:
            os.makedirs(os.path.dirname(name), exist_ok=True)
        with open(name, 'w', encoding='utf-8') as f:
            f.write(text)
    import importlib
    importlib.invalidate_caches()
    linecache.clearcache()
    _texts.clear()
    _ns = {'__name__': '__main__', '__builtins__': builtins}


def _error(x, where):
    """What went wrong, and on which line of the learner's own text."""
    line, col = 0, 0
    if isinstance(x, SyntaxError) and x.filename == where:
        line, col, text = x.lineno or 0, x.offset or 0, x.msg
    else:
        for frame, at in traceback.walk_tb(x.__traceback__):
            if frame.f_code.co_filename == where:
                line = at
        text = str(x)
    kind = type(x).__name__
    if kind == 'NoMoreInput':
        kind, text = 'EOFError', 'EOF when reading a line'
    suggest = ''
    # Python itself adds "Did you mean" only when it prints a traceback.
    if isinstance(x, (NameError, AttributeError, ImportError)):
        last = traceback.TracebackException.from_exception(x)
        shown = ''.join(last.format_exception_only()).strip().split('\n')[-1]
        if 'Did you' in shown:
            suggest = shown[shown.index('Did you'):]
    return {'type': kind, 'text': text[:600], 'line': line, 'col': col, 'suggest': suggest}


def _do(work, where, steps):
    """Runs `work` with counted steps. Gives (value, error, stopped)."""
    global _left
    old = sys.stdout, sys.stderr, builtins.input
    sys.stdout = sys.stderr = _out
    builtins.input = _input
    _left = steps
    _M.set_events(_TOOL, _EVENTS)
    try:
        return work(), None, False
    except Stopped:
        return None, None, True
    except SystemExit:
        return None, None, False
    except BaseException as x:
        _M.set_events(_TOOL, 0)
        return None, _error(x, where), False
    finally:
        _M.set_events(_TOOL, 0)
        sys.stdout, sys.stderr, builtins.input = old


def _execute(text, where, steps):
    def work():
        exec(compile(text, where, 'exec', dont_inherit=True), _ns)
    return _do(work, where, steps)


def _same(a, b):
    """Equal and of the same kind, so 1, 1.0 and True differ; decimals only have to be very close."""
    if type(a) is not type(b):
        return False
    if isinstance(a, float):
        return a == b or math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9) or (a != a and b != b)
    if isinstance(a, (list, tuple)):
        return len(a) == len(b) and all(map(_same, a, b))
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(_same(a[k], b[k]) for k in a)
    try:
        return bool(a == b)
    except Exception:
        return False


def _show(value):
    r = repr(value)
    return r if len(r) <= 2000 else r[:2000] + '…'


def _ask(text, gives, steps):
    """One expression (or statement) typed after the program."""
    where = '<ask>'
    box = {}

    def work():
        try:
            tree = ast.parse(text, where, 'eval')
        except SyntaxError:
            code = compile(text, where, 'exec', dont_inherit=True)
            box['from'] = _left
            exec(code, _ns)
            box['steps'] = box['from'] - _left - 1
            return None
        code = compile(tree, where, 'eval', dont_inherit=True)
        box['from'] = _left
        v = eval(code, _ns)
        box['steps'] = box['from'] - _left - 1  # the line itself isn't counted
        box['value'] = v
        return None if v is None else _show(v)
    shown, error, stopped = _do(work, where, steps)
    seen, said = _out.take()
    r = {'value': shown, 'error': error, 'stopped': stopped, 'out': seen, 'said': said, 'same': None, 'steps': box.get('steps', steps)}
    if gives is not None and not error and not stopped:
        r['same'] = _same(box.get('value'), eval(gives, dict(_ns)))
    return r


def _files():
    found = {}
    for folder, _, names in os.walk(HOME):
        for name in names:
            path = os.path.join(folder, name)
            if '__pycache__' in path or os.path.getsize(path) > 200_000:
                continue
            try:
                with open(path, encoding='utf-8') as f:
                    found[os.path.relpath(path, HOME)] = f.read()
            except (UnicodeDecodeError, OSError):
                pass
    return found


def _banned(program, names):
    """The first of these names that the program uses, with its line. `in` stands for asking whether something is in a list, `**` for a power."""
    nodes = list(ast.walk(ast.parse(program)))
    # A name the program gives to something of its own isn't Python's.
    own = {n.id for n in nodes if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)} | {n.arg for n in nodes if isinstance(n, ast.arg)}
    for node in nodes:
        name = getattr(node, 'id', None)
        used = [None if name in own else name, getattr(node, 'attr', None)]
        if isinstance(node, ast.Compare) and any(isinstance(o, (ast.In, ast.NotIn)) for o in node.ops):
            used.append('in')
        if isinstance(getattr(node, 'op', None), ast.Pow):
            used.append('**')
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            used += [getattr(node, 'module', None), *(a.name for a in node.names)]
        for name in names:
            if name in used:
                return {'name': name, 'line': getattr(node, 'lineno', 0)}
    return None


def run(job):
    job = json.loads(job)
    steps = job['steps']
    _fresh(job.get('files') or {})
    _typed[:] = job.get('input') or []
    _out.take()
    error, stopped = None, False
    if job.get('given'):
        _, error, stopped = _execute(job['given'], 'given', steps)
    if not error and not stopped:
        _, error, stopped = _execute(job['program'], 'program', steps)
    seen, said = _out.take()
    result = {'out': seen, 'said': said, 'error': error, 'stopped': stopped, 'asks': []}
    if not error and not stopped:
        if job.get('without'):
            result['banned'] = _banned(job['program'], job['without'])
        for a in job.get('asks') or []:
            result['asks'].append(_ask(a['ask'], a.get('gives'), steps))
    if job.get('files') is not None or job.get('leaves'):
        result['files'] = _files()
    return json.dumps(result)


def ask(job):
    job = json.loads(job)
    _typed[:] = job.get('input') or []
    return json.dumps(_ask(job['ask'], None, job['steps']))
