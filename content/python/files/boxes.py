"""Reads a sentence with □ and ◇, such as "□(A → ◇¬B)", into tuples.

A letter is ("A",). Then come ("¬", f), ("□", f), ("◇", f), and for two sentences
("∧", f, g), ("∨", f, g), ("→", f, g), ("↔", f, g).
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
    if i == len(s):
        raise ValueError("the sentence stops too soon")
    if s[i] in "¬□◇":
        f, j = unit(s, i + 1)
        return (s[i], f), j
    if s[i] == "(":
        f, i = whole(s, i + 1)
        if s[i:i + 1] != ")":
            raise ValueError("a bracket isn't closed")
        return f, i + 1
    if not s[i].isupper():
        raise ValueError(f"{s[i]} can't stand here")
    return (s[i],), i + 1


def letters(f):
    if len(f) == 1:
        return {f[0]}
    return set().union(*(letters(g) for g in f[1:]))
