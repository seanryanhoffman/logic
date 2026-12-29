"""Makes programs shorter without changing what they do: `fold` works on the
tree, `window` on the lines for Twig."""
import re

from sprig_run import SIGNS, wrap


def fold(t):
    """Works out what's known already, in a value."""
    kind = t[0]
    if kind in ("num", "bool", "text", "name"):
        return t
    if kind == "list":
        return ("list", [fold(x) for x in t[1]])
    if kind == "call":
        return ("call", t[1], [fold(x) for x in t[2]])
    t = (kind, *(fold(x) for x in t[1:]))
    known = all(x[0] in ("num", "bool") for x in t[1:])
    if kind == "neg" and known:
        return ("num", wrap(-t[1][1]))
    if kind == "not" and known:
        return ("bool", not t[1][1])
    if kind == "and" and t[1][0] == "bool":
        return t[2] if t[1][1] else t[1]
    if kind == "or" and t[1][0] == "bool":
        return t[1] if t[1][1] else t[2]
    if kind in SIGNS and known and not (kind in "/%" and t[2][1] == 0):
        found = SIGNS[kind](t[1][1], t[2][1])
        return ("bool" if isinstance(found, bool) else "num", found)
    return t


def fold_block(body):
    """The same for statements. What can't be reached is left out."""
    out = []
    for s in body:
        kind, *parts, line = s
        parts = [fold_block(p) if isinstance(p, list) else
                 fold(p) if isinstance(p, tuple) else p for p in parts]
        if kind == "if" and parts[0][0] == "bool":
            out.append(("block", parts[1] if parts[0][1] else parts[2], line))
        elif kind != "while" or parts[0] != ("bool", False):
            out.append((kind, *parts, line))
        if kind == "return":
            break
    return out


def fold_all(program):
    functions, main = program
    return ({name: (inputs, fold_block(body))
             for name, (inputs, body) in functions.items()}, fold_block(main))


# The small window

def split(line):
    """'add r1, r1, r2' becomes ['add', 'r1', 'r1', 'r2']."""
    return re.findall(r"\[[^\]]*\]|[^\s,]+", line)


def makes(line):
    """The register that an instruction changes, or None."""
    name, *rest = split(line)
    return None if name in ("store", "jz", "jnz", "jump") else rest[0]


def up_and_down(a, b, c, d):
    """Put on the stack and taken straight off again."""
    a, d = split(a), split(d)
    if a[0] == "store" and a[2] == "[r6]" and d[0] == "load" and d[2] == "[r6]" \
            and b == "addi r6, r6, 1" and c == "addi r6, r6, -1":
        return [f"copy {d[1]}, {a[1]}"]


def to_itself(a):
    a = split(a)
    if a[0] == "copy" and a[1] == a[2]:
        return []


def straight_there(a, b, c, d):
    """Made in one register only to be copied into another."""
    r = makes(a)
    first, *rest = split(a)
    second = split(b)
    if r and first != "high" and second[0] == "copy" and second[2] == r \
            and c == "addi r6, r6, -1" and d == f"load {r}, [r6]":
        return [f"{first} " + ", ".join([second[1]] + rest[1:]), c, d]


def around(a, b, c, d, e):
    """Waits on the stack although nobody touches its register."""
    a = split(a)
    if a[0] == "store" and a[2] == "[r6]" and b == "addi r6, r6, 1" \
            and d == "addi r6, r6, -1" and e == f"load {a[1]}, [r6]" \
            and makes(c) not in (None, a[1], "r6", "r7") and "r6" not in c:
        return [c]


def back_again(a, b):
    """Loaded from where it has just been stored."""
    a, b = split(a), split(b)
    if a[0] == "store" and b[0] == "load" and a[2] == b[2] and "[r0" not in a[2]:
        return [f"store {a[1]}, {a[2]}", f"copy {b[1]}, {a[1]}"]


def small_number(a, b):
    a = split(a)
    if a[:2] == ["set", "r2"] and a[2].lstrip("-").isdigit() and abs(int(a[2])) <= 31:
        if b == "add r1, r1, r2":
            return [f"addi r1, r1, {a[2]}"]
        if b == "sub r1, r1, r2":
            return [f"addi r1, r1, {-int(a[2])}"]


RULES = [(4, up_and_down), (1, to_itself), (4, straight_there), (5, around),
         (2, back_again), (2, small_number)]


def window(lines, rules=RULES):
    """Passes over the lines until no rule fits any more."""
    lines, i = list(lines), 0
    while i < len(lines):
        for size, rule in rules:
            seen = lines[i:i + size]
            if len(seen) < size or any(x.endswith(":") for x in seen):
                continue
            new = rule(*seen)
            if new is not None:
                lines[i:i + size] = new
                i = max(0, i - 5)
                break
        else:
            i += 1
    return lines
