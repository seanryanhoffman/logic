"""Does what the tree of a Sprig program says."""
from sprig_tree import tree
from sprig_words import Mistake


def wrap(n):
    """What's left of a number in sixteen bits."""
    return (n + 32768) % 65536 - 32768


class Scope:
    """The names of a block, and the scope around it."""

    def __init__(self, up=None):
        self.names, self.up = {}, up

    def home(self, name):
        """The names among which this one is found."""
        scope = self
        while name not in scope.names:
            scope = scope.up
        return scope.names


class Back(Exception):
    """A function returns."""

    def __init__(self, value):
        self.value = value


SIGNS = {
    "+": lambda a, b: wrap(a + b), "-": lambda a, b: wrap(a - b),
    "*": lambda a, b: wrap(a * b), "/": lambda a, b: wrap(a // b),
    "%": lambda a, b: a % b, "==": lambda a, b: a == b,
    "!=": lambda a, b: a != b, "<": lambda a, b: a < b,
    "<=": lambda a, b: a <= b, ">": lambda a, b: a > b,
    ">=": lambda a, b: a >= b,
}


def printed(v):
    return ("true" if v else "false") if isinstance(v, bool) else str(v)


class Walker:
    def __init__(self, functions):
        self.functions = functions
        self.out = ""
        self.line = 0

    def stop(self, says):
        raise Mistake(self.line, says)

    def value(self, t, scope):
        kind = t[0]
        if kind in ("num", "bool"):
            return t[1]
        if kind == "text":
            return [ord(c) for c in t[1]]
        if kind == "name":
            return scope.home(t[1])[t[1]]
        if kind == "list":
            return [self.value(x, scope) for x in t[1]]
        if kind == "neg":
            return wrap(-self.value(t[1], scope))
        if kind == "not":
            return not self.value(t[1], scope)
        if kind == "and":
            return self.value(t[1], scope) and self.value(t[2], scope)
        if kind == "or":
            return self.value(t[1], scope) or self.value(t[2], scope)
        if kind == "call":
            return self.call(t[1], [self.value(x, scope) for x in t[2]])
        a, b = self.value(t[1], scope), self.value(t[2], scope)
        if kind == "at":
            return a[self.place(a, b)]
        if kind in ("/", "%") and b == 0:
            self.stop("this divides by nought")
        return SIGNS[kind](a, b)

    def place(self, xs, i):
        if not 0 <= i < len(xs):
            self.stop(f"there's no place {i} in a list of {len(xs)}")
        return i

    def call(self, name, inputs):
        if name == "print":
            self.out += printed(inputs[0]) + "\n"
        elif name == "write":
            self.out += "".join(chr(c) for c in inputs[0])
        elif name == "len":
            return len(inputs[0])
        elif name == "list":
            if inputs[0] < 0:
                self.stop("a list can't have fewer than no places")
            return [inputs[1]] * inputs[0]
        elif name in self.functions:
            names, body = self.functions[name]
            scope, line = Scope(), self.line
            scope.names.update(zip(names, inputs))
            try:
                self.block(body, scope)
            except Back as back:
                return back.value
            finally:
                self.line = line

    def block(self, body, scope):
        inside = Scope(scope)
        for s in body:
            self.do(s, inside)

    def do(self, s, scope):
        kind, self.line = s[0], s[-1]
        if kind == "let":
            scope.names[s[1]] = self.value(s[2], scope)
        elif kind == "set":
            new = self.value(s[2], scope)
            scope.home(s[1])[s[1]] = new
        elif kind == "put":
            xs, i, new = (self.value(x, scope) for x in s[1:4])
            xs[self.place(xs, i)] = new
        elif kind == "if":
            self.block(s[2] if self.value(s[1], scope) else s[3], scope)
        elif kind == "while":
            while self.value(s[1], scope):
                self.block(s[2], scope)
        elif kind == "block":
            self.block(s[1], scope)
        elif kind == "return":
            raise Back(self.value(s[1], scope) if s[1] else None)
        else:
            self.value(s[1], scope)


def run(text):
    """What a program prints."""
    functions, main = tree(text)
    walker = Walker(functions)
    walker.block(main, None)
    return walker.out
