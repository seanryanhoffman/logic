"""Reads a λ-term, such as "λx : a → b. λy. x (x y)", into tuples, and writes it back.

A name is ("name", x), a function applied to something ("app", f, a), and
a λ ("lam", x, A, body), where A is the type of x, or None if none is given.
A type is a letter, such as "a", or ("→", A, B).
"""
import re

SIGNS = re.compile(r"[λ.():]|→|[^\sλ.():→]+")


def read(text):
    signs = SIGNS.findall(text)
    t, i = term(signs, 0)
    if i != len(signs):
        raise ValueError(f"what's the {signs[i]} there?")
    return t


def read_type(text):
    signs = SIGNS.findall(text)
    A, i = arrow(signs, 0)
    if i != len(signs):
        raise ValueError(f"what's the {signs[i]} there?")
    return A


def term(s, i):
    if i < len(s) and s[i] == "λ":
        names, i = [], i + 1
        while s[i] not in ".:":
            names.append(s[i])
            i += 1
        A = None
        if s[i] == ":":
            A, i = arrow(s, i + 1)
        if s[i] != ".":
            raise ValueError("there's a . missing after the λ")
        body, i = term(s, i + 1)
        for x in reversed(names):
            body = ("lam", x, A, body)
        return body, i
    t, i = unit(s, i)
    while i < len(s) and s[i] not in ").:":
        a, i = term(s, i) if s[i] == "λ" else unit(s, i)
        t = ("app", t, a)
    return t, i


def unit(s, i):
    if i < len(s) and s[i] == "(":
        t, i = term(s, i + 1)
        if i == len(s) or s[i] != ")":
            raise ValueError("there's a ) missing")
        return t, i + 1
    if i == len(s) or s[i] in ").:→":
        raise ValueError("a term is missing")
    return ("name", s[i]), i + 1


def arrow(s, i):
    if i < len(s) and s[i] == "(":
        A, i = arrow(s, i + 1)
        if i == len(s) or s[i] != ")":
            raise ValueError("there's a ) missing")
        i += 1
    elif i == len(s) or s[i] in ").:→":
        raise ValueError("a type is missing")
    else:
        A, i = s[i], i + 1
    if i < len(s) and s[i] == "→":
        B, i = arrow(s, i + 1)
        return ("→", A, B), i
    return A, i


def show_type(A):
    if A is None:
        return "?"
    if isinstance(A, str):
        return A
    left = show_type(A[1])
    return f"{left if isinstance(A[1], str) else f'({left})'} → {show_type(A[2])}"


def show(t):
    match t:
        case ("name", x):
            return x
        case ("lam", x, None, body):
            return f"λ{x}. {show(body)}"
        case ("lam", x, A, body):
            return f"λ{x} : {show_type(A)}. {show(body)}"
        case ("app", f, a):
            left = f"({show(f)})" if f[0] == "lam" else show(f)
            return f"{left} {show(a) if a[0] == 'name' else f'({show(a)})'}"
