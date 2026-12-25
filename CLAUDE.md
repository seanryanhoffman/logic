# logic: a learning app for Lojban, logic and programming

- BRIEF.md is Sean's brief: what he wants and why, constraints, what needs his OK, and what done means for v1. Read it before planning anything.
- Done means `bash scripts/check.sh` passes. That file is locked; once the app has a package.json it runs `npm run check`, so every test and the build belong in that script.
- Model-written Lojban is often wrong. Any Lojban the app ships or shows has to pass the camxes parser, and the content checks should prove it. The same rule holds for every course: bundled programs must run and pass their tests, and bundled proofs must check.
- The repo was renamed from `lojban` to `logic`; the remote is `https://github.com/seanryanhoffman/logic`.
- Research lives in `docs/RESEARCH.md` and the design in `docs/DESIGN.md`. Don't build anything Sean hasn't approved in the design doc.
- `PLAN.md` holds the milestones; `PROGRESS.md` says where things stand. Update both at the end of each milestone.
- Stack: TypeScript, React, Vite, vite-plugin-pwa, Dexie (IndexedDB), ts-fsrs 6 (FSRS-7). Course content is JSON under `content/<course>/course.json`, checked by `src/engine/content.ts`. The app is served under `/logic/`.
- The review log is append-only: never add code that edits or deletes a review record, and any backup format change needs a version bump and a migration test.
- `scripts/e2e.mjs` drives an already-installed Chrome or Chromium through `playwright-core` (`scripts/find-chrome.mjs`); never make the check download a browser.
- ts-fsrs 6 declares Node 24 but runs on the Node 22 that CI uses; the unit tests prove it. If that ever breaks, pin ts-fsrs 5 rather than touching the locked workflow.
- The logic toolkit (`src/logic/`) follows forall x: Calgary's notation and rules exactly. Any proof the app ships must pass `checkProof`; add new rule behaviour to `tests/proofs/good.txt` or `bad.txt`, and keep the mutation soundness test in `tests/logic-proof.test.ts` passing.
- Course content: every card kind has a check in `src/engine/content.ts`; a new kind needs one there, a good and a bad example in `tests/content.test.ts`, and a step in `scripts/e2e.mjs`. Lessons adapted from forall x keep the CC BY 4.0 credit in the course's `source`.
- Sync (`src/sync/`) may only add records on either side. The Supabase table `logic_reviews` has no update or delete policy; keep it that way. Changing Sean's Supabase project (migrations, settings) needs his go-ahead; see `docs/SYNC_SETUP.md`.
- The Linux sandbox image (`public/sandbox/linux.bin`) is built by `sandbox/build.sh` (Buildroot; see `sandbox/README.md`). After rebuilding it, bump `IMAGE_VERSION` in `src/sandbox/useMachine.ts` and refresh `sandbox/legal/` from `make legal-info`. Every `task` card must pass `tests/sandbox.test.ts` (fails untouched, passes on its solution), and every command a lesson's `code` block shows must exist in the image.
- Any Lojban in course content goes in «guillemets»: the app styles it and `tests/content.test.ts` parses it with camxes. camxes (`src/lojban/`) is heavy, so never import it from `src/engine/content.ts`.
- Every deck must be taught by a concept in `content/<course>/concepts.json`, and every course listed in `content/subjects.json`; `tests/concepts.test.ts` checks the links. Folders under `content/` are courses; loose files there aren't.
