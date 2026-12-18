# Design: one learning engine, first-order logic first

Third draft for Sean's sign-off, 2026-12-18. Nothing gets built until you approve it. Sources and license checks are in `docs/RESEARCH.md`; your decisions are recorded in `BRIEF.md` Addendum 3. This draft folds in Addendum 4 (Rattle replaces Rust) and Addendum 5 (how computers work, Linux, and using computers well). The parts I'm least sure about are under WEAK SPOTS.

## THE TIME PICTURE

Twenty main courses, from first-order logic to AI, plus a small side lane of everyday computer skills, come to roughly 2,300 to 3,000 hours of study, more if you add optional topics. That's my estimate from typical course lengths, not a measured figure. At 20 minutes a day (about 120 hours a year), it's well over a decade, and longer study days shorten it. You've said that's fine, and it works with the build: each course gets built just before you reach it. Building a course takes a handful of sessions; learning it takes months, so the content stays ahead of you.

Two things keep it workable day to day. First, one main course with new material at a time; earlier courses stay alive through review only. The one exception is the computer-skills side lane, which runs alongside the first two courses in small doses. Second, a daily cap on new cards, so reviews from many subjects never crowd out the whole session. The app shows a projected finish date for each course from your real pace.

## THE LEARNING METHOD

*One queue, many kinds of practice.* Every subject feeds one spaced-review queue scheduled by FSRS-7, through the ts-fsrs library. Spaced retrieval is the best-supported technique in learning research, and it works for vocabulary, grammar, syntax, commands and proof rules alike. Cards come in many kinds: recall, fill-the-gap, production graded by a real checker, listening, reading, code graded by tests, proofs graded by a proof checker, chips graded by a simulator, shell tasks graded inside a sandbox, and timed drills.

*Teach, then mix.* Each new idea gets a short explicit lesson and worked examples first. Only then does it join the review queue, where it's mixed with everything else. Mixing helps retention, but for grammar the evidence says it only helps once you already know each pattern a little.

*Graded by the real thing.* Logic proofs go through the app's proof checker. Lojban goes through the camxes parser. Prolog, Python and JavaScript code runs against tests inside the app. Chips you design run against the course's own test scripts in a hardware simulator inside the app. Shell tasks run in a small Linux computer simulated inside the app, and a hidden script checks the result. Rattle programs and AnTT proofs go to a Linux runner (your laptop or a cloud machine) and come back either verified or with the exact goal that didn't prove. A wrong answer shows exactly what failed, immediately.

*Speed is trained separately.* Knowing a rule and using it without thinking are different skills. Timed drills push what you know toward automatic: name the proof rule, translate the sentence, recall the command or library function. The app tracks answer time, and cards you answer slowly come back sooner even when you got them right.

*Cut out English where it helps.* For Lojban: describe pictures and scenes, place-structure drills, a daily one-line journal checked by the parser, and definition cards written in Lojban. For code and logic: solve from the problem itself, not from a recipe to translate.

*Read other people's work.* Every course includes "find the mistake" cards: a flawed proof, a buggy program, an ungrammatical sentence, a broken chip. These train reading and reasoning, and the checker confirms your fix.

*Connections are taught, not just shown.* Bridge lessons and projects use two or more subjects at once, and the concept map shows where each idea sits.

*Break things only where it's safe.* Anything destructive or system-level (deleting files, changing permissions, installing software, running as administrator) is practised only in the app's Linux sandbox, which resets to a clean state with one tap. Lessons that touch your real laptop are written as plain numbered steps, and the app warns you, in a box you have to tick, before any step that's hard to undo.

*The daily session.* The app builds a session for the time you have. For 20 minutes, roughly: mixed reviews across all courses (about 8 minutes), the next lesson or new items in your active course (about 9 minutes), and one production task, like a proof, a program or a Lojban journal line (about 3 minutes). While the side lane is running, it takes about 3 of the 9 new-material minutes. Longer days add new material and project time. A short gap on the phone gives reviews only. Skipped days are fine: FSRS reschedules, and the app spreads any backlog over several days.

*Progress, honestly measured.* Retention rate, concepts and words known, proofs, programs, chips and sentences produced that passed the checker, minutes of speaking practice, and progress through each syllabus with a projected finish date. No streaks.

## THE COURSE SEQUENCE

Your order, with the added fields placed after whatever they depend on. Each course is its own milestone and starts with a full syllabus for your approval. The first-order logic syllabus is below, so you can approve it with this doc and nothing waits.

