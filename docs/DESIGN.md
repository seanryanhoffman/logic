# Design: one learning engine, first-order logic first

Revised draft for Sean's sign-off, 2026-12-18. Nothing gets built until you approve it. Sources and license checks are in `docs/RESEARCH.md`; your decisions are recorded at the end of `BRIEF.md` (Addendum 3). The parts I'm least sure about are under WEAK SPOTS.

## THE TIME PICTURE

Eighteen courses, from first-order logic to AI, come to roughly 2,000 to 2,500 hours of study. That's my estimate from typical course lengths, not a measured figure. At 20 minutes a day (about 120 hours a year), it's well over a decade, and longer study days shorten it. You've said that's fine, and it works with the build: each course gets built just before you reach it. Building a course takes a handful of sessions; learning it takes months, so the content stays ahead of you.

Two things keep it workable day to day. First, one new-material course at a time; earlier courses stay alive through review only. Second, a daily cap on new cards, so reviews from many subjects never crowd out the whole session. The app shows a projected finish date for each course from your real pace.

## THE LEARNING METHOD

*One queue, many kinds of practice.* Every subject feeds one spaced-review queue scheduled by FSRS-7, through the ts-fsrs library. Spaced retrieval is the best-supported technique in learning research, and it works for vocabulary, grammar, syntax and proof rules alike. Cards come in many kinds: recall, fill-the-gap, production graded by a real checker, listening, reading, code graded by tests, proofs graded by the proof checker, and timed drills.

*Teach, then mix.* Each new idea gets a short explicit lesson and worked examples first. Only then does it join the review queue, where it's mixed with everything else. Mixing helps retention, but for grammar the evidence says it only helps once you already know each pattern a little.

*Graded by the real thing.* Logic proofs go through the app's proof checker. Lojban goes through the camxes parser. Prolog, Python and JavaScript code runs against tests inside the app. Rust runs through the Rust Playground when you're online. A wrong answer shows exactly what failed, immediately.

*Speed is trained separately.* Knowing a rule and using it without thinking are different skills. Timed drills push what you know toward automatic: name the proof rule, translate the sentence, recall the library function. The app tracks answer time, and cards you answer slowly come back sooner even when you got them right.

*Cut out English where it helps.* For Lojban: describe pictures and scenes, place-structure drills, a daily one-line journal checked by the parser, and definition cards written in Lojban. For code and logic: solve from the problem itself, not from a recipe to translate.

*Read other people's work.* Every course includes "find the mistake" cards: a flawed proof, a buggy program, an ungrammatical sentence. These train reading and reasoning, and the checker confirms your fix.

*Connections are taught, not just shown.* Bridge lessons and projects use two or more subjects at once, and the concept map shows where each idea sits.

*The daily session.* The app builds a session for the time you have. For 20 minutes, roughly: mixed reviews across all courses (about 8 minutes), the next lesson or new items in your active course (about 9 minutes), and one production task, like a proof, a program or a Lojban journal line (about 3 minutes). Longer days add new material and project time. A short gap on the phone gives reviews only. Skipped days are fine: FSRS reschedules, and the app spreads any backlog over several days.

*Progress, honestly measured.* Retention rate, concepts and words known, proofs, programs and sentences produced that passed the checker, minutes of speaking practice, and progress through each syllabus with a projected finish date. No streaks.

## THE COURSE SEQUENCE

Your order, with the added fields placed after whatever they depend on. Each course is its own milestone and starts with a full syllabus for your approval. The first-order logic syllabus is below, so you can approve it with this doc and nothing waits.

Course 1: First-order logic, from forall x: Calgary (CC BY 4.0). Everything else in the logic, Prolog, semantics and AI chain rests on it, and it makes Lojban's grammar make sense from day one.

Course 2: Lojban. The original v1 done list in BRIEF.md applies here. A Lojban sentence is a predicate with places, so the previous course pays off immediately.

Course 3: Prolog, from Learn Prolog Now! and The Power of Prolog. It's your first programming language, so this course teaches programming basics from zero (running code, reading errors, recursion) through Prolog, which is logic you can run. Its grammar rules (DCGs) let you parse Lojban yourself.

Course 4: Python, from Think Python. The general-purpose language for everything later, including NLP and AI. Runs offline in the app.

Course 5: Algorithms and data structures, from Erickson's Algorithms (CC BY 4.0), taught in Python. It's what turns "can write code" into "can build real things," and every later language uses it.

Course 6: JavaScript, from Eloquent JavaScript. A quick third language, and it's what the app is written in, so you can read and change your own tool.

