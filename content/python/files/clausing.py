"""Turns sentences into clauses (Course 11, Unit 10, the third lesson).

A clause is a frozenset of literals: an atomic sentence such as ("R", "x1", "a"), or ("¬", such a sentence).
Variables are x1, x2, …; k1, k2, … are Skolem names, and ("k3", "x1") is a Skolem function of x1.
"""
from itertools import count


def simple(f):
    """The same without → and ↔."""
    match f:
        case ("→", a, b):
            return ("∨", ("¬", simple(a)), simple(b))
        case ("↔", a, b):
            a, b = simple(a), simple(b)
            return ("∧", ("∨", ("¬", a), b), ("∨", ("¬", b), a))
        case ("∧" | "∨" as op, a, b):
            return (op, simple(a), simple(b))
        case ("∀" | "∃" as q, x, a):
            return (q, x, simple(a))
        case ("¬", a):
            return ("¬", simple(a))
        case _:
            return f


def inward(f):
    """The same with ¬ only before atomic sentences."""
    match f:
        case ("¬", ("¬", a)):
            return inward(a)
        case ("¬", ("∧", a, b)):
            return ("∨", inward(("¬", a)), inward(("¬", b)))
        case ("¬", ("∨", a, b)):
            return ("∧", inward(("¬", a)), inward(("¬", b)))
        case ("¬", ("∀", x, a)):
            return ("∃", x, inward(("¬", a)))
        case ("¬", ("∃", x, a)):
            return ("∀", x, inward(("¬", a)))
        case ("∧" | "∨" as op, a, b):
            return (op, inward(a), inward(b))
        case ("∀" | "∃" as q, x, a):
            return (q, x, inward(a))
        case _:
            return f


def opened(f, puts, around, fresh):
    """The same without quantifiers. `puts` says what variables have become, `around` holds the ∀s outside."""
    match f:
        case ("∀", x, a):
            v = f"x{next(fresh)}"
            return opened(a, {**puts, x: v}, [*around, v], fresh)
        case ("∃", x, a):
            k = f"k{next(fresh)}"
            return opened(a, {**puts, x: (k, *around) if around else k}, around, fresh)
        case ("∧" | "∨" as op, a, b):
            return (op, opened(a, puts, around, fresh), opened(b, puts, around, fresh))
        case ("¬", a):
            return ("¬", opened(a, puts, around, fresh))
        case (R, *terms):
            return (R, *[puts.get(t, t) for t in terms])


def cut(f):
    """The clauses of a sentence without quantifiers, → and ↔."""
    match f:
        case ("∧", a, b):
            return cut(a) | cut(b)
        case ("∨", a, b):
            return {c | d for c in cut(a) for d in cut(b)}
        case _:
            return {frozenset({f})}


def clauses(sentences):
    """The clauses of several sentences together."""
    fresh = count(1)
    out = set()
    for f in sentences:
        out |= cut(opened(inward(simple(f)), {}, [], fresh))
    return out
