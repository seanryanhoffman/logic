"""Reads a sentence of logic, such as "∀x (F(x) → ∃y R(x,y))", into tuples.

An atomic sentence is a tuple with the predicate in front: ("R", "x", "a"), or ("A",) for a sentence
letter. Then come ("¬", f), ("∧", f, g), ("∨", f, g), ("→", f, g), ("↔", f, g), ("∀", "x", f), ("∃", "x", f).
"""


def read(text):
    signs = text.replace(" ", "")
    f, i = whole(signs, 0)
    if i != len(signs):
        raise ValueError(f"what's the {signs[i]} at place {i}?")
    return f


def whole(s, i):
    left, i = unit(s, i)
    if i < len(s) and s[i] in "∧∨→↔":
        right, j = unit(s, i + 1)
        return (s[i], left, right), j
    return left, i


def unit(s, i):
    if s[i] == "¬":
        f, i = unit(s, i + 1)
        return ("¬", f), i
    if s[i] in "∀∃":
        f, j = unit(s, i + 2)
        return (s[i], s[i + 1], f), j
    if s[i] == "(":
        f, i = whole(s, i + 1)
        if s[i:i + 1] != ")":
            raise ValueError("a bracket isn't closed")
        return f, i + 1
    if not s[i].isupper():
        raise ValueError(f"{s[i]} can't stand here")
    if s[i + 1:i + 2] != "(":
        return (s[i],), i + 1
    end = s.index(")", i)
    return (s[i], *s[i + 2:end].split(",")), end + 1
