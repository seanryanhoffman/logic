# logic

A learning app for Lojban, logic, programming and the fields that connect them, built on one spaced-review engine. The plan is in `docs/DESIGN.md` and `PLAN.md`; where things stand is in `PROGRESS.md`.

## FOR SEAN

*Opening it.* The app lives at https://seanryanhoffman.github.io/logic/. On the Windows laptop, open it in Chrome or Edge and choose "Install" from the address bar. On the iPhone, open it in Safari, tap Share, then "Add to Home Screen." After the first visit it works offline.

*Finding your way.* The top bar has Today (your session and courses), Progress (what you know and when each course should be done), Map (how the ideas connect, coloured by what you know; tap one for its lesson), Lab (the logic checker, the Lojban checker and the practice Linux computer) and Settings (sync, backups and session length). Tap a course on Today to see its units and reread any lesson.

*Daily use.* "Start today's session" runs your hour: due reviews first, mixed across courses, then new cards. The first time you reach a new topic, its short lesson comes first; then the cards. Most cards grade themselves (a symbolization counts if it means the same as the answer, however it's written), and then you rate how hard it felt: Again (didn't recall), Hard, Good, Easy. A wrong answer only offers Again. When the hour is up, "Keep going" adds a 25-minute block. "Quick review" shows only cards that are already due, for short gaps on the phone.

*Logic lab.* Lab checks a sentence and shows its truth table, tests whether an argument is valid (with a counterexample if it isn't), and checks a proof line by line. Type shortcuts like `->` for →, `&` for ∧, `~` for ¬, or tap the symbol bar above the keyboard.

*Writing Lojban.* Lab, then Lojban: type a sentence and the app says at once whether it's grammatical. If it is, every word gets a short English gloss (tap one for its dictionary entry), and "What it says" shows the predicate's definition with your words in its places. If it isn't, the app marks where it went wrong and, when it can, offers changes that would parse. It checks grammar, not meaning: a grammatical sentence can still say something you didn't intend, so read what it says.

*Computer skills and the sandbox.* A small computer-skills course runs alongside the main one, a few cards a day. Its command-line lessons use a practice Linux computer that runs inside the app: type in its terminal, then press Check, and the app looks inside it to see whether you did the task. Nothing there can touch your real laptop or phone, and Reset puts it back as new, so deleting things is safe to try. On the phone, the row of keys under the terminal has Tab, Ctrl-C and the arrows. The first time it starts takes a few seconds; after that about a second. Lab, then Linux, opens it for free practice.

*Sync.* Once it's switched on (see `docs/SYNC_SETUP.md`), Settings, then Sync: sign in with your email on each device and your reviews stay the same everywhere. Syncing only ever adds reviews; it can't overwrite or delete one.

*Backups.* Settings, then Export backup, saves your whole review history to one file. Keep it somewhere safe. Import backup merges a file back in: it only adds reviews that are missing and never deletes anything.

## FOR DEVELOPERS

`npm install`, then `npm run dev` for a local server at http://localhost:5173/logic/. `npm run check` runs everything CI runs (see `scripts/check.sh`). The logic toolkit is in `src/logic/` (parser, printer, truth tables, models, proof checker); its proof test suites are `tests/proofs/good.txt` and `tests/proofs/bad.txt`. Course content is `content/<course>/course.json`; `src/engine/content.ts` checks every lesson and card (proofs must check, symbolizations must use their key, and so on) and `tests/content.test.ts` runs it on every course. The concept map is `content/<course>/concepts.json` and `content/subjects.json`, checked by `src/engine/concepts.ts`. Languages are packs: `packs/<id>/` holds a grammar, dictionary, glosses, sound table and sentence suites, `src/lang/` turns them into a parser and glosser, and `tests/packs.test.ts` holds every pack to the same checks (`src/lang/pack.ts` describes the format; `tests/packs/` has two made-up ones). `packs/lojban/` is camxes (MIT, from ilmentufa) with the lensisku dictionary (public domain); `src/lang/lojban/` explains a parse in plain language. After changing a `grammar.peg`, run `node scripts/build-packs.mjs`. The Linux sandbox is `src/sandbox/` (v86, the task checker, the terminal) and `sandbox/` (the Buildroot image; rebuilding, licences and sources in `sandbox/README.md`); `tests/sandbox.test.ts` boots it and runs every task. Sync lives in `src/sync/` (the algorithm in `sync.ts` is server-agnostic and tested with a fake server); the Supabase table is `supabase/migrations/0001_logic_reviews.sql`.
