"""Matching, and resolution on two clauses (Course 11, Unit 10, the fourth lesson)."""


def is_var(t):
    return isinstance(t, str) and t[0] in "stuvwxyz"


def walk(t, sub):
    while is_var(t) and t in sub:
        t = sub[t]
    return t


def occurs(v, t, sub):
    t = walk(t, sub)
    return t == v or isinstance(t, tuple) and any(occurs(v, a, sub) for a in t[1:])


def unify(s, t, sub):
    """What the variables have to stand for so that s and t become the same, or None."""
    s, t = walk(s, sub), walk(t, sub)
    if s == t:
        return sub
    if is_var(s):
        return None if occurs(s, t, sub) else {**sub, s: t}
    if is_var(t):
        return unify(t, s, sub)
    if isinstance(s, tuple) and isinstance(t, tuple) and s[0] == t[0] and len(s) == len(t):
        for a, b in zip(s[1:], t[1:]):
            sub = unify(a, b, sub)
            if sub is None:
                return None
        return sub
    return None


def full(t, sub):
    """t with everything filled in."""
    t = walk(t, sub)
    return (t[0], *[full(a, sub) for a in t[1:]]) if isinstance(t, tuple) else t


def normal(clause):
    """The clause with its variables called x1, x2, … in order, so that equal clauses look equal."""
    names = {}

    def rename(t):
        if isinstance(t, tuple):
            return (t[0], *[rename(a) for a in t[1:]])
        return names.setdefault(t, f"x{len(names) + 1}") if is_var(t) else t

    def shape(t):
        return (t[0], *[shape(a) for a in t[1:]]) if isinstance(t, tuple) else "_" if is_var(t) else t

    return frozenset(rename(x) for x in sorted(clause, key=lambda x: (str(shape(x)), str(x))))


def always_true(clause):
    return any(("¬", x) in clause for x in clause)


def flip(x):
    return x[1] if x[0] == "¬" else ("¬", x)


def primed(t):
    """The same with other variables: x1 becomes y1."""
    if isinstance(t, tuple):
        return (t[0], *[primed(a) for a in t[1:]])
    return "y" + t[1:] if is_var(t) else t


def resolvents(c, d):
    """All clauses that come from c and d in one step. Their variables have nothing to do with each other."""
    d = {primed(x) for x in d}
    out = set()
    for x in c:
        for y in d:
            sub = unify(x, flip(y), {})
            if sub is not None:
                out.add(normal({full(z, sub) for z in (c - {x}) | (d - {y})}))
    return out


def factors(c):
    """All clauses that come from c by making two of its literals the same."""
    out = set()
    for x in c:
        for y in c:
            if str(x) < str(y):
                sub = unify(x, y, {})
                if sub is not None:
                    out.add(normal({full(z, sub) for z in c}))
    return out


def weight(c):
    """Short clauses first."""
    return sum(str(x).count("'") for x in c)


def refute(clauses, most):
    """True: they contradict each other. False: they don't. None: no answer after `most` clauses."""
    waiting = [normal(c) for c in clauses]
    seen, done = set(waiting), []
    for _ in range(most):
        if not waiting:
            return False
        c = min(waiting, key=weight)
        waiting.remove(c)
        if not c:
            return True
        done.append(c)
        new = factors(c)
        for d in done:
            new |= resolvents(c, d)
        for n in new:
            if n not in seen and not always_true(n):
                seen.add(n)
                waiting.append(n)
    return None
