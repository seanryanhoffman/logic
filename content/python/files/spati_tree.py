"""Turns a program in Spati into the same tree that sprig_tree.py makes.

li mu goi xy                              let x = 5;
xy binxo li xy su'i pa                    x = x + 1;
ko ciska li xy                            print(x);
ko ciska lu coi munje li'u                a text, and the line ends
ko ciska lo mokca be li xy ce'o li ybu    dot(x, y);    with vimcu: undot(x, y);
va'o lo nu li xy zmadu li mu zo'u tu'e .. tu'u   if x > 5 { .. }
  .i va'o nai ku zo'u tu'e .. tu'u        else { .. }
ca'o lo nu .. zo'u tu'e .. tu'u           while .. { .. }
li ma'o fy boi xy boi ybu zo'u tu'e .. tu'u      fn f(x, y) { .. }
li xy danfu                               return x;
"""
from sprig_words import Mistake
from spati_words import SpatiWords

SIGNS = {"su'i": "+", "vu'u": "-", "pi'i": "*"}
KINDS = {"zmadu": (">", "<="), "mleca": ("<", ">="), "du": ("==", "!=")}
STARTS = ("vei", "va'a", "ni'u", "ma'o", "mo'e", "pe'o")


class SpatiReader(SpatiWords):

    # Numbers

    def operand(self):
        return self.kind in ("num", "name") or any(self.sees(s) for s in STARTS)

    def one(self):
        self.may("pe'o")
        kind, text, line = self.take()
        if kind == "num" or text == "ni'u":
            n = int(text if kind == "num" else self.take()[1])
            self.close()
            return ("num", n) if kind == "num" else ("neg", ("num", n))
        if kind == "name":
            self.close()
            return ("name", text)
        if text == "vei":
            inside = self.mekso()
            self.may("ve'o")
            return inside
        if text == "va'a":
            inputs = self.some()
            if len(inputs) > 1:
                raise Mistake(line, "close va'a with ku'e")
            return ("neg", inputs[0])
        if text == "ma'o":
            name = self.name()
            if not self.sees("boi") and not self.sees("te'u"):
                raise Mistake(line, f"boi is missing after the function's name {name}")
            closed = self.take()[1]
            if closed == "boi" and self.text in ("va'a", "ma'o", "pe'o"):
                raise Mistake(line, f"before {self.text} it has to be te'u instead of boi")
            return ("call", name, self.some())
        if text == "mo'e":
            self.want("lo")
            self.want("batke")
            self.may("ku")
            if self.sees("goi"):
                raise Mistake(line, "close the button with te'u before goi")
            self.may("te'u")
            return ("call", "key", [])
        raise Mistake(line, f"a number should stand here, not {text or 'the end'}")

    def close(self):
        """To Lojban ni'u is a digit. It sticks to a letter or number before it."""
        if self.sees("ni'u") or self.kind == "num":
            raise Mistake(self.line, f"boi is missing before {self.text}")
        self.may("boi")

    def some(self):
        out = [self.one()]
        while self.operand():
            out.append(self.one())
        if self.text in SIGNS or self.sees("na'u"):
            # Lojban would take `su'i pa` as one more input.
            raise Mistake(self.line, f"ku'e is missing before {self.text}")
        self.may("ku'e")
        return out

    def sign(self):
        if self.sees("na'u"):
            self.take()
            rest = self.sees("ve")
            self.may("ve")
            self.want("dilcu")
            self.may("te'u")
            return "%" if rest else "/"
        if self.kind == "key" and self.text in SIGNS:
            return SIGNS[self.take()[1]]

    def tight(self):
        left = self.one()
        if self.sees("bi'e"):
            self.take()
            return (self.sign(), left, self.tight())
        return left

    def mekso(self):
        """All signs are equally strong, from left to right."""
        left = self.tight()
        while sign := self.sign():
            left = (sign, left, self.tight())
        return left

    def number(self):
        """`li` and an expression, or a bare name."""
        if self.kind == "name":
            name = ("name", self.take()[1])
            self.may("boi")
            return name
        self.want("li")
        found = self.mekso()
        self.may("lo'o")
        return found

    # Conditions

    def condition(self):
        for word, sign, in (("ge", "and"), ("ga", "or")):
            if self.sees(word):
                self.take()
                left = self.condition()
                self.want("gi")
                return (sign, left, self.condition())
        left = self.number()
        self.may("cu")
        no = self.sees("na")
        self.may("na")
        if self.text not in KINDS:
            raise Mistake(self.line, "zmadu, mleca or du should stand here")
        sign = KINDS[self.take()[1]][no]
        return (sign, left, self.number())

    def when(self):
        """After `va'o` or `ca'o`: `lo nu` and a condition."""
        self.want("lo")
        self.want("nu")
        found = self.condition()
        self.may("kei")
        self.may("ku")
        return found

    # Sentences

    def group(self):
        self.want("zo'u")
        return self.body()

    def body(self):
        self.want("tu'e")
        out = []
        while not self.sees("tu'u"):
            if self.kind == "end":
                raise Mistake(self.line, "a tu'u is missing")
            if not self.fresh():
                out.append(self.sentence())
                self.stop()
        self.take()
        return out

    def fresh(self):
        """Takes the .i or ni'o before a sentence, if there is one."""
        if not self.sees("i") and not self.sees("ni'o"):
            return False
        if self.take()[1] == "ni'o" and self.sees("i"):
            raise Mistake(self.line, "ni'o stands without .i")
        return True

    def stop(self):
        if self.kind != "end" and self.text not in ("i", "ni'o", "tu'u"):
            raise Mistake(self.line, f".i is missing before {self.text}")

    def otherwise(self):
        """Do `.i va'o nai` come next? Then it takes them."""
        ahead = [w[1] for w in self.words[self.i:self.i + 3]]
        if ahead != ["i", "va'o", "nai"]:
            return False
        self.i += 3
        self.may("ku")
        return True

    def point(self):
        for word in ("lo", "mokca", "be"):
            self.want(word)
        x = self.number()
        self.want("ce'o")
        y = self.number()
        self.may("be'o")
        self.may("ku")
        return [x, y]

    def order(self, line):
        """After `ko`."""
        self.take()
        if self.sees("vimcu"):
            self.take()
            return ("do", ("call", "undot", self.point()), line)
        self.want("ciska")
        if self.sees("lo"):
            return ("do", ("call", "dot", self.point()), line)
        if self.sees("lu"):
            self.take()
            text = self.take()[1]
            self.take()
            return ("do", ("call", "write", [("text", text + "\n")]), line)
        return ("do", ("call", "print", [self.number()]), line)

    def sentence(self):
        line = self.line
        if self.sees("ko"):
            return self.order(line)
        if self.sees("va'o"):
            self.take()
            condition, yes = self.when(), self.group()
            return ("if", condition, yes, self.group() if self.otherwise() else [], line)
        if self.sees("ca'o"):
            self.take()
            return ("while", self.when(), self.group(), line)
        if self.sees("tu'e"):
            return ("block", self.body(), line)
        left = self.number()
        if self.sees("goi"):
            self.take()
            return ("let", self.name(), left, line)
        after_cu = self.sees("cu")
        self.may("cu")
        if self.sees("danfu"):
            self.take()
            return ("return", left, line)
        if self.sees("binxo"):
            if left[0] != "name":
                raise Mistake(line, "only a name can get a new value")
            self.take()
            return ("set", left[1], self.number(), line)
        if left[0] != "call" or after_cu:
            raise Mistake(line, "nothing is done with this number")
        return ("do", left, line)

    def program(self):
        functions, main = {}, []
        while self.kind != "end":
            if self.fresh():
                continue
            start = self.i
            if self.sees("li") and self.words[self.i + 1][1] == "ma'o":
                head = self.number()
                if self.sees("zo'u"):
                    functions[head[1]] = ([a[1] for a in head[2]], self.group())
                    self.stop()
                    continue
                self.i = start
            main.append(self.sentence())
            self.stop()
        return functions, main


def spati(text):
    """The tree of a program in Spati."""
    return SpatiReader(text).program()
