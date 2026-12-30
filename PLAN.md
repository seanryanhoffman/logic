# Plan

The approved design is `docs/DESIGN.md` (fourth draft, approved 2026-12-18; see `BRIEF.md` Addendum 8). This file breaks it into milestones. Each milestone ends with `bash scripts/check.sh` passing, screenshots for Sean, and `PROGRESS.md` updated. Anything not in the design needs Sean's OK first.

## MILESTONES

M1, engine skeleton. The installable offline app, the append-only review log, FSRS-7 reviews, the daily session builder (one hour by default, quick review for short gaps, "keep going" blocks), backup export and import that merge rather than replace, the content format with its validator, a short orientation deck so there is something real to review, the check pipeline, and a GitHub Pages deploy workflow.

M2, logic toolkit. The formula parser, the symbol keyboard, the truth-table checker, the model checker for translations and counter-models, and the proof checker for truth-functional and first-order logic, each with its test suite.

M3, Course 1 part 1. Units 1 to 4 of the approved first-order logic syllabus. Sean can start studying here.

M4, sync and progress. Supabase sign-in by emailed link, sync of the review log, and the progress page with projected finish dates.

M5, side lane part 1 and the sandbox. Everyday computer skills, the v86 Linux sandbox with its task checker, and the first command-line lessons.

M6, Course 1 part 2. Units 5 to 8, the capstone proof set, and the first version of the concept map.

M7, Lojban writing. The language-pack format with a made-up test pack, camxes as the Lojban pack's parser, the plain-language parse view, the glosser, and the known-good and known-bad sentence suite.

M8, Lojban part 1. Sounds lessons, the audio pipeline, record-and-compare and shadowing, the first half of the lessons, vocabulary and place-structure cards. Side lane part 2: the rest of the command line and the WSL lesson.

M9, Lojban part 2. The rest of la karda's coverage, reading and listening with tap-to-gloss, "think in it" and timed drills, the Claude copy-and-paste bridge, Sean's README, and the list of what isn't done. This completes BRIEF.md's v1 done list.

M10 onward. One milestone per course, in the design's order, plus side lane part 3 (git) alongside Prolog. Each starts with a syllabus (Claude's choice while Sean has delegated approvals, BRIEF.md Addendum 9) and ends with its capstone. Course 5's milestone adds ProbLog, WebPPL, the Bayesian-network engine and the calibration track. Course 15's milestone builds the Codespace runner and the one-time Rattle build (AnTT runs inside the app since M21, so Course 13 didn't need them). Lojprob (Course 5L) gets its own milestone right after Course 5's: import the lojprob repo's lexicon, corpus, course and grammar from a pinned commit as the second language pack (extending Lojban), build its parser, port its trap checker, and generate its cards (see the design's Lojprob paragraph, decided 2026-12-19 under BRIEF.md Addendum 9).

## M1 DETAILS

*Stack.* TypeScript, React, Vite, `vite-plugin-pwa` for offline use and installing, Dexie over IndexedDB, `ts-fsrs` (FSRS-7 by default). Vitest for unit tests. `playwright-core` drives an already-installed Chromium or Chrome for the browser smoke test, so CI never downloads a browser.

*Data.* The review log is the source of truth: one record per review (id, card id, rating, time, answer duration, device id, scheduler version), never edited or deleted. Card schedules are recomputed by replaying the log through FSRS, so a merge can't lose anything. Settings live in a small separate table.

*Backup.* Export writes the whole log and settings to one JSON file with a format name and version. Import merges by record id (a union), so importing the same file twice, or two devices' files in either order, gives the same result. Tests prove that.

*Content.* Courses, decks and cards live as JSON under `content/`, with stable ids. A validator in `npm run check` rejects duplicate ids, missing fields and unknown card kinds. M1 ships one deck: how to use the app (what the rating buttons mean, why there are no streaks, how to back up).

*Session builder.* Due reviews first, mixed across courses, then new cards up to the daily cap, filling the time budget from measured answer times. Quick review gives due cards only. "Keep going" adds a 25-minute block.

*Check pipeline.* `npm run check` runs the type check, the unit tests, the content validator, the production build and a browser smoke test of the main screens on the built app.

*Deploy.* A new workflow (not the locked `check.yml`) builds and publishes to GitHub Pages on pushes to main. Going live needs two things from Sean: an OK to merge the work into main, and Pages turned on in the repo settings if the session can't turn it on.

## M2 DETAILS

*Notation.* forall x: Calgary throughout: sentence letters and predicates are capitals, names a to r, variables s to z, digits as subscripts, `F(a, b)` or the older `Fab`. Outer brackets may be dropped, square brackets count as round ones, and only chains of ∧ or of ∨ may drop inner brackets. ASCII shortcuts (`~ & | -> <-> # \A \E`) turn into symbols as you type.

