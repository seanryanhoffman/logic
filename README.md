# logic

A learning app for Lojban, logic, programming and the fields that connect them, built on one spaced-review engine. The plan is in `docs/DESIGN.md` and `PLAN.md`; where things stand is in `PROGRESS.md`.

## FOR SEAN

*Opening it.* Once it's published, the app lives at https://seanryanhoffman.github.io/logic/. On the Windows laptop, open it in Chrome or Edge and choose "Install" from the address bar. On the iPhone, open it in Safari, tap Share, then "Add to Home Screen." After the first visit it works offline.

*Daily use.* "Start today's session" runs your hour: due reviews first, mixed across courses, then new cards. Rate each answer honestly: Again (didn't recall), Hard, Good, Easy. When the hour is up, "Keep going" adds a 25-minute block. "Quick review" shows only cards that are already due, for short gaps on the phone.

*Backups.* Settings & backup, then Export backup, saves your whole review history to one file. Keep it somewhere safe. Import backup merges a file back in: it only adds reviews that are missing and never deletes anything.

## FOR DEVELOPERS

`npm install`, then `npm run dev` for a local server at http://localhost:5173/logic/. `npm run check` runs everything CI runs (see `scripts/check.sh`).