Course 7: Rust, from the Rust Book and Rustlings. The hardest language, taken once you have three behind you.

Course 8: Automata and formal languages: regular expressions, grammars, parsing and machines. It explains how parsers like camxes and Prolog's DCGs work, and it's the on-ramp to computability.

Course 9: Metalogic, with set theory and computability, from Open Logic (CC BY 4.0, same notation as forall x). Soundness, completeness, Turing machines, undecidability, incompleteness: what logic, and so AI, can and can't do.

Course 10: Modal and non-classical logic: modal, temporal and intuitionistic logic. forall x has a modal logic part to start from, and Open Logic covers the rest. It connects to Lojban tenses, to AI reasoning about knowledge, and through intuitionistic logic to type theory.

Course 11: Higher-order logic and type theory. Your order didn't name this one, but it was in Addendum 1, so I placed it after metalogic and modal logic, which it builds on. Scope below.

Course 12: Linguistics: sounds, word structure, syntax, meaning and pragmatics. Placed here because formal semantics and NLP are where it pays off. You'll have Lojban as a contrast case for every topic.

Course 13: Formal semantics, from Coppock & Champollion's Invitation to Formal Semantics (free online; license still to confirm). It turns sentences into typed logic. This is the main bridge between Lojban, logic, linguistics and NLP, and it needs Course 11's lambda calculus.

Course 14: Philosophy of language: Frege on sense and reference, Russell on descriptions, Tarski on truth, Kripke on names and necessity, Grice on implicature. It comes after semantics and modal logic, which make these arguments precise. Mostly reading, with checked exercises where the ideas can be formalized.

Course 15: Probability and statistics. Machine learning is built on it. Exercises run in Python.

Course 16: Math for machine learning: the linear algebra and calculus that neural networks use, from Axler's Linear Algebra Done Right (open access) and d2l.ai. Taught through code.

Course 17: NLP, from Jurafsky & Martin plus Zero to Hero. It covers the machine-learning basics it needs (classifiers, neural networks, transformers), since it comes before AI in your order.

Course 18: AI, from Poole & Mackworth and AIPython. Search, knowledge representation, reasoning under uncertainty, planning and agents, with symbolic and statistical methods side by side. It ties every earlier course together.

*What "higher-order logic" covers (Course 11).* In order: (a) the lambda calculus: functions as the basic building block, reduction, and data encoded as functions; (b) the simply typed lambda calculus, and why types stop paradoxes; (c) higher-order logic as Church's simple type theory: quantifying over properties and functions, what you gain, and what you lose (no complete proof system under standard semantics, which links back to Course 9); (d) Curry–Howard: proofs are programs and propositions are types; (e) dependent type theory in Lean 4: real proofs in a proof assistant; (f) connections to formal semantics (Course 13) and to Rust's generics and traits (Course 7). The app's own checker grades (a) to (d) offline. Part (e) uses Lean, so it's online or on your laptop.

## COURSE 1 SYLLABUS: FIRST-ORDER LOGIC (FOR YOUR APPROVAL)

It follows forall x: Calgary (the October 2026 edition), parts I to VII, plus a bridge unit. Estimated 60 to 90 hours.

Unit 1, arguments and validity: what logic studies, valid versus sound, consistency.

Unit 2, symbolizing in truth-functional logic: the five connectives, writing English in logic, use versus mention.

Unit 3, truth tables: complete and partial tables, tautologies, equivalence, satisfiability, shortcuts.

Unit 4, natural deduction for truth-functional logic: the basic rules, proof strategy, derived rules.

Unit 5, the language of first-order logic: predicates, names, quantifiers, nested quantifiers, identity, definite descriptions.

Unit 6, interpretations: truth in a model, building counter-models, properties of relations.

Unit 7, natural deduction for first-order logic: quantifier rules, quantifier conversion, identity rules.

