"""The routines that a compiled program brings along, in Twig's instructions.

Each has the names of those that it needs, and its lines. Inputs are in r1, r2
and r3, the result is in r1. They may use r1 to r4. Memory below 16 is theirs:
the next free place for a list is at 1, how much room is left at 7, and how far
the stack may grow at 8.
"""

PARTS = {
    "mul": ([], """
mul: set r3, 0
mul_again: jz r2, mul_end
 set r4, 1
 and r4, r2, r4
 jz r4, mul_even
 add r3, r3, r1
mul_even: add r1, r1, r1
 right r2, r2
 jz r0, mul_again
mul_end: copy r1, r3
 jump r7
"""),
    "div": (["bad_zero"], """
div: jz r2, bad_zero
 store r5, [r0 + 6]
 less r3, r2, r0
 store r3, [r0 + 9]
 less r4, r1, r0
 xor r3, r3, r4
 store r3, [r0 + 10]
 jz r4, div_a
 sub r1, r0, r1
div_a: less r3, r2, r0
 jz r3, div_b
 sub r2, r0, r2
div_b: set r3, 0
 set r5, 16
div_again: less r4, r1, r0
 add r3, r3, r3
 add r3, r3, r4
 add r1, r1, r1
 sub r4, r3, r2
 less r4, r4, r0
 jnz r4, div_less
 sub r3, r3, r2
 addi r1, r1, 1
div_less: addi r5, r5, -1
 jnz r5, div_again
 load r5, [r0 + 6]
 load r4, [r0 + 10]
 jz r4, div_sign
 sub r1, r0, r1
 jz r3, div_sign
 addi r1, r1, -1
 sub r3, r2, r3
div_sign: load r4, [r0 + 9]
 copy r2, r3
 jz r4, div_end
 sub r2, r0, r2
div_end: jump r7
"""),
    "new": (["bad_room"], """
new: load r3, [r0 + 7]
 sub r3, r3, r1
 addi r3, r3, -1
 less r4, r3, r0
 jnz r4, bad_room
 store r3, [r0 + 7]
 load r3, [r0 + 1]
 add r4, r3, r1
 addi r4, r4, 1
 store r4, [r0 + 1]
 store r1, [r3]
 copy r1, r3
 jump r7
"""),
    "make": (["new"], """
make: store r7, [r0 + 9]
 set r3, <new
 high r3, >new
 jump r7, r3
 load r7, [r0 + 9]
 load r2, [r1]
 add r3, r1, r2
make_again: jz r2, make_end
 addi r6, r6, -1
 load r4, [r6]
 store r4, [r3]
 addi r3, r3, -1
 addi r2, r2, -1
 jz r0, make_again
make_end: jump r7
"""),
    "list": (["new", "bad_size"], """
list: less r3, r1, r0
 jnz r3, bad_size
 store r7, [r0 + 9]
 set r3, <new
 high r3, >new
 jump r7, r3
 load r7, [r0 + 9]
 copy r3, r1
 load r4, [r1]
list_again: jz r4, list_end
 addi r3, r3, 1
 store r2, [r3]
 addi r4, r4, -1
 jz r0, list_again
list_end: jump r7
"""),
    "at": (["bad_place"], """
at: load r3, [r1]
 less r4, r2, r3
 jz r4, bad_place
 less r4, r2, r0
 jnz r4, bad_place
 add r1, r1, r2
 load r1, [r1 + 1]
 jump r7
"""),
    "put": (["bad_place"], """
put: store r3, [r0 + 6]
 load r3, [r1]
 less r4, r2, r3
 jz r4, bad_place
 less r4, r2, r0
 jnz r4, bad_place
 add r1, r1, r2
 load r3, [r0 + 6]
 store r3, [r1 + 1]
 jump r7
"""),
    "print": ([], """
print: store r7, [r0 + 9]
 store r0, [r0 + 10]
 less r2, r1, r0
 jz r2, print_flip
 set r2, 45
 store r2, [r0 - 2]
 jz r0, print_go
print_flip: sub r1, r0, r1
print_go: set r2, 16
 high r2, 39
 set r3, <print_digit
 high r3, >print_digit
 jump r7, r3
 set r2, 232
 high r2, 3
 set r3, <print_digit
 high r3, >print_digit
 jump r7, r3
 set r2, 100
 set r3, <print_digit
 high r3, >print_digit
 jump r7, r3
 set r2, 10
 set r3, <print_digit
 high r3, >print_digit
 jump r7, r3
 set r2, 48
 sub r2, r2, r1
 store r2, [r0 - 2]
 set r2, 10
 store r2, [r0 - 2]
 load r7, [r0 + 9]
 jump r7
print_digit: set r3, 0
print_more: add r4, r1, r2
 less r4, r0, r4
 jnz r4, print_full
 add r1, r1, r2
 addi r3, r3, 1
 jz r0, print_more
print_full: load r4, [r0 + 10]
 or r4, r4, r3
 jz r4, print_skip
 store r4, [r0 + 10]
 set r4, 48
 add r3, r3, r4
 store r3, [r0 - 2]
print_skip: jump r7
"""),
    "truth": ([], """
truth: jz r1, truth_not
 set r1, 116
 store r1, [r0 - 2]
 set r1, 114
 store r1, [r0 - 2]
 set r1, 117
 store r1, [r0 - 2]
 jz r0, truth_end
truth_not: set r1, 102
 store r1, [r0 - 2]
 set r1, 97
 store r1, [r0 - 2]
 set r1, 108
 store r1, [r0 - 2]
 set r1, 115
 store r1, [r0 - 2]
truth_end: set r1, 101
 store r1, [r0 - 2]
 set r1, 10
 store r1, [r0 - 2]
 jump r7
"""),
    "write": ([], """
write: load r2, [r1]
write_again: jz r2, write_end
 addi r1, r1, 1
 load r3, [r1]
 store r3, [r0 - 2]
 addi r2, r2, -1
 jz r0, write_again
write_end: jump r7
"""),
    "dot": ([], """
dot: or r3, r1, r2
 set r4, 15
 less r4, r4, r3
 jnz r4, dot_end
 less r4, r3, r0
 jnz r4, dot_end
 set r3, 0
 high r3, 128
dot_again: jz r1, dot_there
 right r3, r3
 addi r1, r1, -1
 jz r0, dot_again
dot_there: load r4, [r2 - 32]
 or r4, r4, r3
 store r4, [r2 - 32]
dot_end: jump r7
"""),
    "undot": ([], """
undot: or r3, r1, r2
 set r4, 15
 less r4, r4, r3
 jnz r4, undot_end
 less r4, r3, r0
 jnz r4, undot_end
 set r3, 0
 high r3, 128
undot_again: jz r1, undot_there
 right r3, r3
 addi r1, r1, -1
 jz r0, undot_again
undot_there: load r4, [r2 - 32]
 or r4, r4, r3
 xor r4, r4, r3
 store r4, [r2 - 32]
undot_end: jump r7
"""),
    "bad_zero": (["trouble"], """
bad_zero: set r4, 1
 jz r0, trouble
"""),
    "bad_place": (["trouble"], """
bad_place: set r4, 2
 jz r0, trouble
"""),
    "bad_size": (["trouble"], """
bad_size: set r4, 3
 jz r0, trouble
"""),
    "bad_room": (["trouble"], """
bad_room: set r4, 4
 jz r0, trouble
"""),
    "bad_deep": (["trouble"], """
bad_deep: set r4, 5
 jz r0, trouble
"""),
    "trouble": ([], """
trouble: store r4, [r0 + 2]
 store r7, [r0 + 3]
 store r2, [r0 + 4]
 store r3, [r0 + 5]
stand: jz r0, stand
"""),
}
