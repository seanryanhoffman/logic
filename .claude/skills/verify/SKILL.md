---
name: verify
description: Run the logic app from a fresh clone and use the part a change touches, to prove it works beyond scripts/check.sh. Use before calling a change done.
---
1. `bash scripts/check.sh`. It runs `npm run check`: type check, unit tests (Vitest, `tests/`), the production build, and `scripts/e2e.mjs`, a browser test of the built app (a review, backup export and import, reload, offline, the Logic lab, the Lojban tab (also offline), one card of every Course 1 type, a sandbox task with Reset, a lesson and a course page, the concept map, all at phone size). The browser test reaches specific cards by importing a seeded backup (`seededPhone` in the script), and `tests/sandbox.test.ts` boots the Linux sandbox in Node and runs every task.
2. Serve the build: `npm run build && npx vite preview --port 4173`, then open http://localhost:4173/logic/ in a browser (Playwright with `scripts/find-chrome.mjs` finds an installed Chromium).
3. Use what the change touches, the way Sean would: a short review session with every rating; in the Logic lab a sentence, an invalid argument and a proof (one deliberately wrong); for new course content, the lesson and each new card type, answered once right and once wrong; for the map, a concept, a link to another one and its lesson; for sandbox tasks, the terminal (type a command, Tab, the up arrow, Reset) and Check before and after doing the task; in the Lab's Lojban tab, a sentence, a tapped word, and a deliberately wrong sentence with its suggested fix; and, once it exists, audio. Watch the console: a new error means it isn't done.
4. Check it at phone size (390 by 844), and reload with the network off to prove offline still works.
5. If the change touches storage, export a backup, clear the site's data, import it, and confirm the review history came back.
6. Screenshots for Sean: `SCREENSHOTS=screenshots/<milestone> node scripts/e2e.mjs` after a build saves the main screens at 2x; add shots of anything new.
