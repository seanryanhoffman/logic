"""Cuts a Sprig program into words. Each is a tuple (kind, text, line).

The kinds are "num", "name", "key" (a word that means something in Sprig),
"text", "sign" and, once, at the end, "end".
"""
import re

KEYS = {"let", "fn", "if", "else", "while", "for", "in", "return",
        "true", "false", "and", "or", "not"}

WORD = re.compile(r"""
    (?P<blank> \s+ | //.* )
  | (?P<num>   \d+ )
  | (?P<name>  [A-Za-z_]\w* )
  | "(?P<text> [^"\n]* )"
  | '(?P<char> . )'
  | (?P<sign>  == | != | <= | >= | \.\. | [-+*/%<>=()\[\]{},;] )
""", re.VERBOSE)


class Mistake(Exception):
    """Something is wrong with a Sprig program, in this line."""

    def __init__(self, line, says):
        super().__init__(f"line {line}: {says}")
        self.line, self.says = line, says


def words(text):
    out, at, line = [], 0, 1
    while at < len(text):
        m = WORD.match(text, at)
        if not m:
            raise Mistake(line, f"{text[at]} means nothing in Sprig")
        kind, found = m.lastgroup, m[m.lastgroup]
        if kind == "num" and int(found) > 32767:
            raise Mistake(line, f"{found} is too big")
        if kind == "name" and found in KEYS:
            kind = "key"
        if kind == "char":
            kind, found = "num", str(ord(found))
        if kind != "blank":
            out.append((kind, found, line))
        line += m[0].count("\n")
        at = m.end()
    out.append(("end", "", line))
    return out


class Words:
    """The words of a program, and which one is next."""

    def __init__(self, text):
        self.words = words(text)
        self.i = 0

    @property
    def kind(self):
        return self.words[self.i][0]

    @property
    def text(self):
        return self.words[self.i][1]

    @property
    def line(self):
        return self.words[self.i][2]

    def sees(self, text):
        return self.kind in ("sign", "key") and self.text == text

    def take(self):
        word = self.words[self.i]
        if word[0] != "end":
            self.i += 1
        return word

    def want(self, text):
        if not self.sees(text):
            line = self.words[max(self.i - 1, 0)][2]
            raise Mistake(line, f"{text} is missing before {self.shown()}")
        return self.take()

    def name(self):
        if self.kind != "name":
            raise Mistake(self.line, f"a name should stand here, not {self.shown()}")
        return self.take()[1]

    def shown(self):
        return "the end" if self.kind == "end" else self.text