*The side lane: computer skills and the command line.* It starts on day one, alongside Courses 1 and 2, at about 3 minutes a day, so the practical basics come early, as Addendum 5 asks. Estimated 40 to 60 hours. It starts from zero: files and folders, what an operating system and a program are, keyboard shortcuts, finding things, installing software safely on Windows, passwords, a password manager, two-factor sign-in and spotting phishing, and backups. Then the command line in the app's Linux sandbox: moving around, files, pipes, permissions, processes, text tools and small scripts, from The Missing Semester (CC BY-NC-SA, so lessons in our own words with links) and The Linux Command Line. It ends with the one lesson on your real laptop that everything later needs: installing WSL (Linux inside Windows), step by step, with warnings. Git, if you choose it, goes at the end of the lane.

Course 1: First-order logic, from forall x: Calgary (CC BY 4.0). Everything else in the logic, Prolog, semantics and AI chain rests on it, and it makes Lojban's grammar make sense from day one.

Course 2: Lojban. The original v1 done list in BRIEF.md applies here. A Lojban sentence is a predicate with places, so the previous course pays off immediately. Once the core course is done, a light Lojban fluency track (reading, journal, listening) keeps going in the daily session.

Course 3: Prolog, from Learn Prolog Now! and The Power of Prolog. It's your first programming language, so this course teaches programming basics from zero (running code, reading errors, recursion) through Prolog, which is logic you can run. Its grammar rules (DCGs) let you parse Lojban yourself.

Course 4: Python, from Think Python. The general-purpose language for everything later, including NLP and AI. Runs offline in the app.

Course 5: Algorithms and data structures, from Erickson's Algorithms (CC BY 4.0), taught in Python. It's what turns "can write code" into "can build real things," and every later language uses it.

Course 6: How computers work, from gates to a CPU: Nand2Tetris part 1. You build every chip of a working computer, starting from a single NAND gate, through adders, memory and a CPU, then write programs in its machine language and build an assembler in Python. Every chip is graded by the course's own test scripts in the Nand2Tetris simulator, which is open source (MIT) and runs inside the app. It goes here because logic gates are truth-functional logic from Course 1, the assembler needs Python, and the next language and everything about operating systems make more sense once you know what a CPU actually does.

Course 7: JavaScript, from Eloquent JavaScript. A quick third language, and it's what the app is written in, so you can read and change your own tool.

Course 8: Automata and formal languages: regular expressions, grammars, parsing and machines. It explains how parsers like camxes and Prolog's DCGs work, and it's the on-ramp to computability.

Course 9: Metalogic, with set theory and computability, from Open Logic (CC BY 4.0, same notation as forall x). Soundness, completeness, Turing machines, undecidability, incompleteness: what logic, and so AI, can and can't do.

Course 10: Modal and non-classical logic: modal, temporal and intuitionistic logic. forall x has a modal logic part to start from, and Open Logic covers the rest. It connects to Lojban tenses, to AI reasoning about knowledge, and through intuitionistic logic to type theory.

Course 11: Higher-order logic and type theory. Placed after metalogic and modal logic, which it builds on. Scope below. Its last unit uses AnTT, the proof assistant inside Rattle, so it doubles as the on-ramp to Course 13.

Course 12: Operating systems and Linux internals, from Operating Systems: Three Easy Pieces (free online, link only). Processes, scheduling, memory and virtual memory, threads and concurrency, files and storage, and how Linux does each, with exercises in the sandbox and the book's Python simulators. It teaches enough C to read the examples. It goes here because it needs the CPU from Course 6, and because the memory model it teaches is exactly what Rattle's ownership rules and its unsafe code are about.

Course 13: Rattle. Details in their own section below.

Course 14: Linguistics: sounds, word structure, syntax, meaning and pragmatics. Placed here because formal semantics and NLP are where it pays off. You'll have Lojban as a contrast case for every topic.

Course 15: Formal semantics, from Coppock & Champollion's Invitation to Formal Semantics (free online; license still to confirm). It turns sentences into typed logic. This is the main bridge between Lojban, logic, linguistics and NLP, and it needs Course 11's lambda calculus.

Course 16: Philosophy of language: Frege on sense and reference, Russell on descriptions, Tarski on truth, Kripke on names and necessity, Grice on implicature. It comes after semantics and modal logic, which make these arguments precise. Mostly reading, with checked exercises where the ideas can be formalized.

Course 17: Probability and statistics. Machine learning is built on it. Exercises run in Python.