*Checkers.* Truth tables in the book's row order with a column under each connective, graded cell by cell. TFL validity, equivalence and consistency exactly by truth table. FOL by exhaustive search of small models within a budget, then random larger ones, reported as a counter-model or as evidence (never as proof). The proof checker follows the book's appendix C: every basic and derived rule, the citation rules for lines and subproofs, and the name conditions for ∀I and ∃E. An exercise can restrict the allowed rules.

*Tests.* `tests/proofs/good.txt` and `tests/proofs/bad.txt` hold proofs in a plain bar format (`| A ∧ B : PR`, `|| A : AS`). Every good proof must check as complete; every bad one must fail on the named line with a message matching a pattern. Every accepted line must follow from its premises and open assumptions, and so must every line the checker still accepts after any single change to a good proof.

*UI.* A symbol bar that sits above the phone keyboard while a logic field has focus (rule names when the rule field has focus), and a Logic lab screen with Sentence, Argument and Proof tabs. Real exercises arrive with Course 1 in M3.

## M3 DETAILS

*Content.* `content/fol/course.json`: units 1 to 4 of Course 1 (Arguments and validity; Symbolizing in truth-functional logic; Truth tables; Natural deduction for truth-functional logic), 24 decks of one lesson each and 221 cards, adapted from forall x: Calgary (Fall 2025, CC BY 4.0) with the credit on the course page.

*Card types.* basic, choice, symbolize, truthtable, tfl (classify, valid, equivalent, consistent), rule (name the rule on a line), fixproof (tap the one wrong line), proof (write it in the checker, with optional hint and a stored solution). The app grades every type except basic itself and offers only the ratings that fit: right gives Hard, Good or Easy; wrong gives Again. `src/engine/content.ts` checks every card against the logic toolkit at build time.

*Study flow.* Teach, then mix: the first new card of a deck nobody has started opens its lesson, then the cards follow. Each course has a page with its units and lessons to reread. Planning uses a minimum time per card type, so proofs and truth tables don't overfill the hour.

*Tests.* `tests/cards.test.ts` (grading), `tests/content.test.ts` (a good and a bad example of every card type), and the browser test, which imports a seeded backup so a session starts at the card types under test.

## M4 DETAILS

*Progress.* `src/engine/progress.ts` works everything out from the log and the bundled courses: retention over 30 days (first sights excluded), cards studied, solid cards (the scheduler expects recall in three weeks or more), proofs the checker accepted, minutes in the last 7 days, days studied in the last 30, and per course cards and lessons started with a finish date. Finish dates use the last 14 days' pace of new cards once there is a week of history (before that, the daily cap) and queue the courses in order, one main course at a time. No streaks.

*Sync.* `src/sync/sync.ts` is the algorithm: push every local record the server lacks, then pull everything after a cursor, merging by id. The cursor only moves past records settled for five minutes, so a slow insert that commits after a later one is still pulled. `src/sync/supabase.ts` is the real server, loaded only when sync is used; `supabase/migrations/0001_logic_reviews.sql` is the table, with row-level security and no update or delete. Sign-in is by emailed link or the 6-digit code in the same email (the iPhone home-screen app needs the code). Local storage gained two bookkeeping tables (Dexie version 2); reviews and the backup format are unchanged. Switching it on is in `docs/SYNC_SETUP.md`.

*Tests.* `tests/progress.test.ts`, `tests/sync.test.ts` (two devices converge, chunked push and paged pull, a late-committing insert, the cursor, sign-out, and upgrading a version-1 database), and browser checks of the Progress page and the switched-off sync message.

## M5 DETAILS

*The sandbox.* `sandbox/` builds the Linux image with Buildroot (`sandbox/build.sh`; licences, sources and rebuild notes in `sandbox/README.md`). `src/sandbox/machine.ts` runs it in v86: the learner's terminal on the first serial port, a root checker on the second that runs a task's check script and returns its exit code and output, with `$SHELL_CWD` set to the folder the learner's shell is in. `src/sandbox/useMachine.ts` shares one machine across the app, saves the freshly booted state in IndexedDB, and resets by restoring it (each task starts fresh; checks wait while a restore runs). `SandboxTerminal` is xterm.js with a phone key row; the service worker caches the image and v86 on first use rather than precaching them.

*Side lane.* Courses can be `lane: "side"`; `pickNew` gives the side lane a third of each day's new cards, spread through the main course's, and `computeProgress` simulates both lanes for finish dates. `content/skills/course.json` is part 1: unit 1, everyday computer skills (9 lessons: files and folders, operating systems, shortcuts, finding things, installing safely, passwords and managers, two-factor sign-in, phishing, backups), and unit 2, the command line part 1 (7 lessons: the terminal, moving around, looking around, making things, copying, moving and deleting, reading files and `>`, shortcuts and help). 16 lessons and 131 cards, 30 of them sandbox tasks. A new card kind, `task`, and a `code` lesson block for terminal examples.

