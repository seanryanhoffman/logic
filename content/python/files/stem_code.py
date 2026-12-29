"""Translates the tree of a Sprig program for Stem, the machine with a stack.

An instruction is a tuple: ("push", 7), ("get", 0), ("add",), ("jump", "end1"),
("label", "end1"), and ("fn", name, inputs, further slots) where a function begins.
"""
from sprig_tree import tree
from sprig_types import check
from sprig_words import Mistake

SIGNS = {"+": ["add"], "-": ["sub"], "*": ["mul"], "/": ["div"], "%": ["rem"],
         "==": ["same"], "!=": ["same", "not"], "<": ["less"], ">=": ["less", "not"],
         ">": ["swap", "less"], "<=": ["swap", "less", "not"], "at": ["at"]}
OWN = {"write", "len", "list", "dot", "undot", "key"}
SILENT = {"print", "write", "dot", "undot"}


class Writer:
    def __init__(self, prints):
        self.code = []
        self.prints = prints
        self.labels = 0

    def put(self, *instruction):
        self.code.append(instruction)

    def label(self, what):
        self.labels += 1
        return f"{what}{self.labels}"

    # Values: each leaves one thing on the stack

    def value(self, t):
        kind = t[0]
        if kind in ("num", "bool"):
            self.put("push", int(t[1]))
        elif kind == "text":
            for c in t[1]:
                self.put("push", ord(c))
            self.put("make", len(t[1]))
        elif kind == "name":
            self.put("get", self.slot(t[1]))
        elif kind == "list":
            for x in t[1]:
                self.value(x)
            self.put("make", len(t[1]))
        elif kind == "neg":
            self.put("push", 0)
            self.value(t[1])
            self.put("sub")
        elif kind == "not":
            self.value(t[1])
            self.put("not")
        elif kind in ("and", "or"):
            end = self.label(kind)
            self.value(t[1])
            self.put("dup")
            if kind == "or":
                self.put("not")
            self.put("unless", end)
            self.put("pop")
            self.value(t[2])
            self.put("label", end)
        elif kind == "call":
            self.call(t[1], t[2])
        else:
            self.value(t[1])
            self.value(t[2])
            for name in SIGNS[kind]:
                self.put(name)

    def call(self, name, inputs):
        for x in inputs:
            self.value(x)
        if name == "print":
            self.put("truth" if self.prints[id(inputs)] == "bool" else "print")
        elif name in OWN:
            self.put(name)
        else:
            self.put("call", name)

    # Names: each has a slot of its own

    def slot(self, name):
        for scope in reversed(self.scopes):
            if name in scope:
                return scope[name]

    def function(self, name, inputs, body, end):
        self.scopes = [{x: i for i, x in enumerate(inputs)}]
        self.used = self.most = len(inputs)
        start = len(self.code)
        self.put("fn")
        self.block(body)
        self.code[start] = ("fn", name, len(inputs), self.most - len(inputs))
        self.code += end

    def block(self, body):
        used = self.used
        self.scopes.append({})
        for s in body:
            self.statement(s)
        self.scopes.pop()
        self.used = used

    # Statements: each leaves the stack as it was

    def statement(self, s):
        kind = s[0]
        if kind == "let":
            self.value(s[2])
            self.scopes[-1][s[1]] = self.used
            self.put("set", self.used)
            self.used += 1
            self.most = max(self.most, self.used)
        elif kind == "set":
            self.value(s[2])
            self.put("set", self.slot(s[1]))
        elif kind == "put":
            for x in s[1:4]:
                self.value(x)
            self.put("put")
        elif kind == "if":
            no = self.label("else")
            self.value(s[1])
            self.put("unless", no)
            self.block(s[2])
            if s[3]:
                end = self.label("end")
                self.put("jump", end)
                self.put("label", no)
                self.block(s[3])
                self.put("label", end)
            else:
                self.put("label", no)
        elif kind == "while":
            again, end = self.label("again"), self.label("end")
            self.put("label", again)
            self.value(s[1])
            self.put("unless", end)
            self.block(s[2])
            self.put("jump", again)
            self.put("label", end)
        elif kind == "block":
            self.block(s[1])
        elif kind == "return":
            self.value(s[1] or ("num", 0))
            self.put("ret")
        else:
            self.value(s[1])
            if s[1][1] not in SILENT:
                self.put("pop")


def to_stem(program):
    """The instructions of a program without mistakes."""
    wrong, _, prints = check(program)
    if wrong:
        raise Mistake(*wrong[0])
    functions, main = program
    writer = Writer(prints)
    writer.function("main", [], main, [("stop",)])
    for name, (inputs, body) in functions.items():
        writer.function(name, inputs, body, [("push", 0), ("ret",)])
    return writer.code


def stem(text):
    return to_stem(tree(text))


def written(code):
    """Instructions as text, one in a line."""
    return "\n".join(f"{i[1]}:" if i[0] == "label" else
                     ("" if i[0] == "fn" else "  ") + " ".join(map(str, i))
                     for i in code)


def read(text):
    """Instructions from text. Whole numbers become numbers."""
    code = []
    for line in text.splitlines():
        parts = line.split()
        if len(parts) == 1 and parts[0].endswith(":"):
            code.append(("label", parts[0][:-1]))
        elif parts:
            code.append(tuple(int(p) if p.lstrip("-").isdigit() else p for p in parts))
    return code
