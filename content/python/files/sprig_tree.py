"""Turns the words of a Sprig program into a tree of tuples.

Values:      ("num", 7)  ("bool", True)  ("text", "hi")  ("name", "x")
             ("list", [a, b])  ("at", list, place)  ("call", "f", [a, b])
             ("neg", a)  ("not", a)  ("+", a, b), and so on for each sign
Statements:  ("let", "x", value, line)      ("set", "x", value, line)
             ("put", list, place, value, line)
             ("if", value, yes, no, line)   ("while", value, body, line)
             ("return", value or None, line)
             ("do", value, line)            ("block", body, line)
A program:   (functions, main), where functions is a dictionary from a name
             to (inputs, body).
"""
from sprig_words import Mistake, Words

STRENGTH = {"or": 1, "and": 2, "==": 4, "!=": 4, "<": 4, "<=": 4, ">": 4,
            ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6, "%": 6}
NOT, MINUS = 3, 7
BEGINS = {"let", "fn", "if", "while", "for", "return"}


class Reader(Words):
    def __init__(self, text):
        super().__init__(text)
        self.mistakes = []

    # Values

    def value(self, least=0):
        left = self.first()
        while True:
            if self.sees("["):
                self.take()
                place = self.value()
                self.want("]")
                left = ("at", left, place)
                continue
            sign = self.text if self.kind in ("sign", "key") else ""
            strength = STRENGTH.get(sign, -1)
            if strength < least:
                return left
            self.take()
            left = (sign, left, self.value(strength + 1))
            if strength == 4 and STRENGTH.get(self.text) == 4:
                raise Mistake(self.line, "comparisons can't stand in a row")

    def first(self):
        kind, text, line = self.take()
        if kind == "num":
            return ("num", int(text))
        if kind == "text":
            return ("text", text)
        if kind == "name":
            if self.sees("("):
                self.take()
                return ("call", text, self.row(")"))
            return ("name", text)
        if text in ("true", "false"):
            return ("bool", text == "true")
        if text == "(":
            inside = self.value()
            self.want(")")
            return inside
        if text == "[":
            return ("list", self.row("]"))
        if text == "-":
            return ("neg", self.value(MINUS))
        if text == "not":
            return ("not", self.value(NOT))
        raise Mistake(line, f"a value should stand here, not {text or 'the end'}")

    def row(self, end):
        out = []
        while not self.sees(end):
            out.append(self.value())
            if not self.sees(end):
                self.want(",")
                if self.sees(end):
                    raise Mistake(self.line, "a value should stand after the comma")
        self.take()
        return out

    # Statements

    def block(self):
        self.want("{")
        out = []
        while not self.sees("}"):
            if self.kind == "end":
                raise Mistake(self.line, "a } is missing")
            self.carefully(lambda: out.append(self.statement()))
        self.take()
        return out

    def statement(self):
        line = self.line
        if self.sees("let"):
            self.take()
            name = self.name()
            self.want("=")
            value = self.value()
            self.want(";")
            return ("let", name, value, line)
        if self.sees("if"):
            return self.choice()
        if self.sees("while"):
            self.take()
            condition = self.value()
            return ("while", condition, self.block(), line)
        if self.sees("for"):
            return self.loop()
        if self.sees("return"):
            self.take()
            value = None if self.sees(";") else self.value()
            self.want(";")
            return ("return", value, line)
        if self.sees("{"):
            return ("block", self.block(), line)
        left = self.value()
        if self.sees("="):
            self.take()
            value = self.value()
            self.want(";")
            if left[0] == "name":
                return ("set", left[1], value, line)
            if left[0] == "at":
                return ("put", left[1], left[2], value, line)
            raise Mistake(line, "only a name or a place in a list can get a new value")
        self.want(";")
        if left[0] != "call":
            raise Mistake(line, "nothing is done with this value")
        return ("do", left, line)

    def choice(self):
        line = self.take()[2]
        condition = self.value()
        yes, no = self.block(), []
        if self.sees("else"):
            self.take()
            no = [self.choice()] if self.sees("if") else self.block()
        return ("if", condition, yes, no, line)

    def loop(self):
        """for i in a..b { … } is only another way to write a while loop."""
        line = self.take()[2]
        i = self.name()
        self.want("in")
        start = self.value(5)
        self.want("..")
        end = self.value(5)
        body = self.block()
        last = i + " end"
        return ("block", [
            ("let", i, start, line),
            ("let", last, end, line),
            ("while", ("<", ("name", i), ("name", last)), [
                ("block", body, line),
                ("set", i, ("+", ("name", i), ("num", 1)), line)], line)], line)

    def function(self):
        self.take()
        name = self.name()
        self.want("(")
        inputs = []
        while not self.sees(")"):
            inputs.append(self.name())
            if not self.sees(")"):
                self.want(",")
        self.take()
        return name, (inputs, self.block())

    # After a mistake

    def carefully(self, work):
        """Does the work. After a mistake it goes on where something new begins."""
        start = self.i
        try:
            work()
        except Mistake as m:
            self.mistakes.append(m)
            if self.i == start:
                self.take()
            deep = 0
            while self.kind != "end":
                if deep == 0 and (self.sees("}") or self.text in BEGINS):
                    return
                text = self.take()[1]
                deep += (text == "{") - (text == "}")
                if deep == 0 and text in (";", "}"):
                    return

    def program(self):
        functions, main = {}, []

        def one():
            if self.sees("fn"):
                line = self.line
                name, rest = self.function()
                if name in functions:
                    raise Mistake(line, f"there are two functions called {name}")
                functions[name] = rest
            elif self.sees("}"):
                raise Mistake(self.line, "this } closes nothing")
            else:
                main.append(self.statement())
        while self.kind != "end":
            self.carefully(one)
        return functions, main


def tree(text):
    """The tree of a program. The first mistake stops it."""
    reader = Reader(text)
    program = reader.program()
    if reader.mistakes:
        raise reader.mistakes[0]
    return program


def value(text):
    """The tree of one expression."""
    reader = Reader(text)
    found = reader.value()
    if reader.kind != "end":
        raise Mistake(reader.line, f"what's the {reader.shown()} there?")
    return found
