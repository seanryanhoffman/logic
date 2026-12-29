"""Twig, the computer of Course 8. It reads its instructions as text, so
nothing is packed into numbers first, but it does the same."""
import re

LABEL = re.compile(r"^\s*(\w+):")


def assemble(text):
    """Instructions as tuples: the name, then registers and numbers as numbers."""
    lines, labels = [], {}
    for line in text.splitlines():
        line = line.split("#")[0]
        while m := LABEL.match(line):
            labels[m[1]] = len(lines)
            line = line[m.end():]
        if line.strip():
            lines.append(line)
    return [instruction(line, n, labels) for n, line in enumerate(lines)]


def instruction(line, n, labels):
    name, *rest = re.sub(r"[\[\],+]", " ", line).replace("- ", "-").split()
    out = []
    for x in rest:
        if re.fullmatch(r"r[0-7]", x):
            out.append(int(x[1]))
        elif x[0] in "<>":
            to = labels[x[1:]]
            out.append(to & 255 if x[0] == "<" else to >> 8)
        elif x in labels:
            out.append(labels[x])
        elif name in ("jz", "jnz"):
            out.append(n + int(x))
        else:
            out.append(int(x))
    if name in ("load", "store") and len(out) == 2:
        out.append(0)
    return (name, *out)


def signed(n):
    return n - 65536 if n > 32767 else n


class Twig:
    def __init__(self, text):
        self.code = assemble(text)
        self.r = [0] * 8
        self.memory = {}
        self.at = self.steps = 0
        self.out = ""

    def run(self, most=1_000_000):
        r, memory, code = self.r, self.memory, self.code
        at = steps = 0
        while at < len(code) and steps < most:
            name, d, *x = code[at]
            steps += 1
            to = at + 1
            if name == "add":
                r[d] = r[x[0]] + r[x[1]] & 65535
            elif name == "addi":
                r[d] = r[x[0]] + x[1] & 65535
            elif name == "load":
                r[d] = memory.get(r[x[0]] + x[1] & 65535, 0)
            elif name == "store":
                place = r[x[0]] + x[1] & 65535
                if place == 65534:
                    self.out += chr(r[d])
                else:
                    memory[place] = r[d]
            elif name == "set":
                r[d] = x[0] & 65535
            elif name == "high":
                r[d] = x[0] << 8 | r[d] & 255
            elif name == "copy":
                r[d] = r[x[0]]
            elif name == "sub":
                r[d] = r[x[0]] - r[x[1]] & 65535
            elif name == "less":
                r[d] = int(signed(r[x[0]]) < signed(r[x[1]]))
            elif name == "jz":
                to = x[0] if r[d] == 0 else to
            elif name == "jnz":
                to = x[0] if r[d] != 0 else to
            elif name == "jump":
                back = to
                to = r[x[0] if x else d]
                if x:
                    r[d] = back
            elif name == "xor":
                r[d] = r[x[0]] ^ r[x[1]]
            elif name == "and":
                r[d] = r[x[0]] & r[x[1]]
            elif name == "or":
                r[d] = r[x[0]] | r[x[1]]
            elif name == "right":
                r[d] = r[x[0]] >> 1
            r[0] = 0
            if to == at:
                break
            at = to
        self.at, self.steps = at, steps
        return self


def run(text):
    """What a program prints."""
    return Twig(text).run().out
