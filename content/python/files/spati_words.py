"""Cuts a program in Spati into words. Spati is Sprig in Lojban words.

A word is a tuple (kind, text, line). Digits in a row make one number, letters
in a row one name: `pano` is ("num", "10") and `fy by` is ("name", "fyby").
What stands between `lu` and `li'u` is one text. Everything else is a "key".
"""
import re

from sprig_words import Mistake, Words

DIGITS = {"no": "0", "pa": "1", "re": "2", "ci": "3", "vo": "4", "mu": "5",
          "xa": "6", "ze": "7", "bi": "8", "so": "9", "dau": "10"}
KEYS = set("""i ni'o li lo'o goi cu binxo danfu ko ciska vimcu lu li'u lo mokca
    be be'o ce'o va'o ca'o nai ku nu kei zo'u tu'e tu'u na zmadu mleca du ge ga
    gi su'i vu'u pi'i fe'i na'u ve dilcu te'u bi'e vei ve'o va'a ni'u ma'o boi
    ku'e pe'o mo'e batke""".split())
LETTER = re.compile(r"[bcdfgjklmnprstvxz]y|[aeiouy]bu|y'y")


def known(word):
    return word in KEYS or word in DIGITS or LETTER.fullmatch(word) is not None


def apart(word):
    """Short words may be written together: `lonu` is `lo nu`."""
    if not word:
        return []
    for n in range(5, 0, -1):
        if known(word[:n]):
            rest = apart(word[n:])
            if rest is not None:
                return [word[:n]] + rest
    return None


def words(text):
    out, quote, start = [], None, 0
    joins = False                       # does the next piece belong to the last word?
    for m in re.finditer(r"[^\s.]+", text):
        line = text.count("\n", 0, m.start()) + 1
        word = m[0].lower().replace("’", "'")
        if quote is not None:
            if word != "li'u":
                continue
            out.append(("text", " ".join(text[quote:m.start()].split()), start))
            quote = None
        for part in apart(word) or [word]:
            last = out[-1] if joins else None
            joins = part != "dau"
            if part in DIGITS and joins and last and last[0] in ("num", "name"):
                more = DIGITS[part] if last[0] == "num" else part
                out[-1] = (last[0], last[1] + more, last[2])
            elif part in DIGITS:
                out.append(("num", DIGITS[part], line))
            elif LETTER.fullmatch(part) and last and last[0] == "name":
                out[-1] = ("name", last[1] + part.replace("'", "h"), last[2])
            elif LETTER.fullmatch(part):
                out.append(("name", part.replace("'", "h"), line))
            elif part in KEYS:
                out.append(("key", part, line))
            else:
                raise Mistake(line, f"Spati doesn't know the word {part}")
        if word == "lu":
            quote, start = m.end(), line
    if quote is not None:
        raise Mistake(start, "this lu is never closed with li'u")
    out.append(("end", "", text.count("\n") + 1))
    return out


class SpatiWords(Words):
    """The words of a program in Spati, and which one is next."""

    def __init__(self, text):
        self.words = words(text)
        self.i = 0

    def may(self, *texts):
        """Takes the next word if it's one of these. Many closing words can be left out."""
        if any(self.sees(t) for t in texts):
            self.take()
