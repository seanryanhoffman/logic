"""Translates Stem's instructions for Twig, the computer of Course 8.

r6 is the first free place of the stack, r5 the place of the first slot,
r7 the way back; r1 to r4 are for working things out. twig_parts.py has
the routines that every program can bring along, such as `mul`.
"""
from stem_code import stem
from twig_parts import PARTS


class Writer:
    def __init__(self):
        self.lines = []
        self.parts = set()
        self.near = 0

    def put(self, *lines):
        self.lines += lines

    def label(self, name):
        self.lines.append(f"{name}:")

    # Small helpers

    def number(self, r, n):
        """A number into a register. `set` takes only -256 to 255."""
        if -256 <= n <= 255:
            self.put(f"set {r}, {n}")
        else:
            self.put(f"set {r}, {n & 255}", f"high {r}, {n >> 8 & 255}")

    def push(self, r):
        self.put(f"store {r}, [r6]", "addi r6, r6, 1")

    def pop(self, *registers):
        for r in registers:
            self.put("addi r6, r6, -1", f"load {r}, [r6]")

    def add(self, a, b, n):
        """a = b + n, for any n. It may use r1."""
        if -32 <= n <= 31:
            self.put(f"addi {a}, {b}, {n}")
        else:
            self.number("r1", n)
            self.put(f"add {a}, {b}, r1")

    def memory(self, what, r, base, n, spare="r2"):
        """Loads or stores at [base + n], for any n from 0 on."""
        if n <= 31:
            self.put(f"{what} {r}, [{base} + {n}]")
        else:
            self.number(spare, n)
            self.put(f"add {spare}, {spare}, {base}", f"{what} {r}, [{spare}]")

    def go(self, name, spare):
        self.put(f"set {spare}, <{name}", f"high {spare}, >{name}", f"jump r7, {spare}")

    def part(self, name, spare="r3"):
        """Calls a routine, and notes that the program has to bring it along."""
        self.need(name)
        self.go(name, spare)

    def need(self, name):
        if name not in self.parts:
            self.parts.add(name)
            for other in PARTS[name][0]:
                self.need(other)

    def yes(self, r):
        """1 into r1 if this register is nought, otherwise 0."""
        self.near += 1
        self.put("set r1, 1", f"jz {r}, yes{self.near}", "set r1, 0", f"yes{self.near}:")

    # One instruction of Stem

    def instruction(self, name, *rest):
        if name == "fn":
            self.begin(*rest)
        elif name == "label":
            self.label(rest[0])
        elif name == "push":
            self.number("r1", rest[0])
            self.push("r1")
        elif name == "pop":
            self.put("addi r6, r6, -1")
        elif name == "dup":
            self.put("load r1, [r6 - 1]")
            self.push("r1")
        elif name == "swap":
            self.pop("r2", "r1")
            self.push("r2")
            self.push("r1")
        elif name == "get":
            self.memory("load", "r1", "r5", rest[0])
            self.push("r1")
        elif name == "set":
            self.pop("r1")
            self.memory("store", "r1", "r5", rest[0])
        elif name in ("add", "sub", "less"):
            self.pop("r2", "r1")
            self.put(f"{name} r1, r1, r2")
            self.push("r1")
        elif name in ("mul", "div", "rem"):
            self.pop("r2", "r1")
            self.part("mul" if name == "mul" else "div")
            self.push("r2" if name == "rem" else "r1")
        elif name == "same":
            self.pop("r2", "r1")
            self.put("xor r2, r1, r2")
            self.yes("r2")
            self.push("r1")
        elif name == "not":
            self.pop("r2")
            self.yes("r2")
            self.push("r1")
        elif name == "jump":
            self.put(f"jz r0, {rest[0]}")
        elif name == "unless":
            self.pop("r1")
            self.put(f"jz r1, {rest[0]}")
        elif name == "call":
            self.go(f"f_{rest[0]}", "r1")
        elif name == "ret":
            self.back()
        elif name == "stop":
            self.put("jz r0, 0")
        elif name == "make":
            self.number("r1", rest[0])
            self.part("make")
            self.push("r1")
        elif name in ("list", "at"):
            self.pop("r2", "r1")
            self.part(name)
            self.push("r1")
        elif name == "put":
            self.pop("r3", "r2", "r1")
            self.part("put", "r4")
        elif name == "len":
            self.pop("r1")
            self.put("load r1, [r1]")
            self.push("r1")
        elif name in ("print", "truth", "write"):
            self.pop("r1")
            self.part(name)
        elif name in ("dot", "undot"):
            self.pop("r2", "r1")
            self.part(name)
        elif name == "key":
            self.put("load r1, [r0 - 1]")
            self.push("r1")

    # Functions

    def begin(self, name, inputs, slots):
        self.inputs, self.slots = inputs, slots
        if name == "main":
            self.label("main")
            self.put("copy r5, r6")
            self.add("r6", "r6", slots)
            return
        self.need("bad_deep")
        self.label(f"f_{name}")
        self.put("load r1, [r0 + 8]", "less r1, r1, r6", "jnz r1, bad_deep")
        self.memory("store", "r7", "r6", slots, "r1")
        self.memory("store", "r5", "r6", slots + 1, "r1")
        self.add("r5", "r6", -inputs)
        self.add("r6", "r6", slots + 2)

    def back(self):
        after = self.inputs + self.slots
        self.pop("r1")
        self.memory("load", "r7", "r5", after)
        self.put("copy r6, r5")
        self.memory("load", "r5", "r6", after + 1)
        self.push("r1")
        self.put("jump r7")

    # The whole program

    def program(self, code):
        for r, n, place in [("r1", 256, 1), ("r1", 20000, 7), ("r1", 64700, 8)]:
            self.number(r, n)
            self.put(f"store {r}, [r0 + {place}]")
        self.number("r6", 32768)
        for i in code:
            self.instruction(*i)
        for name, (_, lines) in PARTS.items():
            if name in self.parts:
                self.put(*lines.strip().splitlines())
        return far(self.lines)


def far(lines):
    """`jz` and `jnz` reach 255 instructions. Longer jumps go through r7."""
    count = 0
    while True:
        lines = [x for line in lines for x in separate(line)]
        where, n = {}, 0
        for line in lines:
            if line.endswith(":"):
                where[line[:-1]] = n
            else:
                n += 1
        out, n = [], 0
        for line in lines:
            if line.endswith(":"):
                out.append(line)
                continue
            name, *rest = line.replace(",", " ").split()
            to = rest[-1] if rest else ""
            if name in ("jz", "jnz") and to in where and abs(where[to] - n) > 240:
                count += 1
                if name + rest[0] != "jzr0":
                    turned = "jnz" if name == "jz" else "jz"
                    out.append(f"{turned} {rest[0]}, near{count}")
                out += [f"set r7, <{to}", f"high r7, >{to}", "jump r7", f"near{count}:"]
            else:
                out.append(line)
            n += 1
        if out == lines:
            return lines
        lines = out


def separate(line):
    """A label gets a line of its own."""
    line = line.strip()
    if ":" in line and not line.endswith(":"):
        name, rest = line.split(":")
        return [f"{name}:", rest.strip()]
    return [line]


def to_twig(code):
    return "\n".join(Writer().program(code))


def twig(text):
    """A whole Sprig program, for Twig."""
    return to_twig(stem(text))
