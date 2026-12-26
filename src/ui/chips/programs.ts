/** Programs for Twig to start from in the Lab. tests/twig.test.ts runs them. */
export const PROGRAMS: { name: string; text: string }[] = [
  {
    name: 'Hello', text: `# Writes a word, one character at a time.
  set r1, 'h'
  store r1, [-2]
  set r1, 'i'
  store r1, [-2]
  set r1, '!'
  store r1, [-2]`,
  },
  {
    name: 'Times', text: `# 12 times 13, by adding. The answer goes to r3.
  set r1, 12
  set r2, 13
again:
  jz r2, done
  add r3, r3, r1
  addi r2, r2, -1
  jz r0, again
done:`,
  },
  {
    name: 'A picture', text: `# Every row of the screen is one word: a 1 is a lit dot.
  set r2, -32
  set r1, 0b11100000
  high r1, 0b00000111
  store r1, [r2 + 3]
  set r1, 0b00010000
  high r1, 0b00001000
  store r1, [r2 + 4]
  set r1, 0b01001000
  high r1, 0b00010010
  store r1, [r2 + 5]
  set r1, 0b00001000
  high r1, 0b00010000
  store r1, [r2 + 6]
  set r1, 0b01001000
  high r1, 0b00010010
  store r1, [r2 + 7]
  set r1, 0b11001000
  high r1, 0b00010011
  store r1, [r2 + 8]
  set r1, 0b00010000
  high r1, 0b00001000
  store r1, [r2 + 9]
  set r1, 0b11100000
  high r1, 0b00000111
  store r1, [r2 + 10]`,
  },
  {
    name: 'Catch', text: `# A game: hold the left or right arrow to move the bat.
# It writes * for a drop you catch, and . for one you miss.
  set r1, 0b10000000   # the bat, three dots wide
  high r1, 0b00000011
  set r4, 77           # where the dice begin
new:
  set r2, 1            # shake the dice
  and r5, r4, r2
  right r4, r4
  jz r5, pick
  set r6, 0
  high r6, 0xB4
  xor r4, r4, r6
pick:
  set r6, 15           # a number from 0 to 15 ...
  and r5, r4, r6
  set r2, 1
move:                  # ... says how far left the drop is
  jz r5, fall
  add r2, r2, r2
  addi r5, r5, -1
  jz r0, move
fall:
  set r3, -32          # the top row
row:
  store r2, [r3]
  store r1, [-17]
  set r7, 0            # wait a little
  high r7, 6
wait:
  addi r7, r7, -1
  jnz r7, wait
  load r5, [-1]        # which key is down?
  addi r6, r5, -27
  jnz r6, notleft
  less r7, r1, r0      # at the left edge already?
  jnz r7, notleft
  add r1, r1, r1
notleft:
  addi r6, r5, -26
  jnz r6, notright
  set r7, 1            # at the right edge already?
  and r7, r1, r7
  jnz r7, notright
  right r1, r1
notright:
  store r0, [r3]
  addi r3, r3, 1
  addi r6, r3, 17      # is this the bottom row?
  jnz r6, row
  and r6, r1, r2
  jz r6, miss
  set r6, '*'
  store r6, [-2]
  jz r0, new
miss:
  set r6, '.'
  store r6, [-2]
  jz r0, new`,
  },
];