Course 18: Math for machine learning: the linear algebra and calculus that neural networks use, from Axler's Linear Algebra Done Right (open access) and d2l.ai. Taught through code.

Course 19: NLP, from Jurafsky & Martin plus Zero to Hero. It covers the machine-learning basics it needs (classifiers, neural networks, transformers), since it comes before AI in your order.

Course 20: AI, from Poole & Mackworth and AIPython. Search, knowledge representation, reasoning under uncertainty, planning and agents, with symbolic and statistical methods side by side. It ties every earlier course together.

*What "higher-order logic" covers (Course 11).* In order: (a) the lambda calculus: functions as the basic building block, reduction, and data encoded as functions; (b) the simply typed lambda calculus, and why types stop paradoxes; (c) higher-order logic as Church's simple type theory: quantifying over properties and functions, what you gain, and what you lose (no complete proof system under standard semantics, which links back to Course 9); (d) Curry–Howard: proofs are programs and propositions are types; (e) dependent type theory in AnTT: real proofs in a proof assistant, the same one Rattle uses; (f) connections to formal semantics (Course 15) and to Rattle's contracts (Course 13). The app's own checker grades (a) to (d) offline, on the phone too. Part (e) runs on the Linux runner described below. I tested AnTT here: it checks a small beginner file in a twentieth of a second and shows the open goal clearly. I recommend it over Lean for this unit because what you learn carries straight into Rattle; Lean, which has more beginner material, is listed as optional reading.

## OPTIONAL COMPUTER TOPICS (YOUR PICK)

Addendum 5 asked for a bounded list. These are the related topics worth having, with my recommendation for each. Pick any; each becomes a course or a side-lane unit with its own syllabus.

Git and version control, from Pro Git (CC BY-NC-SA). Recommended, as the last part of the side lane. It's how every programmer saves and shares work, and it's how this app's own code is managed.

Networking: how the internet works, from packets and addresses up to the web, DNS and encryption in transit, from Computer Networks: A Systems Approach. Recommended, after Course 12. Exercises run in the sandbox.

Compilers and interpreters: Nand2Tetris part 2 (a virtual machine, a compiler and a tiny operating system for the computer you built), then Crafting Interpreters. Recommended, after Rattle. It completes the gates-to-programs picture and connects to automata, type theory and parsing Lojban.

Security and privacy in depth: how attacks work and how systems defend, beyond the everyday basics already in the side lane. Optional, after networking.

Databases and SQL. Optional, after Python. Useful, practical, and SQL is logic again (it's first-order logic over tables).

Web fundamentals: HTML, CSS and how websites are built. I'd fold this into the JavaScript course rather than make it separate.

C for systems programming. I'd fold the needed C into Course 12 rather than make it separate, since Rattle covers low-level programming with safety.

Not recommended: distributed systems, cloud administration and hardware repair. Real topics, but far from your goals.

## COURSE 13: RATTLE

*What it is.* Rattle is Anthropic's research language, released 2026-12-17: Rust-like code where each function can carry a contract (what it needs and what it promises), written in AnTT, and building the program also proves the contracts. It goes further than Rust: values must be used exactly once unless their type says otherwise, arithmetic and array access must be proven safe rather than checked at run time, and a panic stops the program. Its own documentation calls it a research preview, unmaintained, with known holes in the proof checker. That matters for a course: details in WEAK SPOTS.

*Placement.* You asked for it after Python, JavaScript and enough logic. I put it after Course 11 (it needs type theory to write contracts) and Course 12 (it needs the memory model to make ownership and unsafe code make sense). That's later than "enough logic" alone, but every earlier placement would mean teaching type theory and memory inside the Rattle course in a rush.

*Teaching from zero.* The Rattle guide assumes you know Rust, and the AnTT primer is written for AI agents, not people. So the course teaches everything itself, in this order. Part A, Rust-style basics in Rattle's Rust dialect, where the compiler proves memory safety without you writing any proofs: variables, functions, structs, enums and matching, ownership (who owns a value and when it's freed), borrowing (lending access without giving up ownership, and why the rules stop whole classes of bugs), traits (shared behavior across types), generics, closures and iterators. Part B, plain Rattle: values that must be used, arithmetic that needs proofs, and why panics abort. Part C, contracts: writing what a function needs and promises in AnTT, reading the goals the compiler leaves, the default tactic and writing your own proofs. Part D, loops: invariants and termination measures. Part E, types with invariants, models of data structures and trait laws. Part F, unsafe code: what it is, why it exists, raw pointers, and how Rattle's separation-logic proofs make even unsafe code verified. The 26 beginner programs in Rattle's own tests are the starting examples.

