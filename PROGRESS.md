# Progress

## WHERE THINGS STAND (2026-12-19, after M5)

The design is approved (fourth draft, with an hour-long daily session; `BRIEF.md` Addendum 8). On 2026-12-19 Sean asked Claude to work on its own, take the recommended option wherever the plan says "needs Sean", and merge checked milestones to main (`BRIEF.md` Addendum 9). Those choices are marked "Claude (delegated)" in `docs/DESIGN.md`. `PLAN.md` holds the milestones. The app is live at https://seanryanhoffman.github.io/logic/ and Pages deploys from main.

M1, the engine skeleton, is done and live: an installable offline web app with an append-only review log, FSRS-7 scheduling by replaying the log, the daily session builder, backup export and import that merge by record id, the content format and validator, and a "Getting started" deck.

M2, the logic toolkit, is done and live (`src/logic/`): a forall x: Calgary parser and printer, truth tables, a finite-model checker for first-order sentences, and a Fitch proof checker for every basic and derived TFL and FOL rule, with the Logic lab screen and a tap symbol keyboard.

Restyle (Sean's request, 2026-12-19), done and live: the look now follows Sean's knowledge app (dark, Newsreader serif headings, pill navigation and buttons). A top bar holds Today, Lab and Settings.

M3, Course 1 part 1, is done: units 1 to 4 of first-order logic, adapted from forall x: Calgary (CC BY 4.0, credited on the course page). 24 lessons and 221 cards: arguments and validity, symbolizing in TFL, truth tables, and natural deduction for TFL. Eight card types: plain recall, multiple choice, symbolize (typed answer graded by meaning, so any equivalent formula counts), fill in a truth table, classify or test with truth tables, name the rule, find the wrong line of a proof, and write a whole proof in the checker. A new deck opens with its lesson the first time ("teach, then mix"), and the course page lets you reread any lesson. A right answer offers only Hard, Good or Easy; a wrong one only Again; a finished proof after a failed check offers Again or Hard. Every card is checked at build time: proofs must check under their allowed rules, symbolization keys must match their answers, find-the-mistake proofs must have exactly one wrong line, and so on. Tests: 103 unit tests, and the browser test now answers one card of every new type at phone size, opens a lesson and the course page.

M4, sync and progress, is done except for switching sync on. The Progress page (in the top bar) shows the share of reviews recalled in the last 30 days, cards studied and how many are solid, proofs solved, minutes this week, and each course's progress with a projected finish date from your real pace. No streaks. Sync is built and tested against a stand-in server: sign-in by emailed link or code, two-way sync of the review log that can only add, never overwrite, and a server table that refuses changes and deletions (`supabase/migrations/0001_logic_reviews.sql`). It stays switched off, and says so in Settings, until Sean gives the go-ahead (see below). Tests: 115 unit tests; the browser test also checks the Progress page and the switched-off sync message.

M5, side lane part 1 and the Linux sandbox, is done. A small Linux computer now runs inside the app (v86 with a 4.8 MB image built from `sandbox/`), with no server, offline once loaded, and on the phone. The computer-skills side lane runs alongside the main course from the first session, at a third of each day's new cards. Part 1 has 16 lessons and 131 cards: everyday computer skills (files, operating systems, shortcuts, searching, installing safely, passwords, two-factor sign-in, phishing, backups) and the first command-line unit, whose 30 tasks are done in the sandbox's terminal and checked inside it. Each task starts on a fresh machine; Reset restores it in about a second. The Lab has a Linux tab for free practice. Tests: 153 unit tests, including booting the real image and proving every task's check fails untouched and passes on its model answer; the browser test does a real sandbox task at phone size.

Lojprob (Sean's add-on language, github.com/seanryanhoffman/lojprob at commit 007da8f) is placed as Course 5L, right after Course 5, with its own milestone then (`docs/DESIGN.md`, ADDING LANGUAGES LATER).

## OPEN ITEMS

Waiting on Sean: switching sync on. The recommendation is to reuse his existing free Supabase project, which another of his apps uses, by adding one table. That changes a live project of his, and two sign-in settings can only be changed in the Supabase dashboard, so it needs his go-ahead. The steps are in `docs/SYNC_SETUP.md`.

Sandbox source offer: the sandbox image contains GPL software (Linux, BusyBox, bash, readline, nano). `sandbox/README.md` lists every package, licence and exact source archive, the patches and configuration are committed, and the README says the repository owner will provide the source on request for three years. That promise is Sean's as the publisher; if he'd rather not carry it, the alternative is to attach the collected sources (about 250 MB) to a GitHub release once, which Claude can do on his OK.

The unit-start "skip ahead" check from the design isn't built yet; it's planned with side lane part 2 (M8).

Known limits: the whole log is replayed on every app start (fine now; needs a cache before tens of thousands of reviews). No undo for a mis-tapped rating yet (needs a "void" record; planned for M4). ts-fsrs 6 declares Node 24 while CI uses Node 22; it works and the tests would catch a break. The first-order model search only looks at small domains within a budget, so "no counter-model found" is evidence, not proof, and the app says so. The lab doesn't save its contents between visits. A proof card doesn't save a half-written proof if you leave the session.

Known sandbox limits: the first boot takes a few seconds (longer on the phone), and the image has no manual pages or network. nano is installed but the phone key row has no Ctrl key yet, so editor lessons wait for part 2.

Next: M6, Course 1 part 2 (units 5 to 8 of first-order logic, the capstone and the concept map).