Unit 8, bridge to Lojban: predicates with numbered places (`klama` is "x1 goes to x2 from x3 via x4 by means of x5"), Lojban's quantifiers and variables (`ro`, `su'o`, `da`), and simple Lojban sentences read as logic.

Exercise types: symbolization (checked by comparing your formula with the answer on many small models); truth tables (checked cell by cell); proofs (checked line by line by the proof checker, which tells you which line breaks which rule); counter-models (the checker confirms your model makes the premises true and the conclusion false); "find the mistake" in a flawed proof; and timed drills (name the rule, evaluate the formula).

Capstone: a proof set of about 30 natural-deduction proofs, from easy to hard, plus 40 English-to-logic translations and 10 counter-model problems, all machine-checked.

## WHAT v1 MEANS NOW

BRIEF.md's v1 done list still applies, to the Lojban course. Because first-order logic now comes first, v1 is reached after the engine, the logic toolkit and Course 1. The engine parts of that list (installable, offline, FSRS, full history, backup, `npm run check` in CI) arrive in the first milestone anyway.

*Lojban course contents.* About 40 short lessons from zero, covering everything in la karda's nine parts. They're written in the app's own words, because la karda has no license, and link to la karda, the Wave Lessons and CLL. Teaching uses the modern "terminator-later" style from Lojban for Beginners. Vocabulary comes in frequency order. Writing practice is checked live by the parser, with a plain-language parse view, a word-by-word gloss, and a clear note that the parser checks grammar, not meaning. Graded reading and listening come from Lojban for Beginners, CLL excerpts and Tatoeba sentences that pass the parser, with tap-to-gloss and eSpeak audio. Speaking practice is pronunciation lessons, shadowing and record-and-compare. Conversation, for free, is the copy-and-paste bridge to the Claude app on your subscription.

*Waits for later.* An automatic pronunciation score, a paid in-app AI partner (needs your OK on cost, and a test of current models first, see WEAK SPOTS), and a personal FSRS model trained on your own history (worth it after a few months of reviews).

## BRIDGE PROJECTS

Each one is placed in the course that unlocks it, so it uses only what you've learned.

In Course 2 (Lojban): translate Lojban sentences into logic by hand, checked on small models.

In Course 3 (Prolog): a family-tree and word-relations knowledge base, then a Lojban-to-logic translator for a growing part of the grammar, written with DCGs. Inputs are confirmed by camxes; outputs are tested against expected formulas.

In Course 4 (Python): a Lojban glosser and place-structure quiz generator built on the real dictionary file.

In Course 6 (JavaScript): a proof checker for truth-functional logic, tested against the app's own checker on a set of right and wrong proofs.

In Course 7 (Rust): a Lojban parser for a subset of the grammar, tested by checking that it agrees with camxes on every corpus sentence in that subset.

In Course 8 (automata): a regular-expression engine and a small parser generator; compare your grammar's behavior with camxes.

In Course 9 (metalogic): truth tables, a model checker and a resolution theorem prover in Python, then a Prolog interpreter written in Prolog.

In Course 11 (higher-order logic): an interpreter and type checker for the simply typed lambda calculus.

In Course 13 (semantics): extend that interpreter to compute meanings for a slice of Lojban and English.

In Course 17 (NLP): an n-gram language model, then a tiny transformer, trained on the Lojban corpus. The test is what share of their generated sentences pass the parser, a direct, measured comparison of statistics and neural networks against grammar rules.

In Course 18 (AI), the capstone of everything: a Lojban conversation agent that parses what you say, turns it into logic, reasons over a Prolog knowledge base, and answers in grammatical Lojban, with an optional language-model front end that the parser gates.

## THE CONCEPT MAP

Each course lists its concepts with IDs, which lessons teach them, and links to other courses' concepts: "needs," "is the same idea as" and "is used by." The app draws these as a map, colors what you know (from your review data), and jumps to a lesson from any node. A test in `npm run check` fails if any link points at a concept or lesson that doesn't exist, or if a course concept is missing from the map.

## TECH STACK, IN PLAIN LANGUAGE

*The app.* A website that installs like an app and works offline, built with TypeScript, React and Vite. These are the most widely used tools for this, which means future build sessions make fewer mistakes. Data lives on each device in the browser's database (IndexedDB, through Dexie).

*Your history can't be lost by a merge.* Every review is saved as a permanent record that is never edited, only added to, and card schedules are recomputed from those records. Syncing two devices means combining their records, which can't overwrite anything. The backup file is the same records in one file, and importing it combines rather than replaces.

*Sync.* A free Supabase project stores the review records. You sign in with an emailed link, no password, and database rules make the records readable only by you. The free tier pauses after a week without use. The app keeps working offline while it's paused, and unpausing is one click. On iPhone, add the app to your home screen; that also protects its data from Safari's automatic cleanup.

*Checkers.* The app's own proof checker and model checker for logic (and later the lambda calculus); camxes for Lojban; SWI-Prolog's WebAssembly build for Prolog; Pyodide for Python; the browser for JavaScript; the Rust Playground for Rust; and Lean for the dependent-types unit. Heavy runtimes load only when a course needs them and then stay cached for offline use.

*Online-only exercises (my call, as you asked).* Rust exercises run through the Rust Playground when you're online. Offline, the app saves your answer and runs it when you reconnect. Rust projects run on your laptop with the real Rust tools, which I'll walk you through installing when Course 7 starts. Lean works the same way: the Lean web editor when online, Lean on your laptop for the bigger proofs. Neither blocks anything before Course 7.

*Entering proofs and logic symbols on a phone.* A tap keyboard for the logic symbols and a line-by-line proof editor, designed for the iPhone first.

*Audio.* eSpeak NG generates the Lojban audio during the build, and the files are committed. A test checks that every bundled sentence has a matching audio file.

*Hosting.* GitHub Pages, free, deployed automatically on every push to main once the repo is public.

*What `npm run check` proves.* Unit tests for the scheduler, storage, sync merging and every checker. A known-good and known-bad suite for the proof checker and for Lojban. Content tests: every bundled proof checks, every bundled Lojban sentence parses, every bundled program passes its tests, every concept-map link resolves, and every sentence has audio. Then the production build and a short browser test of the main screens. CI allows ten minutes, so slow parts run in parallel.

## WEAK SPOTS, RISKS AND ASSUMPTIONS

The proof checker and the course text are mine. The rules come straight from forall x and get tested against the book's own proofs, but a bug in the checker would mark a right proof wrong, or a wrong one right. The checker's test suite is the defense, and a wrong grade you can't explain is a bug to report.

Checking whether two formulas mean the same can't be fully automated. The app tests them on many small models: any difference proves your answer wrong, and no difference is strong evidence, not proof, that it's right. The app says which of the two it is.

The Lojban parser checks grammar, not meaning.

AI and Lojban: now read. The 2026 paper (Tan et al., TMLR) and the benchmark it builds on show older models (GPT-3.5 through o4-mini) writing confident, wrong explanations of Lojban grammar. With no reference material, a model scored 48% on two-way grammar judgments, about chance. With the right dictionary entries and CLL sections provided, it scored 66%. Current Claude models weren't tested. So: AI Lojban is always parser-gated, AI explanations of grammar are never shown as authoritative, and before any paid AI partner, a small test measures current models first. Details in RESEARCH.md.

Synthetic audio only. eSpeak is accurate but robotic, and no freely licensed human Lojban recordings exist.

No automatic pronunciation score; you judge yourself in record-and-compare.

Rust exercises rely on the Rust Playground, a free community service with no uptime promise.

Lean proofs can't be graded inside the app.

"Explain this" cards can't be graded automatically; you compare with a model answer.

Philosophy of language is the least checkable course. Where an argument can't be formalized, review is self-graded.

Formal semantics' main textbook has no confirmed license yet. If it isn't open, the course links to it and uses its own exercises.

Supabase's free tier could change its terms. The backup file is the safety net.

The time estimates are rough.

Assumed: Safari on iPhone, Chrome or Edge on the Windows laptop, standard Lojban grammar only, and no paid services without your OK.

## MILESTONES

Each milestone runs in its own fresh session, ends with `bash scripts/check.sh` passing and screenshots for you, and is tracked in `PLAN.md` and `PROGRESS.md`. Those get written once you approve this doc.

M1, engine skeleton: the installable offline app, the review log, FSRS-7 reviews, the daily session builder, backup export and import, the check pipeline, and deploying to GitHub Pages.

M2, logic toolkit: the formula parser, the symbol keyboard, the truth-table checker, the model checker for translations and counter-models, and the proof checker for both logics, each with its test suite.

M3, Course 1 part 1: Units 1 to 4. You can start studying here.

M4, sync and progress: Supabase sign-in and sync, and the progress page with projected dates. This comes early because by now you're studying on two devices.

M5, Course 1 part 2: Units 5 to 8, the capstone proof set, and the first version of the concept map.

M6, Lojban writing: camxes in the app, the plain-language parse view, the glosser, and the known-good and known-bad sentence suite.

M7, Lojban part 1: sounds lessons, the audio pipeline, record-and-compare and shadowing, the first half of the lessons, and vocabulary and place-structure cards.

M8, Lojban part 2: the rest of la karda's coverage, reading and listening with tap-to-gloss, "think in it" and timed drills, the Claude copy-and-paste bridge, your README, and the list of what isn't done. This completes BRIEF.md's v1 done list.

M9 onward: one milestone per course, in the order above. Each starts with a syllabus for your approval and ends with its capstone.