*Tests.* `tests/sandbox.test.ts` boots the real image in Node and, for every task, proves the check fails on a fresh machine and passes once the model answer is typed at the prompt; it also checks login, history, setup ownership, reset, and that every command the lessons show exists in the image. The browser test meets the side lane's first lesson in the first session, and does a sandbox task at phone size: Check on an untouched machine, Reset, then the real answer.

## M6 DETAILS

*Content.* `content/fol/course.json` units 5 to 9: 28 decks and 303 cards, adapted from forall x: Calgary parts V to VII except unit 8 (the bridge to Lojban), which is original. Quantifier proofs before the CQ lesson allow basic first-order rules plus the derived TFL rules (`fol-basic`).

*Card types.* evaluate (is this sentence true in the model; the app works out the answer) and countermodel (build a model; graded by the model checker, refused at build time if no model of up to four objects exists).

*Lojban in content.* Written «like this» anywhere in a course. `shownLojban` (`src/lang/audio.ts`) finds every one and `tests/content.test.ts` parses it with the Lojban pack's parser (`packs/lojban/parser.js`). A single word that can't stand alone, such as «cu», passes only if a sentence shown elsewhere uses it.

*Concept map.* `content/<course>/concepts.json` lists a course's concepts, the decks that teach each, what it needs and what is the same idea elsewhere; "used by" is worked out. `content/subjects.json` lists every planned course and what it builds on. `src/engine/concepts.ts` checks both; `src/ui/map/` draws them. A concept counts as known when 80 percent of its cards are solid.

## M7 DETAILS

*Language packs.* A pack is a folder in `packs/<id>/`: `pack.json` (manifest, including an optional `extends`), `spec.md`, `grammar.peg`, the `parser.js` built from it, `dictionary.json`, `glosses.json`, `sounds.json` and `suite/`. `src/lang/pack.ts` describes the format and puts a pack together with the one it extends. `scripts/build-packs.mjs` builds the parsers with ilmentufa's own converter and pegjs 0.8, and a test rebuilds each one and compares. Two made-up packs in `tests/packs/` prove the format: Tiko, and a dialect that extends it.

*The Lojban pack.* camxes unchanged (ilmentufa commit 778ea13), 18,999 words from lensisku (public domain, imported by `scripts/import-dictionary.mjs`), hand-written plain glosses for the little words, a sound table for M8, 284 sentences that must parse (each cited to The Complete Lojban Language), 96 that must not (each with a reason), and 49 with the places each word fills.

*Parse view.* `src/lang/lojban/view.ts` follows the reference grammar's place rules. `src/lang/lojban/diagnose.ts` explains a sentence that doesn't parse; every change it offers has been run through the parser first. The Lab's Lojban tab uses both.

## M8 DETAILS

*Audio.* `scripts/build-audio.mjs` collects every piece of Lojban the courses show (`shownLojban` in `src/lang/audio.ts`), has eSpeak NG say it and keeps it as a small MP3 in `packs/lojban/audio/`: 16 files, each a list of clips with their IPA. Which file a clip is in follows from its name, so there's no index. Only missing clips are made and unused ones go. The build refuses a clip whose IPA doesn't match the sound table, and `tests/lojban-course.test.ts` checks the same from the committed files, plus that nothing shown lacks a clip. `src/ui/audio/player.ts` plays them; the files are precached, so the voice works offline.

*Language cards.* Five kinds: `word` (its meaning, or typing the word), `places` (tap them in order), `listen` (pick or type what you hear), `say` (hear, shadow, record, compare; self-rated) and `write` (English to Lojban). `src/lang/lojban/grade.ts` grades writing by what the sentence says: which predicate, and which words fill which places. A grammatical sentence that says something else is shown beside the model answer for the learner to judge.

*The course.* `content/lojban/course.json`: 22 lessons and 588 cards in five units (sounds, first sentences, asking and reacting, moving the pieces, numbers and time), about 160 words chosen mostly by how often they appear in Tatoeba's Lojban sentences. Tests prove that every sentence parses, no sentence fills a place its predicate lacks, an English sentence has a Lojban claim, word cards agree with the dictionary, and no word is used before it's introduced.

*Side lane part 2.* `content/skills/course.json` units 3 and 4: pipes, searching, text tools, permissions, processes, nano, scripts, decisions and loops, and installing WSL on the laptop. 9 lessons, 76 cards, 24 of them sandbox tasks. The terminal's key row has Ctrl and Esc.

*Skipping a unit.* `src/engine/units.ts`: five to eight questions from across a unit, one slip allowed. Passing adds one entry to the review log under the unit's own id ("skills/unit-3"), so it syncs and backs up like a review; bringing the unit back adds another, and the latest counts.

