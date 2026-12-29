# AnTT in the browser

AnTT is the proof assistant inside Rattle (github.com/anthropics/rattle, Apache License 2.0). Courses 13 and 15 use it, so this app carries it compiled to WebAssembly: `public/antt/antt.wasm.bin` is the program, `public/antt/lib.json.bin` its libraries `std` and, since Course 15, `native` (the fast numbers and lists that Rattle's contracts use, with the tactics `omega` and `grind`) as `{ path: text }`, both packed with gzip, and `public/antt/LICENSES.txt` the licences.

`build.sh` makes them again from a fixed commit. It needs about an hour and 10 GB, so it isn't part of the check.

What had to change, none of it in the rules of the logic:

- `antt.patch`: WebAssembly has no threads and no process numbers, sizes of a few structs differ with 32-bit addresses, the stack AnTT plans with is smaller, and a smaller build profile was added. Overflow checks stay on, as AnTT's authors ask.
- `shim/`: AnTT asks the operating system for memory through `libc`; this small stand-in takes it from WebAssembly's own memory.
- `web/`: a program that is only AnTT's command line.

The app's side is in `src/antt/`: `wasi.ts` is a small system with files in memory, `buildId.ts` a made-up program file (AnTT reads its own build number from it to name its cache), `engine.ts` runs `antt check` over one file and reads what it says, `worker.ts` keeps it off the page.

Measured on 2026-12-27: it plans with about 720 MB of addresses but touches about 135 MB; the first check of a session, which reads the parts of the library a file uses, takes 1 to 2 seconds on a laptop, later ones a fraction of a second. It has been run in Chrome and in Node, not on an iPhone.
