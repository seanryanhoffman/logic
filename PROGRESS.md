# Progress

## WHERE THINGS STAND (2026-12-18)

The design is approved (fourth draft, with an hour-long daily session; `BRIEF.md` Addendum 8). `PLAN.md` holds the milestones.

M1, the engine skeleton, is done and live at https://seanryanhoffman.github.io/logic/ (merged to main with Sean's OK; Pages deploys from main). It is an installable offline web app with an append-only review log, FSRS-7 scheduling by replaying the log, the daily session builder, backup export and import that merge by record id, the content format and validator, and a 12-card "Getting started" deck.

M2, the logic toolkit, is built on branch `claude/gracious-mayer-5krdcu` and `bash scripts/check.sh` passes. It lives in `src/logic/`, following forall x: Calgary's notation and rules: a formula parser and book-style printer (`parse.ts`, `print.ts`), truth tables and TFL validity (`truth.ts`), a finite-model checker for first-order sentences that finds counter-models and compares two symbolizations (`models.ts`), and a Fitch proof checker for every basic and derived rule of TFL and FOL, with plain-language messages per line (`proof.ts`). The UI has a tap symbol keyboard that follows the phone keyboard, typed shortcuts (`->` becomes →), and a Logic lab screen (Sentence, Argument, Proof) reachable from home. Tests: 95 unit tests, including 22 known-good proofs, 22 known-bad proofs that must fail on the right line with the right message, a check that every accepted proof line really follows (by truth table or by searching small models), and over 2,000 one-change mutations of good proofs with the same check. The browser test drives the lab at phone size.

## OPEN ITEMS

Merging M2 to main (which publishes it) needs Sean's OK; the earlier merge permission was one-time.

Known limits: the whole log is replayed on every app start (fine now; needs a cache before tens of thousands of reviews). No undo for a mis-tapped rating yet (needs a "void" record; planned for M4). ts-fsrs 6 declares Node 24 while CI uses Node 22; it works and the tests would catch a break. The first-order model search only looks at domains of up to 3 objects within a budget, so "no counter-model found" is evidence, not proof, and the app says so. The lab doesn't save its contents between visits.

Next: M3, Course 1 part 1 (units 1 to 4 of the approved first-order logic syllabus), the first real study material.
