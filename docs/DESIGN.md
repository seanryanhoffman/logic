# Design: one learning engine, Lojban first

Draft for Sean's sign-off, 2026-12-18. Nothing gets built until you approve it. Sources and license checks are in `docs/RESEARCH.md`. The parts I'm least sure about are under WEAK SPOTS.

## THE HONEST TIME PICTURE

*Read this first, because it shapes everything else.* The full list of courses (Lojban to conversation, two logics, metalogic, four programming languages, AI and NLP) comes to very roughly 1,500 to 2,000 hours of study. That's my estimate from typical course lengths, not a measured figure. At 20 minutes a day, that's about 120 hours a year, so twelve years or more. Lojban alone, from zero to holding a slow conversation, is probably 300 to 500 hours: two to four years at 20 minutes a day.

Reviews also compete with new material. Every card you learn comes back for review, and with many subjects that load can fill a 20-minute session by itself. So the engine needs a daily cap on new material, and you should run one new-material course at a time, with older courses kept alive through review only.

This doesn't make the plan wrong. It means order and focus matter, and longer sessions on some days speed everything up. The app will show a realistic projected date for each course from your actual pace, so you can decide with real numbers.

## THE LEARNING METHOD

*One queue, many kinds of practice.* Every subject feeds one spaced-review queue scheduled by FSRS-7 through ts-fsrs. Spaced retrieval is the best-supported technique in learning research, and it works for vocabulary, grammar, syntax and proof rules alike. Cards aren't just question-and-answer pairs. There are recall cards, fill-the-gap cards, production cards graded by a real checker, listening cards, reading cards, code exercises graded by tests, proof exercises graded by the proof checker, and timed drills.

*Teach, then mix.* Each new idea gets a short explicit lesson and a few worked examples first. Only then does it join the review queue, where it's mixed with everything else. Research supports mixing for retention, but for grammar it only helps once you already know each pattern a little.

*Graded by the real thing.* Lojban goes through the camxes parser. Python, JavaScript and Prolog code runs against tests inside the app. Logic proofs go through the app's own proof checker. Rust runs through the Rust Playground when you're online. A wrong answer shows exactly what failed, immediately, because fast explicit feedback is what makes practice turn into learning.

*Speed is trained separately.* Knowing a rule and using it without thinking are different skills. Timed drills (read a Lojban sentence, translate at speed, recall a library function, apply a proof rule) push what you know toward automatic. The app tracks your answer time, and cards you answer slowly come back sooner even when you got them right.

*Cut out English where it helps.* For Lojban: describe pictures and scenes, place-structure drills with pictures, a daily one-line journal checked by the parser, and Lojban-to-Lojban definition cards. For code and logic, the equivalent is solving from a problem statement rather than translating a recipe.

*Connections are taught, not just shown.* Bridge lessons and projects (listed below) use two or more subjects at once. The concept map shows where each idea sits and what it connects to.

*The daily session.* The app builds a session for the time you have. For 20 minutes, roughly: reviews due across all courses, mixed (about 8 minutes); the next lesson or new items in your active course (about 9 minutes); one production task, such as a Lojban journal line or a short program (about 3 minutes). A longer day adds more new material and project time. A short gap on the phone gives reviews only. Skipped days are fine: FSRS reschedules, and the app spreads a backlog over several days instead of dumping it on you.

*Progress, honestly measured.* Retention rate (from FSRS), words and concepts known, sentences and programs produced that passed the checker, minutes of speaking practice, and per-course progress through the syllabus with a projected finish date. No streaks.

## WHAT GOES IN v1 (LOJBAN)

v1 ends at BRIEF.md's original done list, with the engine built general enough that other courses plug in later.

*Engine.* An installable offline web app; the review queue on FSRS-7; full history kept as a log that is only ever added to; backup export and import; sync between laptop and iPhone through Supabase; the daily session builder; the progress page; and a first version of the concept map.

*Lojban lessons.* About 40 short lessons from zero, covering everything in la karda's nine parts: sounds and spelling, then core grammar, conversation, sumti and selbri manipulation, subordination, time, prepositions and the extras. Written in the app's own words, because la karda has no license, with links to la karda, the Wave Lessons and CLL. Teaching follows the modern "terminator-later" style from Lojban for Beginners. Vocabulary comes in frequency order from the public-domain lists and the lensisku dictionary.

*Writing.* Free writing and translation checked live by the parser, with the parse explained in plain language, a word-by-word gloss, and a clear note that the parser checks grammar, not meaning. Production cards use the same checker.

*Reading and listening.* Graded reading from Lojban for Beginners (CC BY), CLL excerpts and Tatoeba sentences that pass the parser, with tap-to-gloss on every word. Each source is labeled. Every bundled sentence gets eSpeak audio, generated at build time and stored in the app, so it plays offline.

