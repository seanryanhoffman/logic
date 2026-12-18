# logic: a learning app for Lojban, logic and programming

- BRIEF.md is Sean's brief: what he wants and why, constraints, what needs his OK, and what done means for v1. Read it before planning anything.
- Done means `bash scripts/check.sh` passes. That file is locked; once the app has a package.json it runs `npm run check`, so every test and the build belong in that script.
- Model-written Lojban is often wrong. Any Lojban the app ships or shows has to pass the camxes parser, and the content checks should prove it. The same rule holds for every course: bundled programs must run and pass their tests, and bundled proofs must check.
- The repo was renamed from `lojban` to `logic`; the remote is `https://github.com/seanryanhoffman/logic`.
- Research lives in `docs/RESEARCH.md` and the design in `docs/DESIGN.md`. Don't build anything Sean hasn't approved in the design doc.
