# Progress

## WHERE THINGS STAND (2026-12-18)

The design is approved (fourth draft, with an hour-long daily session; `BRIEF.md` Addendum 8). `PLAN.md` holds the milestones.

M1, the engine skeleton, is built on branch `claude/gracious-mayer-5krdcu` and `bash scripts/check.sh` passes (9 seconds here). What exists: an installable offline web app (React, Vite, vite-plugin-pwa); an append-only review log in IndexedDB (Dexie); FSRS-7 scheduling through ts-fsrs 6 with schedules recomputed by replaying the log; a session builder (an hour by default, quick review, "keep going" 25-minute blocks, a halfway break note, requeueing of cards you miss); backup export and import that merge by record id; the content format and its validator; a 12-card "Getting started" deck; 26 unit tests; a browser test of the built app (review, reload, export, import twice on a second device, offline); and a GitHub Pages deploy workflow.

## OPEN ITEMS

Going live needs Sean: GitHub Pages must be switched on (Settings, Pages, Source: GitHub Actions), because the session's GitHub proxy refuses settings changes; and the branch has to reach main (Sean's OK to merge), because the deploy runs from main.

Not done in M1, by design: sync (M4), progress page (M4), any course content beyond the orientation deck (M3 on).

Known limits: the whole log is replayed on every app start, which is instant now but should get a cache before it reaches tens of thousands of reviews. There is no undo for a mis-tapped rating yet (the log is append-only, so undo will need a "void" record; planned for M4). ts-fsrs 6 declares Node 24 while CI uses Node 22; it works, and the tests would catch a break.

Next: M2, the logic toolkit (formula parser, symbol keyboard, truth tables, model checker, proof checker).