*Speaking.* Pronunciation lessons; shadowing; record-and-compare (hear the model, record yourself, hear both back to back, with stressed syllables marked); and a self-check of the sounds English speakers usually get wrong. There's no automatic pronunciation score, because no in-browser recognizer is reliable enough yet (see RESEARCH.md).

*Conversation, free version.* The copy-and-paste bridge to the Claude app on your subscription: the app writes the prompt, you chat in Claude, and you paste Claude's replies back to be parsed and glossed. A real in-app AI partner waits for your OK on API costs.

*Waits for later.* An automatic pronunciation score; an in-app AI partner on the API; a personal FSRS model trained on your own history (worth it after a few months of reviews); and the other courses.

## THE OTHER COURSES AND THEIR ORDER

Each course is its own milestone and starts with a full syllabus for your approval. Proposed order, with the reason for each:

Course 1: Lojban (v1). Your first priority, and it gives the engine its first real content.

Course 2: First-order logic, from forall x. Lojban is built on predicate logic, so learning both together reinforces each one: a Lojban bridi is a predicate with arguments. It needs no programming, and every later logic, Prolog and AI course depends on it.

Course 3: Python, from Think Python. The friendliest first programming language, it runs offline through Pyodide, and AI and NLP need it.

Course 4: Prolog, from Learn Prolog Now! and The Power of Prolog. By now you know logic and basic programming, so Prolog makes sense as logic you can run. Its grammar rules (DCGs) let you parse Lojban yourself.

Course 5: JavaScript, from Eloquent JavaScript. Quick to learn as a second language, and it's what the app itself is written in, so you can read and change your own tool.

Course 6: Metalogic, with set theory and computability, from Open Logic. Needs first-order logic and some comfort with proofs; Python helps with the computability parts.

Course 7: Higher-order logic and type theory. Scope below. It comes after metalogic so you know what changes when you move beyond first-order logic.

Course 8: Rust, from the Rust Book and Rustlings. The hardest language. It comes after two other languages and after type theory, which explains the ideas behind its type system.

Course 9: Artificial intelligence, from Poole & Mackworth and AIPython. Needs Python, logic and Prolog. Covers search, knowledge representation, reasoning under uncertainty, planning and machine learning, symbolic and statistical side by side.

Course 10: Natural language processing, from Jurafsky & Martin plus Zero to Hero. Needs Python, AI and machine-learning basics. Uses Lojban as clean test material next to English.

Optional fields you pick (see QUESTIONS) slot in after what they depend on: formal semantics after 7, probability and the math for machine learning before 9, automata and formal languages after 6, algorithms after 3.

*What "higher-order logic" should cover.* In order: (a) the lambda calculus, meaning functions as the basic building block, reduction, and encoding data as functions; (b) the simply typed lambda calculus and why types stop paradoxes; (c) higher-order logic as Church's simple type theory: quantifying over properties and functions, what you gain in expressiveness, and what you lose (no complete proof system under the standard semantics, which links back to metalogic); (d) the Curry–Howard correspondence: proofs are programs and propositions are types; (e) dependent type theory in Lean 4: writing real checked proofs in a proof assistant; (f) connections: how formal semantics builds meanings with typed lambda terms, and how Rust's generics and traits relate to type theory. Exercises in (a) to (d) are checked offline by the app's own small checker. Exercise (e) needs Lean online or on your laptop.

## BRIDGE PROJECTS

Ordered so each uses only what came before.

After first-order logic: translate Lojban sentences into logic by hand. The app checks your formula against the answer on thousands of small test worlds.

After Python: a Lojban glosser and place-structure quiz generator built on the real dictionary file.

After Prolog: a Lojban-to-logic translator for a growing part of the grammar, written with DCGs. Inputs are confirmed by camxes; outputs are tested against expected formulas.

After JavaScript: a proof checker for propositional logic, tested against the app's own checker on a set of right and wrong proofs.

After metalogic: truth tables, a model checker and a small resolution theorem prover in Python, then a Prolog interpreter written in Prolog. This is where the limits of automated reasoning stop being abstract.

After higher-order logic: an interpreter and type checker for the simply typed lambda calculus. If you pick formal semantics, it then computes meanings for a slice of Lojban.

After Rust: a Lojban parser in Rust for a growing subset, tested by checking that it agrees with camxes on every corpus sentence in that subset.

After AI: a Prolog knowledge base filled from Lojban sentences that answers Lojban questions (`ma`).

After NLP: an n-gram language model, then a tiny transformer, trained on the Lojban corpus. The test is what share of the sentences each one generates pass the parser, a direct, measurable comparison of the statistical and neural approaches against grammar rules.

Capstone: a Lojban conversation agent that parses what you say, turns it into logic, reasons over a Prolog knowledge base, and answers in grammatical Lojban, with an optional language-model front end that the parser gates.

## THE CONCEPT MAP