*Capstone: a small verified program.* A Lojban word classifier: given a word, it says whether it's a gismu, cmavo, lujvo, name or invalid, following Lojban's word-shape rules. Its contracts prove it never crashes, always finishes, and that its gismu answer matches a specification of gismu shape written in AnTT. It's then tested against camxes on every word in the dictionary. A verified parser for a slice of the grammar is a stretch goal; proving a whole parser correct is likely too much for a course.

*Where Rattle exercises run.* Rattle runs only on x86-64 Linux with AVX2, needs 16 GiB of memory and about 10 GB of disk, and has no download: it has to be built from source, which takes 4 to 6 hours on a 12-core machine with 32 GiB. So it can't run in the browser or on the phone. My recommendation has two parts.

First, a one-time build. A build session (a cloud session like this one, with your OK) builds Rattle and AnTT once, in an 8-core, 32 GB GitHub Codespace, and stores the finished programs as a download attached to your repo, which the license allows. That uses roughly 50 to 70 of your 120 free Codespace core-hours for that month, and costs nothing as long as no payment method is on file (GitHub blocks rather than bills when the free quota runs out). AnTT alone is much lighter: I built it here in 16 minutes on 4 cores, and GitHub's own build machines can rebuild it automatically.

Second, the daily runner. Either a 4-core, 16 GB Codespace, which gets about 30 hours a month free, or your laptop through WSL, but only if it has an x86-64 processor with AVX2 (almost every Intel or AMD laptop from 2015 on) and at least 24 to 32 GB of memory, because WSL gets half of the laptop's memory by default. I need your laptop's specs to say which. The Codespace works from the phone too.

*How the app hands code to the runner.* When you press Check on a Rattle exercise, the app saves the code as a job in your Supabase database (readable only by you). The runner, a small script, picks up your jobs, builds and verifies each one in a fresh folder with a time limit, and writes back the verdict, any open goals with their context, and the error messages. The app shows them like any other grade. If no runner is on, the app keeps the job queued, says so, and offers a button to start one. As a fallback, a "copy" button gives you the code and one command to paste into any Rattle terminal.

*What you'll do, step by step, with the Codespace.* The first time only, you'll open a link the app gives you, sign in to GitHub, and press "Create codespace"; the runner sets itself up from the downloaded build in a few minutes. After that, each study day: write your answer in the app and press Check; if the app says the runner is off, tap "Start runner," which opens GitHub in a new tab and starts your codespace (about a minute); go back to the app, where the result appears, usually within seconds to a minute. The codespace stops itself after 30 idle minutes, which keeps you inside the free hours. Nothing here is hard to undo, and nothing costs money unless you add a payment method to GitHub, which I'd ask you about first.

*Is this OK?* It means Rattle and AnTT exercises only grade when the runner is reachable: your laptop on, or a Codespace started. Reading, review cards and everything else still work offline. That's one of the questions at the end.

*How the course proves its own examples.* Every bundled Rattle example and AnTT proof has to verify, by the same rule as every other course. AnTT proofs are checked for real in `npm run check`, using the prebuilt AnTT program. Rattle can't run on GitHub's standard 16 GB machines reliably, so each Rattle example carries a receipt: a fingerprint of its exact code and the Rattle version, recorded when a runner verified it. `npm run check` fails if any example changed since its receipt, and a separate check (not the locked `check.yml`) re-verifies everything on a runner whenever the examples change.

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

BRIEF.md's v1 done list still applies, to the Lojban course. Because first-order logic now comes first, v1 is reached after the engine, the logic toolkit, Course 1 and the first part of the side lane. The engine parts of that list (installable, offline, FSRS, full history, backup, `npm run check` in CI) arrive in the first milestone anyway.

*Lojban course contents.* About 40 short lessons from zero, covering everything in la karda's nine parts. They're written in the app's own words, because la karda has no license, and link to la karda, the Wave Lessons and CLL. Teaching uses the modern "terminator-later" style from Lojban for Beginners. Vocabulary comes in frequency order. Writing practice is checked live by the parser, with a plain-language parse view, a word-by-word gloss, and a clear note that the parser checks grammar, not meaning. Graded reading and listening come from Lojban for Beginners, CLL excerpts and Tatoeba sentences that pass the parser, with tap-to-gloss and eSpeak audio. Speaking practice is pronunciation lessons, shadowing and record-and-compare. Conversation, for free, is the copy-and-paste bridge to the Claude app on your subscription.

