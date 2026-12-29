"""Programs in small steps, one operation in a line, such as `t = a + b`.

`read` tells of each line what matters for sharing out registers: the name
that it makes (or None), the names that it uses, and the numbers of the lines
that may come next.
"""
import re

NAME = r"[A-Za-z_]\w*"


def read(text):
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    labels = {line[:-1]: n for n, line in enumerate(lines) if line.endswith(":")}
    return [step(line, n, labels) for n, line in enumerate(lines)]


def step(line, n, labels):
    if line.endswith(":"):
        return None, set(), [n + 1]
    first, _, rest = line.partition(" ")
    if first == "stop":
        return None, set(), []
    if first == "return":
        return None, names(rest), []
    if first == "jump":
        return None, set(), [labels[rest]]
    if first in ("jz", "jnz"):
        a, to = rest.split(", ")
        return None, names(a), [n + 1, labels[to]]
    makes, is_, value = line.partition(" = ")
    if not is_:
        return None, names(line), [n + 1]
    return makes, names(value), [n + 1]


def names(text):
    """The names in a piece of text, but not those of functions and signs."""
    found = re.findall(rf"\b{NAME}\b(?!\()", text)
    return {x for x in found if x not in ("not", "len", "key")}


def needed(steps):
    """For each step, the names that are still needed right after it."""
    after = [set() for _ in steps]
    changed = True
    while changed:
        changed = False
        for n in reversed(range(len(steps))):
            for k in steps[n][2]:
                if k < len(steps):
                    makes, uses, _ = steps[k]
                    more = (after[k] - {makes}) | uses
                    if not more <= after[n]:
                        after[n] |= more
                        changed = True
    return after


def clashes(steps):
    """For each name, those that it can't share a register with."""
    out = {x: set() for makes, uses, _ in steps for x in uses | {makes} if x}
    for (makes, _, _), after in zip(steps, needed(steps)):
        for x in after:
            if makes and x != makes:
                out[x].add(makes)
                out[makes].add(x)
    return out


def colour(clashes, registers):
    """A register for each name, or None if it has to live in memory."""
    left = {x: set(others) for x, others in clashes.items()}
    order = []
    while left:
        easy = [x for x in left if len(left[x]) < len(registers)]
        x = easy[0] if easy else max(left, key=lambda x: len(left[x]))
        order.append(x)
        for other in left.pop(x):
            left[other].discard(x)
    out = {}
    for x in reversed(order):
        taken = {out.get(other) for other in clashes[x]}
        free = [r for r in registers if r not in taken]
        out[x] = free[0] if free else None
    return out
