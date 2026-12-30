"""Works out the types of a Sprig program and collects what doesn't fit.

A type is "int", "bool", "nothing", ("list", a type) or a Gap, which is a
type that isn't known yet.
"""
from sprig_tree import tree


class Gap:
    """A type that isn't known yet. Once it is, it stands in `found`."""
    found = None


def real(t):
    while isinstance(t, Gap) and t.found is not None:
        t = t.found
    return t


def inside(gap, t):
    t = real(t)
    return t is gap or (isinstance(t, tuple) and inside(gap, t[1]))


def same(a, b):
    """Fills gaps so that two types are the same. False if that can't be."""
    a, b = real(a), real(b)
    if a is b:
        return True
    if isinstance(a, Gap):
        if inside(a, b):
            return False
        a.found = b
        return True
    if isinstance(b, Gap):
        return same(b, a)
    if isinstance(a, tuple) and isinstance(b, tuple):
        return same(a[1], b[1])
    return a == b


def shown(t):
    t = real(t)
    if isinstance(t, tuple):
        return "list of " + shown(t[1])
    return "?" if isinstance(t, Gap) else t


def returns(body):
    """Does it give a value back anywhere?"""
    for s in body:
        if s[0] == "return" and s[1] is not None:
            return True
        parts = {"if": s[2:4], "while": s[2:3], "block": s[1:2]}.get(s[0], ())
        if any(returns(part) for part in parts):
            return True
    return False


def always(body):
    """Does every way through end in a return?"""
    return any(s[0] == "return"
               or s[0] == "block" and always(s[1])
               or s[0] == "if" and always(s[2]) and always(s[3])
               for s in body)


class Checker:
    def __init__(self, functions):
        self.mistakes = []
        self.line = 0
        self.simple = []   # what's printed or compared: a number or a truth value
        self.prints = {}   # id of the inputs of a print: the type of what's printed
        self.types = {name: ([Gap() for _ in inputs],
                             Gap() if returns(body) else "nothing")
                      for name, (inputs, body) in functions.items()}

    def bad(self, says):
        self.mistakes.append((self.line, says))

    def ready_made(self, name):
        a = Gap()
        return {"print": ([a], "nothing"), "write": ([("list", "int")], "nothing"),
                "len": ([("list", a)], "int"), "list": (["int", a], ("list", a)),
                "dot": (["int", "int"], "nothing"), "undot": (["int", "int"], "nothing"),
                "key": ([], "int")}.get(name)

    def find(self, name, scopes):
        for scope in reversed(scopes):
            if name in scope:
                return scope[name]
        self.bad(f"there's no {name} here")
        return Gap()

    def wants(self, t, wanted, scopes):
        got = self.something(t, scopes)
        if not same(got, wanted):
            self.bad(f"this has to be {shown(wanted)}, and it is {shown(got)}")

    def value(self, t, scopes):
        kind = t[0]
        if kind == "num":
            return "int"
        if kind == "bool":
            return "bool"
        if kind == "text":
            return ("list", "int")
        if kind == "name":
            return self.find(t[1], scopes)
        if kind == "list":
            thing = Gap()
            for x in t[1]:
                self.wants(x, thing, scopes)
            return ("list", thing)
        if kind == "at":
            thing = Gap()
            self.wants(t[1], ("list", thing), scopes)
            self.wants(t[2], "int", scopes)
            return thing
        if kind == "call":
            return self.call(t, scopes)
        if kind in ("==", "!="):
            left = self.something(t[1], scopes)
            self.wants(t[2], left, scopes)
            self.simple.append((self.line, left))
            return "bool"
        needed = "bool" if kind in ("and", "or", "not") else "int"
        for x in t[1:]:
            self.wants(x, needed, scopes)
        return "int" if kind in ("+", "-", "*", "/", "%", "neg") else "bool"

    def call(self, t, scopes):
        _, name, given = t
        known = self.ready_made(name) or self.types.get(name)
        if known is None:
            self.bad(f"there's no function {name}")
            return Gap()
        inputs, gives = known
        if len(inputs) != len(given):
            self.bad(f"{name} takes {len(inputs)} inputs, and here are {len(given)}")
        for x, wanted in zip(given, inputs):
            self.wants(x, wanted, scopes)
        if name == "print":
            self.simple.append((self.line, inputs[0]))
            self.prints[id(given)] = inputs[0]
        return gives

    def something(self, t, scopes):
        """The type of a value that's kept, so there has to be one."""
        found = self.value(t, scopes)
        if real(found) == "nothing":
            self.bad("this gives nothing back")
            return Gap()
        return found

    def block(self, body, scopes, gives):
        scopes = scopes + [{}]
        for s in body:
            self.statement(s, scopes, gives)

    def statement(self, s, scopes, gives):
        kind, self.line = s[0], s[-1]
        if kind == "let":
            found = self.something(s[2], scopes)
            if s[1] in scopes[-1]:
                self.bad(f"there's already a {s[1]} here")
            scopes[-1][s[1]] = found
        elif kind == "set":
            self.wants(s[2], self.find(s[1], scopes), scopes)
        elif kind == "put":
            thing = Gap()
            self.wants(s[1], ("list", thing), scopes)
            self.wants(s[2], "int", scopes)
            self.wants(s[3], thing, scopes)
        elif kind == "if":
            self.wants(s[1], "bool", scopes)
            self.block(s[2], scopes, gives)
            self.block(s[3], scopes, gives)
        elif kind == "while":
            self.wants(s[1], "bool", scopes)
            self.block(s[2], scopes, gives)
        elif kind == "block":
            self.block(s[1], scopes, gives)
        elif kind == "do":
            self.value(s[1], scopes)
        elif gives is None:
            self.bad("return only makes sense inside a function")
        elif s[1] is None:
            if gives != "nothing":
                self.bad("a value is missing after return")
        else:
            self.wants(s[1], gives, scopes)


def check(program):
    """(what's wrong, the types of the functions, what each print prints)"""
    functions, main = program
    checker = Checker(functions)
    for name, (inputs, body) in functions.items():
        types, gives = checker.types[name]
        checker.block(body, [dict(zip(inputs, types))], gives)
        if gives != "nothing" and not always(body):
            checker.bad(f"not every way through {name} ends in a return")
    checker.block(main, [], None)
    for checker.line, t in checker.simple:
        if isinstance(real(t), Gap):
            same(t, "int")
        elif real(t) not in ("int", "bool"):
            checker.bad(f"only numbers and truth values go here, not {shown(t)}")
    prints = {key: real(t) for key, t in checker.prints.items()}
    return sorted(checker.mistakes), checker.types, prints


def mistakes(text):
    return check(tree(text))[0]