*Waits for later.* An automatic pronunciation score, a paid in-app AI partner (needs your OK on cost, and a test of current models first, see WEAK SPOTS), and a personal FSRS model trained on your own history (worth it after a few months of reviews).

## BRIDGE PROJECTS

Each one is placed in the course that unlocks it, so it uses only what you've learned.

In Course 2 (Lojban): translate Lojban sentences into logic by hand, checked on small models.

In Course 3 (Prolog): a family-tree and word-relations knowledge base, then a Lojban-to-logic translator for a growing part of the grammar, written with DCGs. Inputs are confirmed by camxes; outputs are tested against expected formulas.

In Course 4 (Python): a Lojban glosser and place-structure quiz generator built on the real dictionary file.

In Course 6 (computer architecture): every chip you build is a truth-functional formula from Course 1; you'll prove small chips equivalent to their truth tables, then build the assembler in Python.

In Course 7 (JavaScript): a proof checker for truth-functional logic, tested against the app's own checker on a set of right and wrong proofs.

In Course 8 (automata): a regular-expression engine and a small parser generator; compare your grammar's behavior with camxes.

In Course 9 (metalogic): truth tables, a model checker and a resolution theorem prover in Python, then a Prolog interpreter written in Prolog.

In Course 11 (higher-order logic): an interpreter and type checker for the simply typed lambda calculus.

In Course 12 (operating systems): a tiny shell and a memory allocator in Python, tested in the sandbox, which Course 13 then revisits with proofs.

In Course 13 (Rattle): the verified Lojban word classifier above, tested against camxes on the whole dictionary.

In Course 15 (semantics): extend the lambda-calculus interpreter to compute meanings for a slice of Lojban and English.

In Course 19 (NLP): an n-gram language model, then a tiny transformer, trained on the Lojban corpus. The test is what share of their generated sentences pass the parser, a direct, measured comparison of statistics and neural networks against grammar rules.

In Course 20 (AI), the capstone of everything: a Lojban conversation agent that parses what you say, turns it into logic, reasons over a Prolog knowledge base, and answers in grammatical Lojban, with an optional language-model front end that the parser gates.

## THE CONCEPT MAP

Each course lists its concepts with IDs, which lessons teach them, and links to other courses' concepts: "needs," "is the same idea as" and "is used by." The app draws these as a map, colors what you know (from your review data), and jumps to a lesson from any node. A test in `npm run check` fails if any link points at a concept or lesson that doesn't exist, or if a course concept is missing from the map.

## TECH STACK, IN PLAIN LANGUAGE

*The app.* A website that installs like an app and works offline, built with TypeScript, React and Vite. These are the most widely used tools for this, which means future build sessions make fewer mistakes. Data lives on each device in the browser's database (IndexedDB, through Dexie).

*Your history can't be lost by a merge.* Every review is saved as a permanent record that is never edited, only added to, and card schedules are recomputed from those records. Syncing two devices means combining their records, which can't overwrite anything. The backup file is the same records in one file, and importing it combines rather than replaces.

*Sync.* A free Supabase project stores the review records. You sign in with an emailed link, no password, and database rules make the records readable only by you. The free tier pauses after a week without use. The app keeps working offline while it's paused, and unpausing is one click. On iPhone, add the app to your home screen; that also protects its data from Safari's automatic cleanup.

*Checkers.* The app's own proof checker and model checker for logic (and later the lambda calculus); camxes for Lojban; SWI-Prolog's WebAssembly build for Prolog; Pyodide for Python; the browser for JavaScript; the Nand2Tetris simulator for chips; v86 for the Linux sandbox; and the runner for Rattle and AnTT. Heavy parts load only when a course needs them and then stay cached for offline use.

*The Linux sandbox.* v86 (open source, BSD license) simulates a small PC running Linux entirely inside the app, with no server, so it works offline and on the phone (slower there, but usable). It resets to a clean state with one tap, so deleting everything is a safe lesson. A hidden script inside it checks each task. I chose it over WebVM, which is faster but depends on a proprietary engine and streams its disk from the company's servers. Your real laptop's WSL is used only for lessons about your real laptop, and for the Rattle runner if your laptop can handle it.

*Online-only exercises (my call, as you asked).* Only Rattle and the AnTT unit need anything beyond the app itself; see the Rattle section. Everything else grades offline.

