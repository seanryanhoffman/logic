# Runs a ProbLog program for src/python/engine.ts, inside Pyodide, and reports its answers as JSON.
# ProbLog reads the program and works out which chances each answer rests on (the grounding). The adding
# up is done here, in exact fractions, with a small decision diagram: of ProbLog's own solvers, the
# only one that works without compiled code gives wrong answers when choices exclude each other.
# tests/problog.test.ts compares this with answers from ProbLog's own compiled solver.
import json
from fractions import Fraction

import problog.cycles  # noqa: F401 (it teaches ProbLog to free a formula of its cycles)
from problog.engine import DefaultEngine
from problog.errors import InconsistentEvidenceError, ProbLogError
from problog.formula import LogicDAG, LogicFormula
from problog.logic import Constant
from problog.program import PrologString


class TooMuch(Exception):
    pass


class Unusable(Exception):
    """A number that can't be a probability; the text is shown to the learner."""


def _number(t):
    """A probability as an exact fraction: 0.3 is 3/10, and 1/3 stays a third."""
    if t is True or t is None:
        return Fraction(1)
    if isinstance(t, (int, float)):
        return Fraction(repr(t))
    if isinstance(t, Constant):
        return _number(t.value) if not isinstance(t.value, bool) else Fraction(int(t.value))
    f = str(t.functor).strip("'")
    a = [_number(x) for x in t.args]
    if len(a) == 1:
        return {'-': -a[0], '+': a[0]}[f]
    if f == '+':
        return a[0] + a[1]
    if f == '-':
        return a[0] - a[1]
    if f == '*':
        return a[0] * a[1]
    if f == '/':
        return a[0] / a[1]
    return Fraction(repr(float(t.compute_value())))


class _Diagram:
    """Binary decision diagrams over independent coins. 0 and 1 are the leaves."""
    LIMIT = 60_000

    def __init__(self):
        self.nodes = [None, None]
        self.at = {}
        self.memo = {}
        self.odds = []

    def coin(self, p):
        self.odds.append(p)
        return self.make(len(self.odds) - 1, 0, 1)

    def make(self, v, low, high):
        if low == high:
            return low
        key = (v, low, high)
        if key not in self.at:
            if len(self.nodes) > self.LIMIT:
                raise TooMuch()
            self.nodes.append(key)
            self.at[key] = len(self.nodes) - 1
        return self.at[key]

    def ite(self, f, g, h):
        if f == 1:
            return g
        if f == 0:
            return h
        if g == h:
            return g
        if g == 1 and h == 0:
            return f
        key = (f, g, h)
        if key in self.memo:
            return self.memo[key]
        v = min(self.nodes[x][0] for x in key if x > 1)

        def side(x, i):
            return self.nodes[x][i] if x > 1 and self.nodes[x][0] == v else x
        r = self.make(v, self.ite(side(f, 1), side(g, 1), side(h, 1)), self.ite(side(f, 2), side(g, 2), side(h, 2)))
        self.memo[key] = r
        return r

    def both(self, a, b):
        return self.ite(a, b, 0)

    def either(self, a, b):
        return self.ite(a, 1, b)

    def flip(self, a):
        return self.ite(a, 0, 1)

    def chance(self, f):
        got = {0: Fraction(0), 1: Fraction(1)}

        def walk(x):
            if x not in got:
                v, low, high = self.nodes[x]
                p = self.odds[v]
                got[x] = (1 - p) * walk(low) + p * walk(high)
            return got[x]
        return walk(f)


def _solve(text):
    engine = DefaultEngine()
    db = engine.prepare(PrologString(text))
    ground = LogicFormula.create_from(db, engine=engine)
    dag = LogicDAG.create_from(ground)
    d = _Diagram()
    shape = {}
    spent = {}  # for choices that exclude each other: what's gone to the earlier ones, and "none of them yet"
    for i, node, kind in dag:
        if kind == 'atom':
            if node.is_extra:
                continue
            p = _number(node.probability)
            if not 0 <= p <= 1:
                raise Unusable(f'{_say(p)} can’t be a probability: it has to be between 0 and 1.')
            if node.group is None:
                shape[i] = d.coin(p)
                continue
            used, none_yet = spent.get(node.group, (Fraction(0), 1))
            if used + p > 1:
                raise Unusable(f'The chances in one list of choices add up to {_say(used + p)}, which is more than 1.')
            this = d.coin(p / (1 - used) if used < 1 else Fraction(0))
            shape[i] = d.both(none_yet, this)
            spent[node.group] = (used + p, d.both(none_yet, d.flip(this)))
            continue
        parts = [_signed(c, shape, d) for c in node.children]
        r = 1 if kind == 'conj' else 0
        for p in parts:
            r = d.both(r, p) if kind == 'conj' else d.either(r, p)
        shape[i] = r
    seen = 1
    for name, i in dag.evidence():
        seen = d.both(seen, _signed(i, shape, d))
    whole = d.chance(seen)
    if whole == 0:
        raise InconsistentEvidenceError()
    answers = []
    for name, i in dag.queries():
        p = d.chance(d.both(seen, _signed(i, shape, d))) / whole
        answers.append([str(name), f'{p.numerator}/{p.denominator}'])
    return {'answers': answers, 'evidence': f'{whole.numerator}/{whole.denominator}'}


def _signed(i, shape, d):
    if i == 0:
        return 1
    if i is None:
        return 0
    return shape[i] if i > 0 else d.flip(shape[-i])


def _say(p):
    return str(float(p)) if p.denominator > 1 else str(p.numerator)


def solve(text):
    try:
        return json.dumps(_solve(text))
    except Unusable as x:
        return json.dumps({'error': 'Unusable', 'text': str(x), 'line': 0})
    except TooMuch:
        return json.dumps({'error': 'TooMuch', 'text': '', 'line': 0})
    except RecursionError:
        return json.dumps({'error': 'Endless', 'text': '', 'line': 0})
    except ZeroDivisionError:
        return json.dumps({'error': 'Unusable', 'text': 'A probability divides by zero.', 'line': 0})
    except ProbLogError as x:
        line = 0
        where = getattr(x, 'location', None)
        if isinstance(where, tuple):
            line = next((n for n in where[1:] if isinstance(n, int)), 0)
        return json.dumps({'error': type(x).__name__, 'text': str(getattr(x, 'base_message', None) or x), 'line': line or getattr(x, 'lineno', 0) or 0})
    except Exception as x:
        return json.dumps({'error': type(x).__name__, 'text': str(x), 'line': 0})