*Tests.* The sandbox tasks run in four files side by side (`tests/sandboxTasks.ts`), and the browser test's sections run three at a time (`ONLY=word node scripts/e2e.mjs` runs just the matching ones).

## M9 DETAILS

*The course's second half.* Units 6 to 9 of `content/lojban/course.json`: sentences inside sentences, time, place and reasons, shades of meaning, words and real talk, ending with a mixed capstone. The whole course is now 47 lessons and 1,272 cards.

*Think cards.* A new kind, `think`: a picture in emoji, a question in Lojban, or both, answered in Lojban. The English shows only after the answer. Graded like `write`.

*Readings.* `content/lojban/readings.json`: eight texts, each marked as quoted (Tatoeba, CC BY 2.0 FR), adapted (Lojban for Beginners, CC BY 2.5) or written by AI, with the credit on the page. The list shows how many of the words you've met.

*The practice log.* `src/engine/practice.ts`: one record for each line, drill, reading or chat answer, in its own append-only table. It never touches the schedule. Backups are now version 2 and hold it; version 1 files still import. `supabase/migrations/0002_logic_practice.sql` is its sync table, not applied yet.

*Drills.* `src/engine/drill.ts` makes questions only from cards already studied: words, words by ear, places, and naming rules for logic.

*The Claude bridge.* `src/engine/bridge.ts` writes the message to paste and reads the answer back; `src/ui/practice/Bridge.tsx` runs each Lojban line through the parser. Nothing is sent by the app.

## M10 DETAILS

*The engine.* SWI-Prolog 10 as WebAssembly (`swipl-wasm`, BSD licence, about 4 MB, fetched when first needed and then kept). `src/prolog/driver.pl` loads a program and answers a question inside Prolog, `engine.ts` wraps it, `worker.ts` runs it away from the page, `client.ts` is the page's side. A question stops after ten million steps, so the limit is the same on every device; a 20-second clock is the backstop. `explain.ts` turns Prolog's complaints into plain English and grades answers.

*New card kinds.* `program` (write or repair a program; it runs on test questions, some with other facts so the answers can't just be listed), `query` (write the question; right when its answers match) and `predict` (say what Prolog will reply). Lessons have a `prolog` block with a "Try it" button.

*The course.* `content/prolog/course.json`: 44 lessons and 375 cards in nine units, ending in a Lojban-to-logic translator written as a grammar. `tests/prolog-course-*.test.ts` run every program and prove every reply shown; `tests/prolog.test.ts` puts every Lojban sentence a grammar accepts or makes through camxes.

*Side lane part 3.* Unit 5 of `content/skills/course.json`: git, in 7 lessons and 49 cards, 18 of them sandbox tasks. The sandbox image now has git 2.53 (6.9 MB, was 4.8); a second folder stands in for GitHub, since the sandbox has no network.

## M11 DETAILS

*The engine.* Python 3.14 as WebAssembly (Pyodide, MPL 2.0, 14 MB, fetched when first needed and then kept). `src/python/driver.py` runs a program inside Python with fresh names and a fresh folder; `engine.ts` wraps it, `worker.ts` runs it away from the page, `client.ts` is the page's side. A program stops after three million steps (jumps and calls, counted by Python's own monitoring), so the limit is the same on every device; a 20-second clock is the backstop and restarts Python. `explain.ts` turns errors into plain English and grades answers.

*New card kinds.* `code` (write or repair a program; tests look at values, printed text, errors raised and files left behind, some with other data so the answer can't just be written down), `output` (say exactly what a program prints; typed, or picked when it ends in an error) and `arrange` (put shuffled lines in order, sometimes with one that doesn't belong). Lessons have a `python` block with a "Try it" button, typed input and files.

*The course.* `content/python/course.json`: 52 lessons and 412 cards in nine units. `content/python/files/words.tsv` is the word list for the project (every gismu and 528 small words), cut from the Lojban pack by `scripts/build-python-files.mjs`; a card names it as `@words.tsv`. `tests/python-course-*.test.ts` run every program and prove everything shown; `tests/python.test.ts` tests the runner and puts the Lojban in programs through camxes.

## M26 DETAILS

