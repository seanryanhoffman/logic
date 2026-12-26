"""Searches small structures for a counterexample (Course 11, Unit 10, the first two lessons)."""
from itertools import product


def true(f, M, s):
    """Is f true in M, if the variables stand for what s says?"""
    match f:
        case ("∀", x, a):
            return all(true(a, M, {**s, x: d}) for d in M["domain"])
        case ("∃", x, a):
            return any(true(a, M, {**s, x: d}) for d in M["domain"])
        case ("¬", a):
            return not true(a, M, s)
        case ("∧", a, b):
            return true(a, M, s) and true(b, M, s)
        case ("∨", a, b):
            return true(a, M, s) or true(b, M, s)
        case ("→", a, b):
            return not true(a, M, s) or true(b, M, s)
        case ("↔", a, b):
            return true(a, M, s) == true(b, M, s)
        case (R, *terms):
            return tuple(s[t] if t in s else M[t] for t in terms) in M[R]


def symbols(f):
    """The predicates in f with their numbers of places, and the names (a to r) in it."""
    match f:
        case ("∀" | "∃", _, a) | ("¬", a):
            return symbols(a)
        case ("∧" | "∨" | "→" | "↔", a, b):
            (p, n), (q, m) = symbols(a), symbols(b)
            return p | q, n | m
        case (R, *terms):
            return {R: len(terms)}, {t for t in terms if t < "s"}


def structures(n, places, names):
    """All structures with the things 0 to n - 1."""
    domain = range(n)
    choices = []
    for R, k in sorted(places.items()):
        rows = list(product(domain, repeat=k))
        choices.append([(R, {r for r, yes in zip(rows, pick) if yes}) for pick in product([False, True], repeat=len(rows))])
    for a in sorted(names):
        choices.append([(a, d) for d in domain])
    for pick in product(*choices):
        yield {"domain": domain, **dict(pick)}


def counterexample(premises, conclusion, most):
    """A structure with at most `most` things that makes the premises true and the conclusion false, or None."""
    places, names = {}, set()
    for f in [*premises, conclusion]:
        p, n = symbols(f)
        places, names = places | p, names | n
    for n in range(1, most + 1):
        for M in structures(n, places, names):
            if not true(conclusion, M, {}) and all(true(p, M, {}) for p in premises):
                return M
    return None