*Entering proofs and logic symbols on a phone.* A tap keyboard for the logic symbols and a line-by-line proof editor, designed for the iPhone first.

*Audio.* eSpeak NG generates the Lojban audio during the build, and the files are committed. A test checks that every bundled sentence has a matching audio file.

*Hosting.* GitHub Pages, free, deployed automatically on every push to main once the repo is public.

*What `npm run check` proves.* Unit tests for the scheduler, storage, sync merging and every checker. A known-good and known-bad suite for the proof checker and for Lojban. Content tests: every bundled proof checks, every bundled Lojban sentence parses, every bundled program passes its tests, every bundled chip passes its simulator tests, every sandbox task's check script passes on its model answer and fails on an untouched machine, every AnTT proof checks, every Rattle example has a fresh receipt, every concept-map link resolves, and every sentence has audio. Then the production build and a short browser test of the main screens. CI allows ten minutes, so slow parts run in parallel.

## WEAK SPOTS, RISKS AND ASSUMPTIONS

The proof checker and the course text are mine. The rules come straight from forall x and get tested against the book's own proofs, but a bug in the checker would mark a right proof wrong, or a wrong one right. The checker's test suite is the defense, and a wrong grade you can't explain is a bug to report.

Checking whether two formulas mean the same can't be fully automated. The app tests them on many small models: any difference proves your answer wrong, and no difference is strong evidence, not proof, that it's right. The app says which of the two it is.

The Lojban parser checks grammar, not meaning.

AI and Lojban: now read. The 2026 paper (Tan et al., TMLR) and the benchmark it builds on show older models (GPT-3.5 through o4-mini) writing confident, wrong explanations of Lojban grammar. With no reference material, a model scored 48% on two-way grammar judgments, about chance. With the right dictionary entries and CLL sections provided, it scored 66%. Current Claude models weren't tested. So: AI Lojban is always parser-gated, AI explanations of grammar are never shown as authoritative, and before any paid AI partner, a small test measures current models first. Details in RESEARCH.md.

Rattle is the riskiest course. It was released one day ago, its authors say it's unmaintained and has known soundness holes (a proof it accepts may, rarely, be wrong), there are no tutorials, exercises or community, and its docs assume Rust or are written for AI agents. So nearly all course text is mine, checked only by the compiler accepting the examples. It could also break with new Linux versions, with nobody fixing it. To protect against that, the build pins one exact version and keeps our own copy of the built programs. If it becomes unusable, the fallback is the same syllabus in plain Rust with the Rust Playground, minus the proofs.

The Rattle runner depends on GitHub's free Codespace hours (120 core-hours a month now), which GitHub could change, or on your laptop being strong enough. The one-time build may also need more disk than the free 15 GB of Codespace storage while it runs; if so, it's a few cents of storage or a short paid machine, and I'd ask first.

AnTT uses an advanced kind of equality (cubical type theory) that will be the hardest part of Course 11's last unit. The course will introduce it slowly, but it's less well-trodden than Lean.

The Nand2Tetris course materials' license page couldn't be read reliably from here. The simulator is MIT; I'll recheck the project files and tests before bundling them, and write our own if needed.

v86 simulates an old 32-bit PC, so it's slow for heavy work and on the phone. It's fine for shell lessons; anything heavy runs on the runner instead.

Synthetic audio only. eSpeak is accurate but robotic, and no freely licensed human Lojban recordings exist.

No automatic pronunciation score; you judge yourself in record-and-compare.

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

M5, side lane part 1 and the sandbox: everyday computer skills from zero, the v86 Linux sandbox with its task checker, and the first command-line lessons.

M6, Course 1 part 2: Units 5 to 8, the capstone proof set, and the first version of the concept map.

M7, Lojban writing: camxes in the app, the plain-language parse view, the glosser, and the known-good and known-bad sentence suite.

M8, Lojban part 1: sounds lessons, the audio pipeline, record-and-compare and shadowing, the first half of the lessons, and vocabulary and place-structure cards. Also side lane part 2: the rest of the command line and the WSL lesson.

M9, Lojban part 2: the rest of la karda's coverage, reading and listening with tap-to-gloss, "think in it" and timed drills, the Claude copy-and-paste bridge, your README, and the list of what isn't done. This completes BRIEF.md's v1 done list.

M10 onward: one milestone per course, in the order above. Each starts with a syllabus for your approval and ends with its capstone. The runner (job queue, runner script, the one-time Rattle and AnTT build) is built as part of Course 11's milestone, since its last unit is the first to need it.
