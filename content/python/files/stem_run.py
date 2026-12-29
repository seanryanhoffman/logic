"""Stem, a machine that works with a stack."""
from sprig_run import SIGNS

NAMES = {"add": "+", "sub": "-", "mul": "*", "div": "/", "rem": "%",
         "less": "<", "same": "=="}


class Stem:
    def __init__(self, code):
        self.code = code
        self.where = {(i[0], i[1]): n for n, i in enumerate(code)
                      if i[0] in ("fn", "label")}
        self.stack = []
        self.slots = [0] * (code[0][3] if code[0][0] == "fn" else 8)
        self.calls = []      # what to go on with after each function
        self.at = 0          # which instruction is next
        self.steps = 0
        self.out = ""

    def run(self):
        while self.at < len(self.code):
            name, *rest = self.code[self.at]
            self.at += 1
            if name == "stop":
                break
            self.steps += name not in ("fn", "label")
            if name in NAMES:
                b, a = self.stack.pop(), self.stack.pop()
                self.stack.append(int(SIGNS[NAMES[name]](a, b)))
            else:
                getattr(self, "do_" + name)(*rest)
        return self

    def do_fn(self, *_): pass
    def do_label(self, *_): pass
    def do_push(self, n): self.stack.append(n)
    def do_pop(self): self.stack.pop()
    def do_dup(self): self.stack.append(self.stack[-1])
    def do_get(self, n): self.stack.append(self.slots[n])
    def do_set(self, n): self.slots[n] = self.stack.pop()
    def do_not(self): self.stack.append(int(self.stack.pop() == 0))
    def do_jump(self, to): self.at = self.where["label", to]
    def do_print(self): self.out += f"{self.stack.pop()}\n"
    def do_truth(self): self.out += "true\n" if self.stack.pop() else "false\n"
    def do_len(self): self.stack.append(len(self.stack.pop()))
    def do_key(self): self.stack.append(0)

    def do_swap(self):
        self.stack[-2:] = [self.stack[-1], self.stack[-2]]

    def do_unless(self, to):
        if self.stack.pop() == 0:
            self.at = self.where["label", to]

    def take(self, n):
        """The n things on top, taken from the stack."""
        start = len(self.stack) - n
        things = self.stack[start:]
        del self.stack[start:]
        return things

    def do_call(self, name):
        start = self.where["fn", name]
        _, _, inputs, more = self.code[start]
        self.calls.append((self.at, self.slots))
        self.slots = self.take(inputs) + [0] * more
        self.at = start + 1

    def do_ret(self):
        self.at, self.slots = self.calls.pop()

    def do_make(self, n): self.stack.append(self.take(n))

    def do_list(self):
        n, v = self.take(2)
        self.stack.append([v] * n)

    def do_at(self):
        xs, i = self.take(2)
        if not 0 <= i < len(xs):
            raise IndexError(f"there's no place {i} in a list of {len(xs)}")
        self.stack.append(xs[i])

    def do_put(self):
        xs, i, v = self.take(3)
        if not 0 <= i < len(xs):
            raise IndexError(f"there's no place {i} in a list of {len(xs)}")
        xs[i] = v

    def do_write(self): self.out += "".join(map(chr, self.stack.pop()))
    def do_dot(self): self.take(2)
    def do_undot(self): self.take(2)


def run(code):
    """What the instructions print."""
    return Stem(code).run().out