Each course lists its concepts with IDs, which lessons teach them, and links to concepts in other courses: "needs," "is the same idea as" and "is used by." The app draws these as a map, colors what you know (from your review data), and lets you jump to a lesson from any node. A test in `npm run check` fails if any link points at a concept or lesson that doesn't exist, or if a course concept is missing from the map.

## TECH STACK, IN PLAIN LANGUAGE

*The app.* A website that installs like an app and works offline (a "progressive web app"). Built with TypeScript, React and Vite, the most widely used tools for this, which means future build sessions make fewer mistakes. Data lives on each device in the browser's database (IndexedDB, through Dexie).

*Your history can't be lost by a merge.* Every review is saved as a permanent record that is never edited, only added to, and your card schedules are recomputed from those records. Syncing two devices means combining their records, which can't overwrite anything. The backup file is the same records in one file; importing it combines rather than replaces.

*Sync.* A free Supabase project stores the review records. You sign in with an emailed link (no password). Database rules make the records readable only by you. The free tier pauses after a week without use; the app keeps working offline when it's paused, and unpausing is one click. On iPhone, install the app to the home screen, which also protects its data from Safari's automatic cleanup of rarely used sites.

*Checkers.* camxes for Lojban, Pyodide for Python, the browser for JavaScript, SWI-Prolog's WebAssembly build for Prolog, the app's own checkers for logic proofs and the lambda calculus, the Rust Playground for Rust (online only), and Lean for the dependent-types unit (online or on your laptop). Heavy runtimes load only when a course needs them, then stay cached for offline use.

*Audio.* eSpeak NG generates Lojban audio during the build, and the files are committed to the repo. A test checks that every bundled sentence has a matching audio file. eSpeak itself doesn't ship in the app.

*Hosting.* GitHub Pages, free, once the repo is public, deployed automatically on every push to main.

*What `npm run check` proves.* Unit tests for the scheduler, storage, sync merging and each checker. A known-good and known-bad Lojban sentence suite. Content tests: every bundled Lojban sentence parses; every bundled program passes its tests (Python through Pyodide, Prolog through SWI-Prolog WebAssembly, JavaScript in Node, Rust through cargo); every bundled proof checks; every concept-map link resolves; every sentence has audio. Then the production build, and a short browser test of the main screens. CI allows ten minutes, so the slow parts run in parallel and Lean is kept out of CI unless it fits.

## WEAK SPOTS, RISKS AND ASSUMPTIONS

The parser checks grammar, not meaning. A grammatical sentence can still say the wrong thing, and the app can't catch that without a trusted answer to compare against.

Synthetic audio only. eSpeak is accurate but robotic, and no freely licensed human Lojban recordings exist. Your listening skills will be tuned to a machine voice until you hear real speakers, for example in community videos.

No automatic pronunciation score. You judge yourself in record-and-compare. A real scorer is a v2 experiment.

I haven't read the 2026 paper on how AI models do at Lojban (blocked from here). Until I have, all AI Lojban is untrusted. That's the plan anyway, but the numbers would decide whether a paid AI partner is worth it.

Rust exercises need the internet, and they rely on the Rust Playground, a free community service with no uptime promise. If it disappears, Rust moves to your laptop.

Lean proofs can't be graded inside the app. Those exercises are self-reported unless you run Lean on your laptop.

"Explain this code or proof" cards can't be graded automatically. You compare against a model answer.

The lesson text is mine. la karda and the Wave Lessons can't be copied, so the Lojban lessons are written fresh and checked by the parser, but nobody fluent has reviewed them. If you want, the community (the Lojban Discord or forums) could review them later.

Supabase's free tier could change its terms. The backup file is the safety net.

The time estimates are rough guesses from typical course lengths.

Assumed: Safari on iPhone and Chrome or Edge on the Windows laptop; standard Lojban grammar only; no paid services without your OK.

## MILESTONES

Each milestone is runnable in its own fresh session, ends with `bash scripts/check.sh` passing and screenshots for you, and is tracked in `PLAN.md` and `PROGRESS.md`. Those get created once you approve this doc.

M1, engine skeleton: the installable offline app, storage as a permanent review log, FSRS-7 reviews, backup export and import, the check pipeline, and deploys to GitHub Pages.

M2, Lojban writing: camxes in the app, the plain-language parse view, the glosser, and the known-good and known-bad sentence suite.

M3, Lojban part 1: sounds lessons, the audio pipeline, record-and-compare and shadowing, the first half of the lesson path, and vocabulary and place-structure cards.

M4, Lojban part 2: the rest of la karda's coverage, graded reading and listening with tap-to-gloss, the "think in it" drills, timed drills, and the Claude copy-and-paste bridge.

M5, v1 finish: Supabase sync, the progress page, the first concept map, the README for you, and the list of what isn't done. That completes BRIEF.md's v1 done list.

M6 onward: one milestone per course in the order above, each starting with a syllabus for your approval and ending with its capstone, with bridge projects inside the course that unlocks them.