*The engine.* `src/sec/`: `enemy.ts` (a Dolev–Yao symbolic search — the attacker hears and relays everything, can't open a lock without its key, and the search tries every order of relaying, replaying and running conversations at once up to a bound), `memory.ts` (an abstract stack of named slots and a copy that runs over them — a model of overflow, nothing real executed), `wall.ts` (a first-match firewall with CIDR matching and "allow answers"), `tree.ts` (attack trees, cheapest path, and the cheapest set of defences to price an attacker out), `worth.ts` (password strength from how it was made), `crack.ts` (the SQL/page/Python targets and judging a hit), `cards.ts` (validators and grading).

*New card kinds.* `crack`, `fill`, `intruder`, `secure`, `wall`, `defend`.

*The course.* `content/security/course.json`: 52 lessons and 190 cards in ten units. `tests/security-course-*.test.ts` break every target for real and run every Python and C program (`provePart`, `proveC`, `proveCracks` in `tests/securityCourse.ts`); the six kinds have a good and a bad example in `tests/content.test.ts`; `task` cards run in `tests/sandbox-tasks-*.test.ts`. Nothing that only harms is written; malware is explained to recognise.

*The Lab.* A Security tab: a protocol with an enemy, a firewall, ways in, and what a password is worth. Numbers the course states carry their sources in `docs/RESEARCH.md`.

## M25 DETAILS

*The practice internet.* The sandbox image (version 4, `sandbox/`) has network namespaces, virtual cables and bridges, with `ip`, `ss`, `tcpdump`, `iptables`, `dnsmasq`, `traceroute`, `nslookup` and `httpd`. `lab` (`sandbox/overlay/usr/libexec/lab`) makes computers, switches, routers and wires, and `on NAME COMMAND` (`sandbox/package/on/`) runs a command on one of them. Tasks use them in `setup` and `check` like any other command.

*The engine.* `src/net/`: `bytes.ts` and `packet.ts` (make and read Ethernet, ARP, IPv4, IPv6, ICMP, UDP, TCP and DNS, byte by byte), `routes.ts` (the longest prefix, distance vectors with their troubles, link state, and routes by who pays whom), `protocol.ts` (two small machines and a bad line, tried in every way), `talk.ts` (sequence numbers), `window.ts` (how a sender's window grows, and two on one line), `cards.ts` (judging the cards).

*New card kinds.* `packet`, `forward`, `rounds`, `mishap`, `protocol`, `talk` and `window`.

*The course.* `content/networking/course.json`: 76 lessons and 448 cards in ten units. `tests/networking-course-*.test.ts` run every Python and C program and work out every number; `tests/sandbox-tasks-*.test.ts` do the 38 tasks; `tests/net.test.ts` checks the engine. `content/python/files/badline.py` is the bad line of Unit 10.

*The Lab.* A Network tab: Packet, Protocol, Ways and Sharing. The practice internet is on the Linux tab.

## M24 DETAILS

*Drafts.* A course that isn't finished is kept out of the app by a `!` line in `src/content.ts`. Its Lab tab and its browser test go with it; its unit tests still run. Rattle (M23) is one until its results come from the real compiler.

*The language.* `src/sprig/` is a whole compiler for Sprig: `read.ts` (words and tree, with messages that say where and what), `check.ts` (names and worked-out types), `run.ts` (the interpreter that says what a program means), `stem.ts` (the stack machine), `totwig.ts` (down to Twig, the computer of Course 8), `window.ts` and `three.ts` (fewer steps, and names in registers), `heap.ts` (garbage), `spati.ts` (a second language, in Lojban, with the same tree). All five ways to run a program have to agree: `tests/sprig.test.ts` tries them on random programs, and `tests/spati.test.ts` puts random Spati programs, also slightly spoiled ones, before camxes and compares how both group a number (`tests/camxesSums.ts`).

*New card kinds.* `sprig` (write a program, in Sprig or Spati), `stem` (write for the stack machine), `stack` (say what's on the stack), `brackets` (put them where the grammar does), `live` (which values are still needed), `share` (share out registers) and `heap` (what's garbage, and in which order things move). `cards.ts` judges them all.

*The course.* `content/compilers/course.json`: 61 lessons and 357 cards in eleven units. The project is the compiler itself, in Python; its finished parts are in `content/python/files/` (`sprig_*.py`, `stem_*.py`, `twig_*.py`, `spati_*.py`), with forty test programs in `programs.json` (`scripts/build-sprig-files.mjs`). `tests/compilers-course-*.test.ts` run every program of the course.

*The Lab.* A Compiler tab: Sprig, Spati or the stack machine, every stage of a program, and how many steps each way takes.

*Loading.* Each course's content is a file of its own now (`vite.config.ts`), so an update only downloads the courses that changed.

## M22 DETAILS

*C in the app.* `src/os/c.ts` writes the script that compiles and runs a C program on the practice Linux and reads back what happened: what it printed, how it ended, which line reached where it mustn't, and memory never given back. The compiler is Tiny C, now part of the sandbox image (`sandbox/`, image version 3); programs run as a user of their own, in a control group with little memory and few processes, with a time limit. `src/os/memory.ts` draws a program's variables as boxes, with the addresses it really had.

*The simulators.* `sched.ts` (seven scheduling rules), `pages.ts` (translating addresses with base and limit, one table or several, and throwing pages out), `threads.ts` (a tiny C-like language whose steps are tried in every possible order), `disk.ts` (a small file system, and what's left of it after a power cut). `cards.ts` judges all the new cards.

*New card kinds.* `c` (write C), `cout` (say what a program prints), `schedule` (who runs when), `translate` (an address), `evict` (which page goes), `race` (find the order that goes wrong), `sync` (write steps that go right in every order) and `disk` (which blocks are read or written, or what's wrong after a power cut).

*The course.* `content/os/course.json`: 77 lessons and 465 cards in ten units. The projects are a shell and a memory allocator, both in C. `tests/os-course-*.test.ts` run every C program on the real image; `tests/os.test.ts` and `tests/os-threads.test.ts` check the simulators.

*The Lab.* A Systems tab with five sides: C, whose turn, memory, threads and disk.

## M21 DETAILS

*The language.* `src/lambda/` is one language for λ-terms, types and the sentences of higher-order logic, written as AnTT writes them: `parse.ts`, `terms.ts` (with printing), `reduce.ts` (steps, outermost or inside first), `types.ts` (finding a type), `models.ts` (a search through small standard models), `proof.ts` (the Fitch checker for properties, with β, Ext and naming what's put in) and `cards.ts` (judging the new cards).

*AnTT.* `antt/` says how the proof assistant inside Rattle is compiled for the browser and packed into `public/antt/`; `src/antt/` runs it in a worker over files in memory and turns what it prints into goals, mistakes and hints. An answer has to check without holes, axioms or anything the card rules out, and has to contain each thing that was asked for with its type, which AnTT itself judges.

*New card kinds.* `reduce` (tap the part of a term to work out next), `lambda` (write a term, tried by tests, by its type, or by what it comes to), `typeof` (say a term's type, or that it has none), `hol` (put a sentence into higher-order signs), `holproof` (a Fitch proof about properties) and `antt` (fill the holes in an AnTT file). Lessons have `lambda`, `term`, `hol`, `holproof` and `antt` blocks.

*The course.* `content/hol/course.json`: 68 lessons and 396 cards in ten units. The projects are an interpreter and a type checker in Python (`content/python/files/lam.py` reads and writes the terms) and, in AnTT, a sort that can't be out of order and an interpreter that can't go wrong. `tests/hol-course-*.test.ts` run every AnTT file in the shipped AnTT, solutions and starting points both; `tests/hol-python.test.ts` runs the Python; `tests/lambda.test.ts` and `tests/antt.test.ts` check the engines, with proofs in `tests/proofs/hol-good.txt` and `hol-bad.txt`.

*The Lab.* A Types tab with four sides: terms, sentences, proofs and AnTT.

## M20 DETAILS

*The language.* `src/logic/parse.ts` reads four "tongues": the plain one, `modal` (□, ◇, □→), `time` (F G P H X U S, and A or E in front for forking time) and `agents` (Ka, Ba, E, C, [A]). A letter such as F means something else in each, so a card or lesson block says which one it's in (`tongue`).

*Judges.* `src/modal/`: `worlds.ts` (truth at a world for all of them, laws of arrows, intuitionistic models with `grows`, nearness), `tree.ts` (signed trees for K, D, T, B, S4 and S5, with the loop check), `values.ts` (tables for K3, Ł3, LP, G3, FDE) and `cards.ts` (judging the new cards). `src/logic/proof.ts` knows strict subproofs and □I, □E, Def◇, MC, RT, R4 and R5, and the rule set `int` leaves out IP, DNE, LEM, DeM and CQ.

*New card kinds.* `worlds` (tap the worlds where a sentence is true), `kripke` (build a model in which some sentences are true and others false; any that does it is right), `tree` (say what each line of a tree gives) and `values` (fill in a table with three or four values). `proof`, `fixproof` and `symbolize` cards understand the new signs. Lessons have `worlds`, `tree` and `values` blocks that can be changed.

*The course.* `content/modal/course.json`: 70 lessons and 396 cards in eleven units. The projects use one file, `content/python/files/boxes.py` (it reads sentences with boxes into tuples). `tests/modal-course-*.test.ts` run every program and the SQL; `tests/modal.test.ts` checks the engine, among other things trees against a search through small models, and the proofs in `tests/proofs/modal-good.txt` and `modal-bad.txt`.

*The Lab.* A Worlds tab with four sides: worlds, trees, proofs with boxes, and tables with more than two values.

## M19 DETAILS

*Judges.* `src/meta/`: `sets.ts` (a calculator for finite sets, pairs and functions, with reasons), `resolution.ts` (sentences into clauses, matching, resolution, and a prover that starts with short clauses) and `cards.ts` (judging the new cards). `src/logic/` now also reads arithmetic, 0, ′, +, × and <, when it's asked to (`numbers`), and `arithmetic.ts` works out truth on small numbers and turns formulas into Gödel numbers and back.

*New card kinds.* `set` (write out a set, or find sets of which some facts hold), `build` (a structure that makes some sentences true and others false), `express` (a formula true of exactly the right things), `resolve` (get to the empty clause) and `steps` (put the steps of a proof in order; every sensible order is right). Lessons have `sets`, `about`, `refute` and `model` blocks that can be changed.

*The course.* `content/metalogic/course.json`: 70 lessons and 428 cards in ten units. The first project's prover is compared with the app's on 164 arguments (`scripts/build-arguments.mjs`); its finished parts are files in `content/python/files/` (`reading.py`, `searching.py`, `clausing.py`, `resolving.py`). `tests/metalogic-course-*.test.ts` run every Python and Prolog program.

*The Lab.* A Metalogic tab with three sides: sets, numbers (which numbers a formula is true of, its code, proofs in a small theory of numbers), and a prover.

## M18 DETAILS

*Machines and grammars.* `src/automata/`: `machine.ts` (machines with states, with guesses, with a stack, and Turing machines, in one notation; turning guesses into sets, the smallest machine, and the shortest word on which two differ), `regex.ts` (strict expressions, to and from machines), `grammar.ts` (derivations, trees, every word up to a length), `peg.ts` (the notation of camxes), `langs.ts` (judging what a learner writes) and `layout.ts` (the drawings).

*New card kinds.* `language` (write a machine, an expression or a grammar), `walk` (follow a machine by tapping its states), `belongs` (tap the words that belong), `derive` (get to a word by rules, or in two ways), `example` (find a word that meets the needs) and `pump` (the pumping game). Lessons have a `lang` block: a machine, expression or grammar that can be tried, stepped through and changed.

*The course.* `content/automata/course.json`: 52 lessons and 324 cards in nine units. For the last project `scripts/build-camxes-judged.mjs` writes camxes's verdict on 4,680 short rows of eight words and on 300 longer ones; `tests/automata-course-*.test.ts` asks camxes again and runs every program.

*The Lab.* A Machines tab: write any of the six kinds, try words, turn one into another, compare two, or open camxes's own grammar and change it.

## M17 DETAILS

*Two places to run things.* `src/js/`: programs run in QuickJS, a small JavaScript engine compiled to WebAssembly, in a worker. It can't reach the app, its work is limited, and waiting, the clock and fetching are only pretended, so a program that waits ten seconds is checked at once and always gives the same. Web pages run in the reader's own browser, in a closed-off frame (`page.ts`, `harness.js`) that has a store and files of its own and no way to the app or the internet. A loop that never ends is stopped in both.

*New card kinds.* `page` (write HTML, CSS or a script; judged by opening the page at a given width, pressing and typing in it, and looking at what's there and where it stands). Code, output and arrange cards take `lang: "js"`, and a code card can ask for a `file` that another program imports. Lessons have `js`, `page` and `typed` (TypeScript) blocks.

*The course.* `content/javascript/course.json`: 52 lessons and 308 cards in eight units, from `console.log` to a tour of this app's own code and a checker for natural-deduction proofs. The checker is compared with the app's own on 400 proofs (`scripts/build-proofs.mjs`). `tests/javascript-course-*.test.ts` run every program and page again; the pages in a real Chrome.

*The Lab.* A JavaScript tab with two sides: a program, or a page of HTML, CSS and JavaScript that's built as you type.

## M16 DETAILS

*Our own computer.* The design named Nand2Tetris. Its authors ask that solutions aren't posted in public, and this app is public and carries every solution; its licence is also stated in two ways. So the course follows the same path with a computer of its own, Twig (`docs/DESIGN.md`, Course 8 syllabus). Course 16's compiler will be written for Twig.

*The simulator.* `src/chips/`: a small chip language (`hdl.ts`) that takes every chip apart into NAND gates, flip-flops and ready-made memories; the course's chips in `library.txt`, up to the processor; Twig's assembler and emulator (`twig.ts`); the judging (`judge.ts`) and the drawing (`layout.ts`). `tests/twig.test.ts` runs random programs on the gates and on the emulator and compares them after every step.

*New card kinds.* `chip` (build a chip, compared with a model on every input or hundreds), `wires` (tap the gates that give a 1), `bits` (set or read bits), `asm` (write a program for Twig, judged from several starting points) and `trace` (say what a program leaves). Lessons have `chip`, `twig` and `bits` blocks.

*The course.* `content/computers/course.json`: 55 lessons and 343 cards in eight units, from a bit to an assembler in Python. `tests/computers-course-*.test.ts` build every chip and run every program again.

*The Lab.* A Computer tab: write chips and see them drawn, or run programs on Twig, among them a small game, and run them a second time on the gates.

## M15 DETAILS

*The engine.* The real SQLite (`@sqlite.org/sqlite-wasm`, 3.55) runs in a worker (`src/sql/`), offline once used. Every run starts on a fresh copy of its database, with foreign keys on. A query stops after 30 million of SQLite's own steps, and the step count is shown and can be limited by a card.

*New card kinds.* `sql` (write a query, or statements that make or change tables), `rows` (tap the rows a query keeps) and `result` (say what a query gives). A query is judged by its table, on the data shown and again on changed data. A design is judged by facts it must take and facts it must refuse. Some `sql` cards have a `twin`, the same question for Prolog over the same facts. Lessons have `sql` and `database` blocks.

*The databases.* `content/sql/files/`: a small library, a family, and the Lojban dictionary as four tables, made by `scripts/build-sql-files.mjs`, with 7,395 compounds taken apart into their parts.

*The course.* `content/sql/course.json`: 41 lessons and 270 cards in eight units, ending with questions to the dictionary. `tests/sql-course-*.test.ts` run every query, every Python card and every Prolog twin again.

*The Lab.* An SQL tab with those databases and your own reviews (`src/sql/reviews.ts` makes a copy as SQL; the log is never touched).

## M14 DETAILS

*Counting steps.* The Python runner counts one step for each call and each time a loop goes back to its top (`_steps` in `src/python/driver.py`), the same on every device. Lessons get at it with `from counting import steps`; a test of a `code` card can set a limit (`most`), and a card can forbid names (`without`).

*Drawings.* `src/algo/board.ts` describes four kinds of drawing (a row of boxes, a tree, a graph, a table) and what one step of an algorithm highlights in it; `src/ui/algo/` draws them. Every drawing is made by a short Python program kept beside it (`by`), run after `src/algo/prelude.py`.

*New card kinds.* `tap` (do the algorithm by hand: tap the boxes or dots in order) and `growth` (how does the work grow, then see the counted steps). Lessons have `watch` blocks to step through, and an example can fold away code from earlier lessons (`folded`).

*The course.* `content/algorithms/course.json`: 51 lessons and 378 cards in ten units, ending with a study planner that works on this app's own concept map (`content/python/files/concepts.tsv`). `tests/algorithms-course-*.test.ts` run every program, step count, measurement and drawing again.

## M13 DETAILS

*The pack.* `packs/lojprob/` extends the Lojban pack. `scripts/import-lojprob.mjs` copies the grammar, lexicon, corpus, test cases and course file from commit 007da8f of the Lojprob repository. Its parser reads every plain Lojban sentence exactly as camxes does, and gives the recorded tree for all 207 sentences of the repository.

*Reading claims.* `src/lang/lojprob/` turns a text into claims in decibans, finds the traps and follows the sum of a change of mind. It's a port of the repository's Python tools, and `tests/lojprob.test.ts` holds it to the repository's records. One rule was corrected on the way: a probability written digit by digit (`pi bi cu'o`) was flagged as a mistake.

*New card kind.* `update`: write a whole change of mind. The Lab's Lojban tab has a Lojprob side with the same checks and a table of decibans.

*The course.* `content/lojprob/course.json`: 19 lessons and 249 cards in seven units. `tests/lojprob-course.test.ts` works out all 25 drills again, checks that every change of mind adds up, that no example falls into a trap outside the lessons about traps, and that words are taught before they're used.

## M12 DETAILS

*The engines.* Chances are exact fractions (`src/prob/num.ts`) with one checker for tables of worlds (`worlds.ts`) and one for Bayesian networks (`network.ts`, by adding up every world). ProbLog 2.3.0 (Apache 2.0) runs on the same Python as Course 4, from a 120 KB bundle; `driver.py` works out the answers itself, because the solver ProbLog can use in a browser gives wrong chances when a clause has several alternatives. WebPPL 0.9.15 (MIT) runs in its own worker. The three check each other: `tests/probability-course.test.ts` compares every network in the course in all of them.

*New card kinds.* `number` (a chance, typed as a fraction, a decimal, a percentage or a sum), `chances` (fill a table of worlds so that it meets some conditions), `network` (build one), `independent` (does learning this change that?) and `model` (write a ProbLog or WebPPL program that gives the right chances). The Lab's Probability tab has a network builder with questions, a table for sentences of logic, and both languages.

*The course.* `content/probability/course.json`: 57 lessons and 390 cards in ten units, ending with a network about your own question.

*How sure are you?* The calibration track: claims to weigh and 90% ranges to guess, made from about 660 facts out of Wikidata (`content/probability/facts.json`, built by `scripts/build-facts.mjs`, each linked to its entry), a question before the answer on up to five review cards a day, and a forecast journal. `src/engine/calibration.ts` reads all scores and the chart off the practice log. A fact you report as wrong is never asked again and its answers stop counting. Backups are now version 3; versions 1 and 2 still import.
