# Design: one learning engine, first-order logic first

Fourth draft, approved by Sean on 2026-12-18 (BRIEF.md Addendum 8), with the daily session changed to an hour. Sources and license checks are in `docs/RESEARCH.md`; your decisions are recorded in `BRIEF.md` Addenda 3 and 6. The parts I'm least sure about are under WEAK SPOTS.

## THE TIME PICTURE

Twenty-five main courses, from first-order logic to AI, plus a side lane of everyday computer skills, come to roughly 2,500 to 3,500 hours of study. That's my estimate from typical course lengths, not a measured figure. At an hour a day (about 365 hours a year), that's 7 to 10 years, and extended sessions shorten it. The order puts what you named first early, so the later courses are the ones that wait, and any of them can be dropped or reordered later without affecting the rest. That works with the build: each course gets built just before you reach it. Building a course takes a handful of sessions; learning it takes months, so the content stays ahead of you.

Two things keep it workable day to day. First, one main course with new material at a time; earlier courses stay alive through review only. The one exception is the computer-skills side lane, which runs alongside the first two courses in small doses. Second, a daily cap on new cards, so reviews from many subjects never crowd out the whole session. The app shows a projected finish date for each course from your real pace.

## THE LEARNING METHOD

*One queue, many kinds of practice.* Every subject feeds one spaced-review queue scheduled by FSRS-7, through the ts-fsrs library. Spaced retrieval is the best-supported technique in learning research, and it works for vocabulary, grammar, syntax, commands and proof rules alike. Cards come in many kinds: recall, fill-the-gap, production graded by a real checker, listening, reading, code graded by tests, proofs graded by a proof checker, chips graded by a simulator, shell tasks graded inside a sandbox, probability estimates scored for calibration, and timed drills.

*Teach, then mix.* Each new idea gets a short explicit lesson and worked examples first. Only then does it join the review queue, where it's mixed with everything else. Mixing helps retention, but for grammar the evidence says it only helps once you already know each pattern a little.

*Graded by the real thing.* Logic proofs go through the app's proof checker. Lojban goes through the camxes parser. Prolog, Python, JavaScript, SQL, ProbLog and WebPPL code runs against tests inside the app. Chips you design run against the course's own test scripts in a hardware simulator inside the app. Shell tasks run in a small Linux computer simulated inside the app, and a hidden script checks the result. Rattle programs and AnTT proofs go to a Linux runner (your laptop or a cloud machine) and come back either verified or with the exact goal that didn't prove. A wrong answer shows exactly what failed, immediately.

*Speed is trained separately.* Knowing a rule and using it without thinking are different skills. Timed drills push what you know toward automatic: name the proof rule, translate the sentence, recall the command or library function. The app tracks answer time, and cards you answer slowly come back sooner even when you got them right.

*Cut out English where it helps.* For Lojban: describe pictures and scenes, place-structure drills, a daily one-line journal checked by the parser, and definition cards written in Lojban. For code and logic: solve from the problem itself, not from a recipe to translate.

*Read other people's work.* Every course includes "find the mistake" cards: a flawed proof, a buggy program, an ungrammatical sentence, a broken chip. These train reading and reasoning, and the checker confirms your fix.

*Connections are taught, not just shown.* Bridge lessons and projects use two or more subjects at once, and the concept map shows where each idea sits.

*Break things only where it's safe.* Anything destructive or system-level (deleting files, changing permissions, installing software, running as administrator) is practised only in the app's Linux sandbox, which resets to a clean state with one tap. Lessons that touch your real laptop are written as plain numbered steps, and the app warns you, in a box you have to tick, before any step that's hard to undo.

*The daily session.* The standard session is an hour. Roughly: mixed reviews across all courses (about 20 minutes), the next lesson and new items in your active course (about 25 minutes, of which the side lane takes about 8 while it runs), production tasks like proofs, programs or Lojban journal lines (about 10 minutes), and a speed drill or calibration round (about 5 minutes). The app suggests a short break halfway. A short gap on the phone gives reviews only. Skipped days are fine: FSRS reschedules, and the app spreads any backlog over several days.

*Extended sessions.* After the hour, a "Keep going" option adds more blocks of 25 minutes, with a break between each. Extra time goes to lessons, reading, listening, projects and capstones rather than piling on new review cards, because every new card today brings several reviews over the following months, and the daily new-card cap keeps tomorrow's hour manageable. Courses move faster on extended days, and the projected finish dates update from your real pace.

*Progress, honestly measured.* Retention rate, concepts and words known, proofs, programs, chips and sentences produced that passed the checker, minutes of speaking practice, and progress through each syllabus with a projected finish date. No streaks.

## THE COURSE SEQUENCE

Your order, with the added fields placed after whatever they depend on. Each course is its own milestone and starts with a full syllabus for your approval. The first-order logic syllabus is below and approved.

*The side lane: computer skills, the command line and git.* It starts on day one, alongside Courses 1 and 2, at about 8 minutes a day, so the practical basics come early, as Addendum 5 asks. You said you're slightly comfortable with computers, so it starts from the beginning but moves fast through what you already know (a short check at the start of each unit lets you skip ahead). Estimated 50 to 70 hours. It covers files and folders, what an operating system and a program are, keyboard shortcuts, finding things, installing software safely on Windows, passwords, a password manager, two-factor sign-in, spotting phishing, and backups. Then the command line in the app's Linux sandbox: moving around, files, pipes, permissions, processes, text tools and small scripts, from The Missing Semester (CC BY-NC-SA, so lessons in our own words with links) and The Linux Command Line. Then the one lesson on your real laptop that everything later needs: installing WSL (Linux inside Windows), step by step, with warnings. It ends with git, from Pro Git, practised in the sandbox: saving versions of your work, undoing mistakes, and sharing on GitHub.

Course 1: First-order logic, from forall x: Calgary (CC BY 4.0). Everything else in the logic, Prolog, semantics and AI chain rests on it, and it makes Lojban's grammar make sense from day one.

Course 2: Lojban. The original v1 done list in BRIEF.md applies here. A Lojban sentence is a predicate with places, so the previous course pays off immediately. Once the core course is done, a light Lojban fluency track (reading, journal, listening) keeps going in the daily session.

Course 3: Prolog, from Learn Prolog Now! and The Power of Prolog. It's your first programming language, so this course teaches programming basics from zero (running code, reading errors, recursion) through Prolog, which is logic you can run. Its grammar rules (DCGs) let you parse Lojban yourself.

Course 4: Python, from Think Python. The general-purpose language for everything later, including NLP and AI. Runs offline in the app.

Course 5: Probability and probabilistic logic. Details in their own section below. It comes right after Python, as you suggested, because by then you have first-order logic (probabilities attach to its sentences and models), Prolog (for ProbLog) and Python (for simulation and Bayesian networks). Starting it this early also starts the calibration practice early, and calibration improves with years of practice.

Course 5L: Lojprob, the probabilistic branch of Lojban, from the finished seanryanhoffman/lojprob material: six short lessons on saying degrees of belief, evidence and updates in decibans, aloud. It sits here because it needs Lojban (Course 2) and the updating from Course 5. Details in the Lojprob paragraph under "Adding languages later" (added 2026-12-19, Claude (delegated)).

Course 6: Algorithms and data structures, from Erickson's Algorithms (CC BY 4.0), taught in Python. It's what turns "can write code" into "can build real things," and every later language uses it. Randomized algorithms now build on Course 5.

Course 7: Databases and SQL. How data is stored and queried, from tables and SQL to designing a database. SQL runs offline in the app (SQLite compiled to WebAssembly), and every query is checked by running it against test data. It's short, and it fits here because a database query is first-order logic over tables, and Prolog already taught you to query facts.

Course 8: How computers work, from gates to a CPU, along the path of Nand2Tetris part 1. You build every chip of a working computer, starting from a single NAND gate, through adders, memory and a CPU, then write programs in its machine language and build an assembler in Python. Every chip is graded by a simulator inside the app. (Changed in M16: the computer is our own, see the Course 8 syllabus.) Logic gates are truth-functional logic from Course 1, and everything about operating systems makes more sense once you know what a CPU does.

Course 9: JavaScript and the web, from Eloquent JavaScript plus web fundamentals (HTML, CSS and how a website works). A quick third language, and it's what the app is written in, so you can read and change your own tool.

Course 10: Automata and formal languages: regular expressions, grammars, parsing and machines. It explains how parsers like camxes and Prolog's DCGs work, and it's the on-ramp to computability.

Course 11: Metalogic, with set theory and computability, from Open Logic (CC BY 4.0, same notation as forall x). Soundness, completeness, Turing machines, undecidability, incompleteness: what logic, and so AI, can and can't do.

Course 12: Modal and non-classical logic: modal, temporal, intuitionistic and many-valued logic. forall x has a modal logic part to start from, and Open Logic covers the rest. It connects to Lojban tenses, to AI reasoning about knowledge, through intuitionistic logic to type theory, and back to Course 5's contrast between probability and many-valued logic.

Course 13: Higher-order logic and type theory. Scope below. Its last unit uses AnTT, the proof assistant inside Rattle, so it doubles as the on-ramp to Rattle.

Course 14: Operating systems and Linux internals, from Operating Systems: Three Easy Pieces (free online, link only), with the C you need taught inside it. Processes, scheduling, memory and virtual memory, threads and concurrency, files and storage, and how Linux does each, with exercises in the sandbox and the book's Python simulators. It needs the CPU from Course 8, and the memory model it teaches is exactly what Rattle's ownership rules and its unsafe code are about.

Course 15: Rattle. Details in their own section below.

Course 16: Compilers and interpreters: along the path of Nand2Tetris part 2 (a virtual machine, a compiler and a tiny operating system for the computer you built in Course 8), then Crafting Interpreters (code MIT, text link only). It completes the picture from gates to programs, and uses automata, type theory and everything about parsing.

Course 17: Networking: how the internet works, from packets and addresses up to the web, DNS and encryption in transit, from Computer Networks: A Systems Approach. Exercises run in the sandbox.

Course 18: Security in depth: how attacks work and how systems defend, beyond the everyday basics in the side lane. Placed after networking and operating systems, which it needs. All attack practice happens in the sandbox, against machines built for it.

Course 19: Linguistics: sounds, word structure, syntax, meaning and pragmatics. Placed here because formal semantics and NLP are where it pays off. You'll have Lojban as a contrast case for every topic.

Course 20: Formal semantics, from Coppock & Champollion's Invitation to Formal Semantics (free online; license still to confirm). It turns sentences into typed logic. This is the main bridge between Lojban, logic, linguistics and NLP, and it needs Course 13's lambda calculus.

Course 21: Philosophy of language: Frege on sense and reference, Russell on descriptions, Tarski on truth, Kripke on names and necessity, Grice on implicature. It comes after semantics and modal logic, which make these arguments precise. Mostly reading, with checked exercises where the ideas can be formalized.

Course 22: Statistics: estimation, testing, regression and Bayesian data analysis, building on Course 5's probability. Exercises run in Python. Machine learning is built on it.

Course 23: Math for machine learning: the linear algebra and calculus that neural networks use, from Axler's Linear Algebra Done Right (open access) and d2l.ai. Taught through code.

Course 24: NLP, from Jurafsky & Martin plus Zero to Hero. It covers the machine-learning basics it needs (classifiers, neural networks, transformers), since it comes before AI in your order. A language model is a probability distribution over the next word, so Course 5 is linked throughout.

Course 25: AI, from Poole & Mackworth and AIPython. Search, knowledge representation, reasoning under uncertainty, planning and agents, with symbolic and statistical methods side by side. It ties every earlier course together, and its uncertainty chapters pick up exactly where Course 5's Bayesian networks left off.

*What "higher-order logic" covers (Course 13).* In order: (a) the lambda calculus: functions as the basic building block, reduction, and data encoded as functions; (b) the simply typed lambda calculus, and why types stop paradoxes; (c) higher-order logic as Church's simple type theory: quantifying over properties and functions, what you gain, and what you lose (no complete proof system under standard semantics, which links back to Course 11); (d) Curry–Howard: proofs are programs and propositions are types; (e) dependent type theory in AnTT: real proofs in a proof assistant, the same one Rattle uses; (f) connections to formal semantics (Course 20) and to Rattle's contracts (Course 15). The app's own checker grades (a) to (d) offline, on the phone too. Part (e) runs AnTT itself inside the app (since 2026-12-27; the first plan was to run it on your Codespace). It checks a small beginner file in a fraction of a second and shows the open goal clearly. I chose it over Lean for this unit because what you learn carries straight into Rattle; Lean, which has more beginner material, is listed as optional reading.

## COURSE 5: PROBABILITY AND PROBABILISTIC LOGIC

*Goal.* Reason about uncertainty as fluently as the logic courses teach you to reason about truth, and make your own probability estimates accurate, not just your math. You said your level here is low, so it starts from zero. Estimated 90 to 120 hours. A full syllabus comes for your approval when the course is built; this is the outline.

*Unit outline.* Unit 1, chance and counting: outcomes, events, counting, and checking answers by simulating them in Python. Unit 2, conditional probability and independence: two-way tables, base rates, and the classic traps. Unit 3, Bayes' rule and updating: the odds form, how strong a piece of evidence is, updating step by step, medical-test and courtroom problems. Unit 4, random variables and expectation: averages, spread, a few common distributions, and the law of large numbers seen by simulation. Unit 5, calibration: what it means to be well calibrated, how scoring rules (Brier and log scores) reward honest estimates, and reading your own calibration chart; this starts the calibration track. Unit 6, Bayesian networks: drawing what causes what, independence you can read off the drawing, computing answers exactly, and building networks of your own. Unit 7, logic meets probability: giving probabilities to the sentences of first-order logic, which ones are consistent (and the "Dutch book" argument for why they should be), and what follows from them. Then the contrast you asked for: fuzzy logic gives sentences degrees of truth and computes "and" from the parts; many-valued logic adds extra truth values; probability is degree of belief, and you can't get the probability of "A and B" from the probabilities of A and B alone. Unit 8, probabilistic logic programming in ProbLog: Prolog with probabilities, which is the bridge project. Unit 9, probabilistic programming: models as programs and inference as running them backwards, in WebPPL, then a tiny probabilistic programming language you write yourself in Python. Unit 10, the Lojban bridge lesson (below).

*How it's checked.* Numeric answers are checked exactly as fractions where possible, otherwise within a stated tolerance. "Find a counterexample" exercises (for example, two situations where A and B have the same probabilities but "A and B" doesn't) are checked by a checker that tests your probability table against the conditions. Bayesian networks are checked by the app's own exact-inference engine: structure, tables and query answers. ProbLog programs run in the app (ProbLog works inside Pyodide; I tested it) and are graded on their query results. WebPPL programs run in the app (also tested) and are graded on the distribution they produce. Both engines gave the same exact answer on my test model, so the content tests cross-check every bundled model on both.

*Calibration practice.* Three sources, all scored with the Brier and log scores and shown as a calibration chart over time. First, quick claims: "true or false, and how sure are you?" and "give a range you're 90 percent sure contains the answer," generated from Wikidata facts (public domain), each linked to its source. Second, your own reviews: on a few cards a day, the app asks how sure you are before showing the answer, which trains calibration about your own knowledge. Third, a forecast journal: you write predictions about your life or the news with a resolve date, and the app scores them when you mark the outcome. Short probability training like this has measurably improved forecasters' accuracy in published tournaments (details in RESEARCH.md). Calibration then continues as a light daily track after the course ends.

*Lojban bridge lesson.* Lojban separates how likely something is from how you know it. `la'a` means "probably," `ju'o` marks certainty (`ju'ocu'i` uncertain, `ju'onai` impossible), the evidentials mark your source (`za'a` I see it, `ti'e` I heard it, `pe'i` I think, `ja'o` I conclude), and the predicates `lakne` (probable), `cumki` (possible) and `birti` (certain) let you talk about likelihood as a claim. Every example passes camxes. The lesson also shows what's missing: standard Lojban has no built-in way to say "70 percent likely," which is the gap Lojprob is meant to fill.

*Capstone.* A Bayesian network or ProbLog model for a real question you care about. I'll ask you for the question when the syllabus comes. It comes with stated assumptions, checked inference, a sensitivity check (how much the answer moves if a guess is wrong), and your calibration report so far.

## ADDING LANGUAGES LATER (FOR LOJPROB)

The Lojban course will be built as the first "language pack," so adding another language later means adding a folder, not changing the engine. A pack holds: a spec (what the language is, in plain words); a grammar file in the same format camxes is made from (a PEG grammar, which the build turns into a parser, exactly the way ilmentufa builds camxes); a dictionary in the same format as the Lojban dictionary; a sound table for generating audio; the lessons, cards and sentence suites; and, optionally, a note that it extends another pack, so a Lojban branch like Lojprob can reuse Lojban's dictionary and lessons and change only what differs. Every check the Lojban course gets applies to every pack automatically: every sentence it shows passes its own parser, its known-good and known-bad suites behave, every word glosses, and every sentence has audio. To prove the format really works with a second language before Lojprob exists, the tests include a tiny made-up language pack, used only as a test, never shown as a course. No Lojprob course gets built until its spec and grammar are ready and you approve a syllabus.

*Pack details (Claude (delegated), 2026-12-25).* Packs live in `packs/`, beside `content/` rather than inside it, because every folder under `content/` is a course. A pack's lessons and cards stay in `content/<course>/`, and the pack names the courses that teach it. The Lojban dictionary comes from lensisku, whose export is public domain; it includes community words marked experimental, and the app labels them. Lojban's parser and dictionary (about 760 KB to download) are saved with the rest of the app, so writing Lojban works offline.

*Lojprob, now that its material exists (Claude (delegated), 2026-12-19).* The material is in seanryanhoffman/lojprob and is finished by its own plan. Decisions taken on Sean's behalf under BRIEF.md Addendum 9:

Placement: Lojprob is a short course of its own that runs right after Course 5 (Probability & probabilistic logic) and before Course 6. It needs basic Lojban (Course 2) and is far easier once Bayes' rule and updating are familiar (Course 5), though its first lesson teaches decibans from scratch. The course numbers above stay as they are; Lojprob is listed as "Course 5L" so nothing else gets renumbered. Course 5's Lojban bridge lesson ends by pointing at it.

Syllabus: the Lojprob repo's six lessons as written (the anchor table, saying the exact number, adding evidence, the overlap habit, counts as natural frequencies, traps) with its 25 drills, plus cards generated from the lexicon (each word's meaning and places, each `la'a` anchor's decibans, odds and percent) and from the corpus (read a sentence and give its English and decibans; say an English belief in Lojprob). Capstone: a short spoken-style passage that updates a belief through three or more clues, written in Lojprob, which must parse, pass the trap checker, and add up.

How it's imported: Lojprob becomes the second real language pack, extending the Lojban pack. A script copies the lexicon, corpus, course file and grammar from a pinned commit of the lojprob repo into `packs/lojprob/`, recording the commit. The app builds a parser from `grammar/lojprob.peg` the same way it builds camxes, and the content checks redo what the lojprob repo checks: every sentence parses with the Lojprob parser and gives its recorded tree; every sentence without a new word gets the identical tree from standard camxes; every drill's answer is recomputed; every update passage adds up. The made-up test pack stays, since it proves the format for a language that is not a Lojban branch. The trap checker (`tools/lint.py`, Python) is ported to TypeScript so the app can run it on what you write; its tests come over with it.

When: the Lojprob milestone comes right after Course 5's milestone, since it needs the language-pack format (M7), the Lojban course (M8, M9) and Course 5. Until then nothing from Lojprob ships in the app.

## COURSE 15: RATTLE

*What it is.* Rattle is Anthropic's research language, released 2026-12-17: Rust-like code where each function can carry a contract (what it needs and what it promises), written in AnTT, and building the program also proves the contracts. It goes further than Rust: values must be used exactly once unless their type says otherwise, arithmetic and array access must be proven safe rather than checked at run time, and a panic stops the program. Its own documentation calls it a research preview, unmaintained, with known holes in the proof checker. That matters for a course: details in WEAK SPOTS.

*Placement.* You asked for it after Python, JavaScript and enough logic. I put it after Course 13 (it needs type theory to write contracts) and Course 14 (it needs the memory model to make ownership and unsafe code make sense). That's later than "enough logic" alone, but every earlier placement would mean teaching type theory and memory inside the Rattle course in a rush.

*Teaching from zero.* The Rattle guide assumes you know Rust, and the AnTT primer is written for AI agents, not people. So the course teaches everything itself, in this order. Part A, Rust-style basics in Rattle's Rust dialect, where the compiler proves memory safety without you writing any proofs: variables, functions, structs, enums and matching, ownership (who owns a value and when it's freed), borrowing (lending access without giving up ownership, and why the rules stop whole classes of bugs), traits (shared behavior across types), generics, closures and iterators. Part B, plain Rattle: values that must be used, arithmetic that needs proofs, and why panics abort. Part C, contracts: writing what a function needs and promises in AnTT, reading the goals the compiler leaves, the default tactic and writing your own proofs. Part D, loops: invariants and termination measures. Part E, types with invariants, models of data structures and trait laws. Part F, unsafe code: what it is, why it exists, raw pointers, and how Rattle's separation-logic proofs make even unsafe code verified. The 26 beginner programs in Rattle's own tests are the starting examples.

*Capstone: a small verified program.* A Lojban word classifier: given a word, it says whether it's a gismu, cmavo, lujvo, name or invalid, following Lojban's word-shape rules. Its contracts prove it never crashes, always finishes, and that its gismu answer matches a specification of gismu shape written in AnTT. It's then tested against camxes on every word in the dictionary. A verified parser for a slice of the grammar is a stretch goal; proving a whole parser correct is likely too much for a course.

*Where Rattle exercises run.* Rattle runs only on x86-64 Linux with AVX2, needs 16 GiB of memory and about 10 GB of disk, and has no download: it has to be built from source, which takes 4 to 6 hours on a 12-core machine with 32 GiB. So it can't run in the browser or on the phone. My recommendation has two parts.

First, a one-time build. A build session (a cloud session like this one, with your OK) builds Rattle and AnTT once, in an 8-core, 32 GB GitHub Codespace, and stores the finished programs as a download attached to your repo, which the license allows. That uses roughly 50 to 70 of your 120 free Codespace core-hours for that month, and costs nothing as long as no payment method is on file (GitHub blocks rather than bills when the free quota runs out). AnTT alone is much lighter: I built it here in 16 minutes on 4 cores, and GitHub's own build machines can rebuild it automatically.

Second, the daily runner: a 4-core, 16 GB Codespace, which gets about 30 hours a month free, with no payment method on file, as you chose. It works from the phone too.

*How the app hands code to the runner.* When you press Check on a Rattle exercise, the app saves the code as a job in your Supabase database (readable only by you). The runner, a small script, picks up your jobs, builds and verifies each one in a fresh folder with a time limit, and writes back the verdict, any open goals with their context, and the error messages. The app shows them like any other grade. If no runner is on, the app keeps the job queued, says so, and offers a button to start one. As a fallback, a "copy" button gives you the code and one command to paste into any Rattle terminal.

*What you'll do, step by step, with the Codespace.* The first time only, you'll open a link the app gives you, sign in to GitHub, and press "Create codespace"; the runner sets itself up from the downloaded build in a few minutes. After that, each study day: write your answer in the app and press Check; if the app says the runner is off, tap "Start runner," which opens GitHub in a new tab and starts your codespace (about a minute); go back to the app, where the result appears, usually within seconds to a minute. The codespace stops itself after 30 idle minutes, which keeps you inside the free hours. Nothing here is hard to undo, and nothing costs money unless you add a payment method to GitHub, which I'd ask you about first.

*Agreed.* Rattle exercises only grade when the Codespace is running (AnTT was on this list too, until it turned out to run inside the app, 2026-12-27); reading, review cards and everything else still work offline. You said that's fine.

*How the course proves its own examples.* Every bundled Rattle example and AnTT proof has to verify, by the same rule as every other course. AnTT proofs are checked for real in `npm run check`, by the same AnTT that the app ships (`public/antt/`). Rattle can't run on GitHub's standard 16 GB machines reliably, so each Rattle example carries a receipt: a fingerprint of its exact code and the Rattle version, recorded when a runner verified it. `npm run check` fails if any example changed since its receipt, and a separate check (not the locked `check.yml`) re-verifies everything on a runner whenever the examples change.

## COURSE 1 SYLLABUS: FIRST-ORDER LOGIC (APPROVED)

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

## COURSE 3 SYLLABUS: PROLOG

*Status: Claude (delegated), 2026-12-26.* Chosen under BRIEF.md Addendum 9, since Sean asked for milestones to follow one another without waiting.

*Where it starts and ends.* It starts from no programming at all and ends with a program of your own that reads Lojban sentences and writes them in first-order logic. 44 lessons and 375 cards, roughly 35 hours. The order follows Learn Prolog Now!, with The Power of Prolog's modern habits (`dif` for "different", constraints for whole numbers) from the start. Neither has an open licence, so the lessons and exercises are our own and the course page links to both.

*How you practise.* The app runs the real SWI-Prolog, offline. You write programs that must pass tests, write questions that must get the right answers, and predict what Prolog will say before seeing it, because predicting is what builds a true picture of how it searches. Error messages are put in plain English. Every example in a lesson has a "Try it" button. A program that never ends is stopped after a fixed number of steps, the same on every device.

*Unit outline.* Unit 1, asking questions: what a program is, facts, questions, variables, reading errors. Unit 2, rules: "if" as in first-order logic, several ways to be true, being different, choosing predicates. Unit 3, how Prolog thinks: terms, matching, the search, why order matters. Unit 4, recursion: rules that use themselves, why some never stop, numbers made of nothing. Unit 5, lists: taking them apart, `member`, `append`, building, accumulators, the library. Unit 6, numbers: arithmetic, counting, constraints, puzzles. Unit 7, not and all: negation as failure, choosing, collecting every answer, printing, remembering. Unit 8, text and grammars: characters and words, grammar rules, trees, grammars that carry information. Unit 9, building something real: a family database, word relations, then the bridge project in three steps, a Lojban grammar, its translation into logic, and the quantifiers, ending in the capstone.

*Side lane part 3, git.* One unit in the Linux sandbox, from Pro Git (CC BY-NC-SA, so in our own words with links): saving versions, looking back, undoing, branches, merging and conflicts, working with a remote copy, and a lesson on GitHub itself. The sandbox has no network, so the remote is a second folder, which works the same way. Git is added to the sandbox image, which grows by about 2 MB.

## COURSE 4 SYLLABUS: PYTHON

*Status: Claude (delegated), 2026-12-26.* Chosen under BRIEF.md Addendum 9, since Sean asked for milestones to follow one another without waiting.

*Where it starts and ends.* It starts from what you know after Prolog and ends with two programs of your own that work on the real Lojban dictionary: one that writes the meaning under every word of a sentence, and one that quizzes you on the places of words. 52 lessons and 412 cards, roughly 40 hours. The order is roughly that of Think Python, 3rd edition. Its licence (CC BY-NC-SA) puts conditions on anything copied from it, so the lessons and exercises are ours and the course page links to it.

*How you practise.* The app runs the real Python 3.14 (Pyodide), offline. You write and repair programs that must pass tests, say exactly what a program prints before seeing it, and put shuffled lines in order. Saying what a program does before running it is the skill most beginners lack, so it's the most common card. Errors are put in plain English. Every example in a lesson has a "Try it" button. A program that never ends is stopped after a fixed number of steps, the same on every device.

*What it leans on.* Truth values and `and`, `or`, `not` are taught as the truth tables you know, `any` and `all` as the quantifiers, recursion and accumulators as the ones from Prolog, and names inside functions as bound variables. Where Python differs from Prolog (orders instead of truths, names that can change, functions that only go one way), the lesson says so.

*Unit outline.* Unit 1, first steps: orders, numbers, names, text, reading errors, input. Unit 2, functions: calling, defining, `return` against `print`, local names, testing. Unit 3, deciding: truth values, `if`, several cases, recursion. Unit 4, repeating: `for`, accumulating, `while`, nested loops, searching. Unit 5, text and lists: slices, text tools, lists, two names for one list, ready-made tools, comprehensions. Unit 6, dictionaries, counting and grouping, tuples, sets, choosing a structure. Unit 7, files and things going wrong: reading, writing, CSV and JSON, exceptions, finding a mistake. Unit 8, your own kinds of things: classes, data classes, formulas as trees with a tautology checker, functions as values, generators, type hints. Unit 9, building something real: patterns, the standard library, several files, Python on the laptop, then the bridge project in six lessons, three for the glosser and three for the quiz.

## COURSE 5 SYLLABUS: PROBABILITY AND PROBABILISTIC LOGIC

*Status: Claude (delegated), 2026-12-26.* Chosen under BRIEF.md Addendum 9. It fills in the outline in "Course 5" above and changes nothing in it.

*Where it starts and ends.* It starts from zero in probability, and leans on the logic, Prolog and Python already learned. It ends with a model of a question you care about, built in the app, with its assumptions written down and tested. About 55 lessons.

*Unit outline.* Unit 1, chance and counting: outcomes and events, "not" and "or", counting in steps, choosing, checking by trying it out in Python, counting exactly in Python. Unit 2, knowing something: two-way tables, "given", "and", independence, base rates, famous traps. Unit 3, changing your mind: turning a condition around, Bayes' rule, odds, the strength of evidence, one clue after another, evidence that fools people. Unit 4, numbers from chance: distributions, averages, adding averages, spread, common patterns, large numbers. Unit 5, being as sure as you should be: calibration, the Brier score, the log score, ranges and forecasts. Unit 6, networks: drawing what depends on what, tables, answering questions, reading independence off the drawing, explaining away, building your own, causes. Unit 7, logic meets probability: chances for sentences, tables of worlds, what follows, being consistent (the Dutch book), quantified sentences, "if" and "given", fuzzy and many-valued logic. Unit 8, ProbLog: chancy facts, chancy rules, evidence, choices, networks of people, a model from start to end (the bridge project). Unit 9, models as programs: WebPPL, conditions, lists and repeating, learning a chance from data, then a small probabilistic language of your own in Python in two steps. Unit 10, bringing it together: how sure you are in Lojban, and the capstone in two steps, building a model and testing its guesses.

*How answers are worked out.* The content gives a sum and the app does it, in exact fractions, so a slip in the content can't teach a wrong number. Every counting answer is also checked by a second route in the tests, a short Python program that goes through all the outcomes. You can type `3/8`, `0.375`, `37.5%` or a sum like `3/4 * 1/2`. Networks are worked out by the app's own exact engine, and the tests work out each of them again in ProbLog and in WebPPL.

*ProbLog, corrected.* The research note said ProbLog works in Pyodide with its alternative BDD solver. That was tested on one model only. On programs with choices that exclude each other that solver gives wrong answers, once a "probability" of 1.48. So the app lets ProbLog read and ground the program, and does the adding up itself, exactly. It agreed with ProbLog's own compiled solver on 400 random programs.

*Calibration practice.* As in the outline: claims made from Wikidata facts, ranges, how sure you are of your own review cards, and a forecast journal. They're under Practice on the course page and start with Unit 5. All of it goes in the practice log and never changes when a card comes back.

*The capstone question.* Sean chooses the question inside the app, on the Lab's network tool, instead of being asked now. The lessons give a worked example to copy from.

## COURSE 5L SYLLABUS: LOJPROB

*Status: Claude (delegated), 2026-12-26.* Chosen under BRIEF.md Addendum 9. It keeps the plan in "Adding languages later": the Lojprob repository's six lessons and all 25 drills.

*Lessons.* The six long lessons are split into 19 short ones, so that each brings one new thing. Unit 1, measuring belief: decibans, the rough words. Unit 2, saying how sure you are: the number itself, ranges and questions, a belief as a claim, whose belief it is, other times and percent. Unit 3, adding evidence: the weight of a clue, changing your mind out loud. Unit 4, the overlap habit: overlaps, two clues, clues weighed after others, a third clue. Unit 5, counts: from a count to a belief, picturing a crowd. Unit 6, traps: wrong numbers, wrong places. Unit 7, out loud: talking it over, and the capstone.

*Writing a change of mind.* A new card type tells a story in English and asks for the whole passage in Lojprob. The app reads it, looks for traps, follows the total and shows where the sum goes wrong. The capstone uses it without a story: a belief of your own, moved by three or more clues.

*Reading Lojprob in the app.* The Lab's Lojban tab gets a Lojprob side, which shows what a text claims in decibans, odds and percent, points out traps, and adds up a change of mind. The rules for claims and traps are carried over from the repository's Python tools and held to its own records.

## COURSE 6 SYLLABUS: ALGORITHMS AND DATA STRUCTURES

*Status: Claude (delegated), 2026-12-26.* Chosen under BRIEF.md Addendum 9. It fills in the outline of Course 6 and changes nothing in it.

*Where it starts and ends.* It starts from the Python you know and the question "how much work is this?". It ends with a study planner: a program that reads this app's own concept map and works out what to learn, in what order, to reach a goal you pick. 51 lessons. The order and many of the problems follow Erickson's Algorithms (CC BY 4.0), rewritten for someone meeting them for the first time.

*Unit outline.* Unit 1, counting the work: what an algorithm is, counting steps, how work grows, big O, work that hides. Unit 2, searching, and being sure: halving, statements that stay true, mistakes by one. Unit 3, sorting: insertion sort, merge sort, how deep the halving goes, quicksort with a random pick, why sorting can't be faster, sorting by a key. Unit 4, holding things: stacks, queues, linked lists, hash tables, heaps. Unit 5, trees: walking them, search trees, keeping them flat, tries over the Lojban word list. Unit 6, trying everything: recursion from the end, backtracking, a solver for the sentences of Course 1. Unit 7, remembering answers: dynamic programming, splitting run-together Lojban into words, edit distance (how this app finds near matches). Unit 8, taking the best now: greedy choices, when they're right, Huffman codes. Unit 9, graphs: storing them, breadth first, depth first, putting things in order, shortest ways, joining everything cheaply. Unit 10, what can't be fast: chance as a tool, problems that are hard for everyone, living with them, and the study planner.

*How you practise.* The app runs the same real Python as Course 4 and counts a program's steps, the same number on every device. So a program can be asked to be right *and* fast enough. New card types: say how the work grows, then see it measured; and do the algorithm yourself, by tapping the next box, branch or dot on a drawing. Lessons have drawings you step through one move at a time. Everything drawn is made by running the algorithm, and the tests run it again.

*Why it works.* Every algorithm comes with the reason that it's right, usually a statement that stays true each time round the loop. That's the reasoning of Course 1, and Course 15 turns it into proofs.

## COURSE 7 SYLLABUS: DATABASES AND SQL

*Status: Claude (delegated), 2026-12-26.* Chosen under BRIEF.md Addendum 9. It fills in the outline of Course 7 and changes nothing in it.

*Where it starts and ends.* It starts from the idea you already have: a predicate with places is a table with columns, and each fact is a row. It ends with the Lojban dictionary in a database of its own, asked about word families and place structures, with every answer checked against Prolog. 41 lessons. The lessons and exercises are ours; the course page links to Select Star SQL and to SQLite's own documentation for more.

*Unit outline.* Unit 1, asking a table: tables as predicates, choosing columns, choosing rows, text, putting in order, what NULL means. Unit 2, several tables: joining, keys, three tables at once, a table with itself, rows without a partner. Unit 3, counting: adding up, groups, choosing groups, cases, counting traps. Unit 4, questions inside questions: a query in a query, "there is" and "there isn't", "all", putting results together, naming the steps, rules that use themselves, rows compared with their neighbours. Unit 5, making and changing: making tables, putting in and changing rows, rules the database keeps, all or nothing. Unit 6, designing: one fact in one place, many to many, what decides what, from a story to tables, changing a design later. Unit 7, in real use: how a search is done, indexes, a database from Python, text that turns into orders (SQL injection). Unit 8, the project: the dictionary as tables, word families, places, and the same questions put to Prolog.

*How you practise.* The app runs the real SQLite, offline. You write queries, tap the rows a query keeps, and say what a query gives before seeing it. A query is judged by its table, not by its wording: the app runs yours and a model answer on the same data, then again on other data, so a lucky guess doesn't pass. When you design tables, the app tries to put facts in them: the good ones must go in and the bad ones must be refused. The first unit's idea returns all the way through: `EXISTS` is "there is", `NOT EXISTS` twice is "all", a join is a shared variable, and NULL gives a third truth value.

*In the Lab.* An SQL tab with the course's databases, the Lojban dictionary, and your own reviews from this app, as tables you can ask. It works on a copy, so nothing you do there can touch the review log.

## COURSE 8 SYLLABUS: HOW COMPUTERS WORK

*Status: Claude (delegated), 2026-12-26.* Chosen under BRIEF.md Addendum 9. It keeps the path of the outline, from one gate to a working computer and an assembler, but changes one thing, explained next.

*Our own computer instead of Nand2Tetris's.* The outline says Nand2Tetris part 1, graded by its own test scripts. Two things speak against copying it here. Its authors ask that nobody posts solutions in public, and this app is public and carries the solution of every card. And its licence isn't clear: the website says non-commercial and share-alike, the simulator's repository says MIT. So the course follows the same path with a small computer of its own, called Twig: sixteen-bit words, eight registers, sixteen instructions, a screen of 16 by 16 dots. It's a little closer to today's processors than the one in the book, and every part of it can be shown, solved and asked about again weeks later. The course page links to Nand2Tetris. Whoever finishes this course can do its projects as a second, independent test. Course 16 will write its compiler for Twig.

*Where it starts and ends.* It starts from what you know: "and", "or" and "not" from Course 1, and Python. It ends with an assembler you wrote in Python, turning your own programs into numbers that run on a processor you built from a single kind of gate.

*Unit outline.* Unit 1, bits: everything is on or off, counting with bits, hexadecimal, numbers below zero, letters as numbers. Unit 2, gates: NAND, the three from logic, any truth table as a chip, "one or the other", choosing, many wires at once. Unit 3, calculating: adding two bits, adding sixteen, subtracting, comparing, the calculating unit, how fast it is. Unit 4, remembering: the clock, keeping a bit, registers, a counter, memory. Unit 5, telling it what to do: registers and instructions, memory, jumps and loops, choices, lists, screen and keys, calling and coming back, the stack. Unit 6, the processor: an instruction as bits, reading it, the path of the numbers, loading and storing, jumping, the whole machine. Unit 7, the assembler in Python: lines and words, numbers from text, one instruction, labels, mistakes, the whole program. Unit 8, real machines: what's different in the processor of your laptop, waiting for memory, several things at once, from Python down to the gates, and a last round of building without help.

*How you practise.* Five new card kinds. You build a chip from the parts named on the card, and the app compares it with a model for every input, or for hundreds when there are too many. You follow values through a drawing and tap the gates that give a 1. You set bits by hand or read them. You write programs for Twig, judged by what they leave in registers and memory, from several starting points. And you say what a program leaves before you see it run. Every chip in the course is taken apart down to NAND gates, so the app can tell how many it needs: the whole processor takes 3,366 of them and 128 one-bit memories.

*In the Lab.* A Computer tab: write chips and see them drawn as you type, or write programs for Twig and run them step by step, with a small game to change. A program can be run a second time on the gates themselves, to see that it's all one machine.

## COURSE 9 SYLLABUS: JAVASCRIPT AND THE WEB

*Status: Claude (delegated), 2026-12-26.* Chosen under BRIEF.md Addendum 9. It follows the outline: a quick third language, the basics of web pages, and enough to read and change this app.

*The material.* Eloquent JavaScript is the best free book for this, but its text may not be used commercially or changed freely (CC BY-NC), so nothing is copied from it. The lessons are our own, in a similar order, and the course page links to the book. For looking things up, the course points to MDN, the reference that people who make web pages use.

*Where it starts and ends.* It starts from Python: you know loops, functions, lists, classes and recursion, so the first unit is mostly about what's different. It ends with a proof checker you wrote in JavaScript, compared with the app's own on hundreds of right and wrong proofs.

*Unit outline.* Unit 1, the language, coming from Python: names that can and can't change, numbers and text, `===`, choices and loops, functions, reading errors. Unit 2, data: arrays, objects, changing and picking whole lists, sorting, copies and originals, Map and Set, patterns in text, JSON. Unit 3, larger programs: functions that remember, classes, modules, trees, testing your own code. Unit 4, waiting: timers, promises, `async` and `await`, fetching something that may fail. Unit 5, pages: what happens when you open one, HTML, forms, CSS, which rule wins, layouts for a phone and a laptop. Unit 6, pages that do something: finding and making elements, events, keeping what's true apart from what's shown, saving things, a small review page. Unit 7, the app you're using: types (TypeScript), components (the idea behind React), a tour of its code, changing it in your Codespace, how it works without a connection. Unit 8, the proof checker: reading formulas, proofs as data, which lines may be used, the rules one by one, the comparison with the app's checker.

*How it runs.* JavaScript is the language the app itself runs on, so a learner's program could reach into the app, freeze it, or touch your review history. So programs run in a second, separate JavaScript engine (QuickJS, half a megabyte, open source under the MIT licence), closed off from the app, which stops a program after a fixed amount of work, the same on every device. Waiting and fetching are played: a timer of ten seconds is over at once, and a file is fetched from the card, never from the internet. Web pages run in a closed-off frame of the real browser, because only a real browser can say how a page looks and what a click does.

*How you practise.* The three kinds of card from the Python course (write a program, say what it prints, put the lines in order) work for JavaScript too. One new kind: you write a small web page, or part of one, see it live while you type, and the app checks what it is and does. It clicks, types and measures, in a narrow and a wide window where that matters. Every program is run again by the tests, and every page is opened in a real browser there.

*In the Lab.* A JavaScript tab with two sides: a program with its output, and a page with its HTML, CSS and JavaScript next to what it looks like.

## COURSE 10 SYLLABUS: AUTOMATA AND FORMAL LANGUAGES

*Status: Claude (delegated), 2026-12-26.* Chosen under BRIEF.md Addendum 9. It fills in the outline of Course 10 and changes nothing in it.

*The material.* Two good books on this are free to read: Jeff Erickson's notes "Models of Computation" (CC BY-NC-SA) and "Introduction to Theory of Computation" by Maheshwari and Smid (CC BY-SA). Both ask that changed versions keep their licence, so nothing is copied; the lessons are our own, in the usual order, and the course page links to both.

*Where it starts and ends.* It starts from a question you already know from Lojban: is this sentence grammatical, yes or no? A language is taken as nothing but the set of its sentences, and the course asks what kind of machine can tell what's in and what's out. It ends with two programs of yours in Python: a regular-expression engine that never gets slow, and a parser generator, which takes a grammar as text and gives a parser. You write a grammar for a piece of Lojban, and its verdicts are compared with those of camxes.

*Unit outline.* Unit 1, machines with states: words and languages, following a machine, building one, counting with states, endings, two machines at once, a machine in Python. Unit 2, several ways at once: guessing, following every way, moves without reading, turning guesses into sets, what guessing saves. Unit 3, expressions: the three operations, writing them, from an expression to a machine and back, what Python's `re` adds, patterns that take forever. Unit 4, what states can't do: too few states, telling words apart, the smallest machine, the pumping game, proofs that no machine exists. Unit 5, grammars: rules that make words, derivations and trees, two trees for one sentence, who binds tighter, a parser by tables. Unit 6, a stack: machines with a stack, grammars and stacks, what one stack can't do, the ladder of languages. Unit 7, parsing in practice: words before sentences, one function per rule, rules that call themselves first, choosing in order (PEG), looking ahead, reading camxes. Unit 8, machines that can do everything: Turing machines, building them, one machine for all programs, the question no program can answer, what else follows from it. Unit 9, the project: the expression engine, then the parser generator, then Lojban.

*How you practise.* Six new card kinds. You write a machine, an expression or a grammar; machines are drawn while you type. You follow a machine letter by letter by tapping its states. You tap the words that belong to a language. You derive a word from a grammar, one rule at a time. You find an example, such as a word that one expression takes and another doesn't. And you play the pumping game against the app, which always makes the split that's worst for you. For machines with states and for expressions, the app doesn't try examples: it proves that yours and the model answer take exactly the same words, or shows the shortest word on which they differ. For grammars and stronger machines no such method can exist (Unit 8 says why), so there it compares every word up to a fixed length. The programs are in Python, with its steps counted, as in Course 6.

*In the Lab.* A Machines tab: write a machine, an expression or a grammar, see it drawn, try words on it step by step, turn one form into another, and ask whether two of them are the same.

## COURSE 11 SYLLABUS: METALOGIC

*Status: Claude (delegated), 2026-12-26.* Chosen under BRIEF.md Addendum 9. It fills in the outline of Course 11 and changes nothing in it.

*The material.* Richard Zach's two books from the Open Logic Project, "Sets, Logic, Computation" (Fall 2025) and "Incompleteness and Computability", both CC BY 4.0 (checked 2026-12-26). They use the notation of forall x, so everything from Course 1 carries over. The lessons follow their order and their proofs, shortened and retold for reading on a phone, with the credit on the course page. Resolution (Unit 7) isn't in them; those lessons are our own.

*Where it starts and ends.* Until now you've used logic. Here logic itself is what you study: what does it mean for a rule to be right, does the proof system find everything that follows, and are there truths that no proof reaches? It starts with sets, because every definition is written in them, and ends with three programs of yours: a checker of truth tables and models, a prover, and a Prolog written in Prolog.

*Unit outline.* Unit 1, sets: members, parts, combining sets, pairs and relations, functions, the set that breaks everything (Russell). Unit 2, infinity: the same size, lists without end, the zigzag, the diagonal, always something bigger, more questions than programs. Unit 3, proofs about every formula: induction on numbers, induction on formulas, definitions that follow the formula, how many connectives you need. Unit 4, structures: what a model is as a set, truth defined exactly, what a formula can say and what it can't, theories and their models, structures of the same shape. Unit 5, soundness: following and proving, rule by rule, the whole proof, why the rules for quantifiers have conditions. Unit 6, completeness: the plan, sets that answer everything, a witness for every "there is", the model made of names, then what follows: compactness, numbers beyond all numbers, Skolem's paradox. Unit 7, proof by machine: clauses, resolution, matching with variables, getting rid of quantifiers, what Prolog does with it. Unit 8, computing: functions built from almost nothing, one that grows too fast, sets that can only be listed, no method decides what follows. Unit 9, incompleteness: the language of arithmetic, proofs in a small theory of numbers, formulas as numbers, a sentence about itself, the first and second theorem, truth can't be defined, and what all this does and doesn't say about minds and machines. Unit 10, the projects.

*How you practise.* Five new card kinds. You write sets, and the app works out whether they're right. You build a structure in which given sentences are true and others false. You write a formula that's true of exactly the right things, in a drawn structure or among the numbers. You refute a set of clauses by resolution, tapping which two to combine. And you put the steps of a proof in order: the app knows which step needs which, so every right order counts, and it says when a step comes too early or doesn't belong. The proof checker learns the language of arithmetic, so you write real proofs about numbers. The programs are in Python and Prolog, as before.

*In the Lab.* A Metalogic tab with three sides: a calculator for sets, formulas about numbers (which numbers make it true, and which number the formula itself is), and a prover that shows each step.

## COURSE 12 SYLLABUS: MODAL AND NON-CLASSICAL LOGIC

*Status: Claude (delegated), 2026-12-26.* Chosen under BRIEF.md Addendum 9. It fills in the outline of Course 12 and changes nothing in it.

*The material.* Three texts, all CC BY 4.0 (checked 2026-12-26): the modal part of forall x: Calgary, whose proof rules the app uses exactly; Richard Zach's "Boxes and Diamonds" from the Open Logic Project, for frames, trees, time, knowledge, conditionals and intuitionistic logic; and the Open Logic Project's part on many-valued logic, which its authors still call a draft. The lessons follow them, shortened and retold for reading on a phone, with the credit on the course page. The lessons about Lojban, about checking machines and about SQL's missing values are our own.

*Where it starts and ends.* In Course 1 every sentence is true or false, and that's all there is to say about it. But "it must be so", "it will be so", "she knows it's so", "it ought to be so" and "if it had been so" say more than that, and Lojban has words for all of them. The course gives them a meaning you can draw: several situations, and arrows between them. In the second half it goes back on things that Course 1 took for granted: that everything is either so or not so, and that there are just two truth values. It ends with programs of yours that check formulas in worlds, prove or refute them, check a small machine for mistakes, and solve puzzles about who knows what.

*Unit outline.* Unit 1, must and might: more ways to be true, worlds and arrows, truth at a world, boxes in boxes, two sides of one coin, putting "must" where it belongs, what holds in every world, counter-models. Unit 2, which arrows: necessity needs different arrows than knowledge or duty, five laws and the arrows they ask for, the ladder of systems, what no box can say. Unit 3, proofs with boxes: strict subproofs, possibility, the rules for T, S4 and S5, why the rules never go wrong. Unit 4, trees: looking for a counter-model on purpose, splitting, new worlds and old ones, reading the model off, trees for other arrows, trees that don't stop. Unit 5, time: was and will, Lojban's tenses, the shape of time, a future that branches, next and until, machines as worlds, never and always eventually, checking a machine. Unit 6, knowing and owing: knowledge, who can't tell what apart, several people, everybody knows that everybody knows, saying it aloud, the muddy children, belief, duty. Unit 7, "if" once more: what's odd about →, the strict "if", the nearest worlds, what fails for them, Lojban's "suppose". Unit 8, things in worlds: necessary of a thing or of a sentence, who exists where, names that stay put, the box as "provable". Unit 9, proof in hand: what a proof ought to give you, logic without "either it's so or it isn't", knowledge that grows, what's lost and what isn't, back and forth between the two logics, proofs are programs. Unit 10, between true and false: a third value, SQL's missing values, both true and false, four values, degrees, degrees aren't chances, which logic is right. Unit 11, the projects.

*How you practise.* Four new card kinds, and the old ones learn the new signs. You tap the worlds in which a formula is true. You build worlds and arrows so that a formula comes out true or false, and any model that does it counts. You grow a tree: tap a line and the app applies its rule, until every branch closes or one stays open and shows you a counter-model. You fill in truth tables with three or four values. The proof checker learns strict subproofs and the rules of K, T, S4 and S5, and can also be told to do without the rules that intuitionistic logic rejects. When you put a sentence into signs, the app proves that yours and the model answer say the same, or shows a world where they differ. The programs are in Python, as before.

*In the Lab.* A Worlds tab: draw a model and ask it things, let the app look for a proof tree or a counter-model in the logic you choose, write a proof with boxes, and make tables with more than two values.

## COURSE 13 SYLLABUS: HIGHER-ORDER LOGIC AND TYPE THEORY

*Status: Claude (delegated), 2026-12-27.* Chosen under BRIEF.md Addendum 9. It fills in the outline of Course 13 above. One thing changes for the better: AnTT turned out to run inside the app. I got it to compile for the browser, so this course needs no Codespace, no runner and no switch in Supabase, and it works offline and on the phone like every other course. (The runner is still the plan for Rattle itself, Course 15.)

*The material.* The lessons are our own, written for this app, because no free textbook covers this path at this level: the lambda calculus, types and Church's logic follow the standard presentations (Church 1940, and the articles on type theory and higher-order logic in the Stanford Encyclopedia of Philosophy, which we cite but don't copy), and Richard Zach's remarks on second-order logic from the Open Logic Project (CC BY 4.0). AnTT and its library come from Anthropic's Rattle repository, Apache 2.0, and its primer is the source for Unit 9.

*Where it starts and ends.* First-order logic can say that everything has a property, but not "whatever is true of a is true of b", because that talks about properties themselves. This course lets a variable stand for a property, a function, or a function of functions. To say which of those makes sense where, everything gets a type. Then comes the surprise that computing and proving are the same activity: a proof of "if A then B" is a program that turns a proof of A into one of B. It ends in a real proof assistant, where you write proofs as programs and a machine checks each one, and with an interpreter and type checker of your own.

*Unit outline.* Unit 1, everything is a function: functions without names, applying is putting in, more than one input, what a name belongs to, names that get caught, which step first, does it ever end. Unit 2, building with nothing but functions: true, false and if, pairs, numbers, plus and times, taking one away, a function that uses itself, and why this is all of computing. Unit 3, types: why types, reading and writing them, the three rules, finding a type by yourself, a term for a type, pairs and choices, what types give and what they cost. Unit 4, logic in types: sentences and properties as types, properties as variables, saying it with signs, being the same, sets, "most" and "all" as functions, what only this logic can say, Lojban's properties and its variables for relations. Unit 5, proving with properties: putting in a property, working out on a line, "there is a property", same members, same set, Cantor's theorem, induction as one sentence. Unit 6, the price: standard models, the numbers pinned down, no proof system finds everything, Henkin's other models, is it still logic? Unit 7, proofs are programs: sentences as types, "and" and "or", "not", simplifying a proof is running it, what classical logic adds, "all" and "there is". Unit 8, types that depend: types that mention values, functions and pairs whose type depends, a type of types, being equal as a type. Unit 9, AnTT: a first file, holes and goals, data and cases, going down a number, the first induction, changing one side into the other, lists, saying what a program should do, letting tactics do it, functions that agree, equality as a path, and how far to trust it. Unit 10, the projects.

*How you practise.* Six new card kinds. You tap the part of a term to work out next, until nothing is left to do. You write a term, and the app tries it: does it compute what's asked, does it have the type that's asked? You say what type a term has, or that it has none. You put a sentence into higher-order signs, and the app looks for a small model where yours and the answer differ; the Fitch proof checker from Course 1 learns to put properties in for variables. And you fill the holes in an AnTT file, which AnTT itself checks. The interpreter and the type checker are in Python, as before.

*In the Lab.* A Types tab with four sides: a calculator for terms (every step, the type, and the number if it is one), sentences of higher-order logic, proofs in it, and an editor for AnTT files with its goals and messages.

## COURSE 14 SYLLABUS: OPERATING SYSTEMS AND LINUX

*Status: Claude (delegated), 2026-12-27.* Chosen under BRIEF.md Addendum 9. It fills in the outline of Course 14 above. Two things are better than planned. The practice Linux now has a real C compiler in it (Tiny C, about 370 KB with its headers), so C programs are compiled and run on a real Linux inside the app, offline, on the phone too. And because of that, the shell and the memory allocator at the end are written in C, the language real ones are written in, not in Python.

*The material.* The lessons are our own. They follow the order of "Operating Systems: Three Easy Pieces" (Arpaci-Dusseau; free to read online but not openly licensed, so nothing is copied and most units name the chapters to read next). What's said about Linux is tried in the practice Linux, whose kernel is 6.19.

*Where it starts and ends.* Course 8 built a computer that runs one program. Yours runs hundreds at once, each as if it had the machine to itself, and one that crashes doesn't take the others with it. This course shows how that's done. First comes C, because it hides nothing: you see addresses, bytes and who has to give memory back. Then the three big ideas: how one processor is shared by many programs, how each gets a memory of its own, and how things that happen at the same time don't ruin each other. Then files, which have to survive a power cut. It ends with two programs of yours: a shell like the one you've been typing in, and the part of C that hands out memory. Both come back in Course 15, where Rattle rules out by proof the mistakes you'll have made here by hand.

*Unit outline.* Unit 1, C for someone who knows Python: a first program, numbers with a size, choices and loops, functions, text as a row of bytes, what comes in from outside, what the compiler says and what it doesn't. Unit 2, memory in your hands: addresses, arrays, handing over an address, structs, the stack, the heap, a list that's linked, the five mistakes. Unit 3, programs that run: the system and the rest, asking the system for something, what a process is, making one, becoming another program, waiting, redirecting, pipes, signals. Unit 4, whose turn is it: taking the processor back, first come first served, cutting in, learning from the past, fair shares, being nice, several processors. Unit 5, a memory of one's own: an address isn't a place, moving a whole program, pages, what's in a page table, remembering translations, tables of tables, memory only when it's touched, when memory is full, what Linux shows you. Unit 6, sharing out the heap: a list of gaps, which gap to take, joining gaps, what gets lost. Unit 7, at the same time: threads, when they get in each other's way, locks, what a lock is made of, waiting for something, producers and consumers, counting permits, stuck for good, how not to get stuck. Unit 8, what stays: disks, a file system on a disk, finding a file, folders are files too, what's saved when, power cuts, the journal, files from C. Unit 9, Linux as a whole: from power on to the prompt, everything is a file, who may do what, containers, computers inside computers, and Windows beside it. Unit 10, the projects: a shell and an allocator.

*How you practise.* Eight new card kinds. You write C, and the app compiles it in the practice Linux and runs it with several inputs; where memory is the point, it runs with a checker that names the line that reaches where it mustn't. You say what a C program prints. You fill in who gets the processor when, under a given rule. You translate addresses by hand. You say which page is thrown out. You find the order of steps in which two threads ruin something, or get stuck. And you write the threads' steps yourself, and the app tries every possible order, so "it worked when I tried" isn't enough. You tap the disk blocks that a piece of work reads or writes, and say what's wrong with a disk after the power went halfway. The tasks at a terminal come from the computer-skills lane.

*In the Lab.* A Systems tab with five sides: C, whose turn, memory, threads, and disk.

## COURSE 15 SYLLABUS: RATTLE

*Status: Claude (delegated), 2026-12-29.* Chosen under BRIEF.md Addendum 9. It fills in the section "Course 15: Rattle" above.

*What changed since the plan.* The plan said that everything in this course waits for a Codespace. Most of it doesn't have to. When Rattle compiles a function it leaves a list of statements to prove, and those are written in AnTT, which has run inside the app since Course 13. So everything about contracts, loop invariants and proofs is graded in the app, offline, by the same prover that Rattle itself uses, tactics included. Only building and running a whole Rattle program needs the runner. Those cards say so, and until a runner is up you compare your program with a model answer and rate yourself.

*The material.* The lessons are our own. They follow Rattle's guide, reference and threat model (github.com/anthropics/rattle, Apache License 2.0), pinned to one commit, and say where those are thin. Every program shown has been built by Rattle itself; what the lessons say it prints, refuses or leaves open is copied from that build.

*Where it starts and ends.* Course 14 ended with five mistakes that C lets you make with memory. This course is about a language that lets you make none of them, and then goes on to rule out wrong answers. First comes the part of Rattle that's like Rust, and why its strange rule about who owns what is worth it. Then plain Rattle, where a program that might overflow or read outside a list isn't built at all until you've shown that it can't. Then the step this whole app has been heading for: you say in logic what a function promises, and prove it. It ends with a classifier of Lojban words whose answer about gismu is proved against a definition, not just tested, and with a sober look at what "proved" leaves out.

*Unit outline.* Unit 1, a language like Rust: a first program, numbers with a size, everything is an expression, loops, structs, text and lists, what the compiler says. Unit 2, who owns it: moving, copying, dropping, lending to read, lending to change, one writer or many readers, slices, how long a loan lasts, the five mistakes again. Unit 3, shapes of data: enums and match, maybe nothing, things that go wrong, methods, traits, generics, closures, iterators. Unit 4, nothing by accident: plain Rattle, sums that owe a proof, places that owe a proof, values you can't just drop, panicking and never ending. Unit 5, promises: requires, ensures, what a clause sees, before and after, definitions of your own, promises that say too little, promises nobody can keep. Unit 6, proving them: a goal and what's known, letting the machine search, when it finds a counterexample, one case for each branch, lemmas by induction, a fact stated once. Unit 7, round and round: what stays true, starting and keeping and ending, finding an invariant, going through a list, getting to the end, functions that call themselves, binary search. Unit 8, types that keep their word: a field for a fact, what others see of a type, traits with laws, promises for any type, a stack. Unit 9, below the line: raw pointers, what unsafe means, owning a place, the star, a swap by hand, what a verdict says and what it leaves out, telling a machine from a mathematician. Unit 10, a word classifier: what a Lojban word looks like, the shapes in AnTT, a program that never crashes, the proof about gismu, against the whole dictionary, and what comes next.

*How you practise.* Three new card kinds, and the AnTT cards of Course 13 with numbers, lists and tactics added. You tap the places in a program that owe a proof, or the one line that the compiler refuses. You say what a program prints, or how the compiler answers. You write programs, which the runner builds and proves. You write contracts: the app has a set of right and wrong functions, and a good contract accepts the right ones and refuses the wrong ones, which is proved case by case. You write invariants, and the app proves that yours holds at the start, is kept, and is enough at the end, or shows the numbers at which it fails.

*In the Lab.* A Rattle tab with the prover for contracts and invariants, and a place to write a program for the runner.

## COURSE 16 SYLLABUS: COMPILERS AND INTERPRETERS

*Status: Claude (delegated), 2026-12-29.* Chosen under BRIEF.md Addendum 9. It fills in the outline of Course 16 above.

*Our own language instead of a book's.* The outline follows part 2 of Nand2Tetris and then "Crafting Interpreters". For the first, the reasons from Course 8 still hold: its authors ask that solutions stay private. The second has free code (MIT) but text that may not be changed. So the course goes the same way with a language of its own, called Sprig: whole numbers, true and false, choices, loops, functions, lists. It's small enough that you write every part of its compiler yourself, in Python, and it runs on Twig, the computer you built from gates in Course 8. With that the line is complete, from one kind of gate up to a program in a language of your own. The course page links to both books.

*Where it starts and ends.* You can already turn text into a tree (Course 10), and you know what types are for (Course 13). This course begins there. What does a program *mean*? First you walk through the tree and do what it says: an interpreter. Then you find mistakes before anything runs. Then you translate: into the instructions of a machine with a stack, and from there into Twig's sixteen instructions. After that it's about being good at it: fewer steps, fewer registers, memory that cleans up after itself. And one unit asks the question that Rattle asks: how do you know that a compiler is right? For a small one you prove it, in AnTT. It ends with a second language that uses the same compiler: Spati, whose words are Lojban, so that a program reads like Lojban sentences.

*Unit outline.* Unit 1, from text to machine: what a compiler does, a tour of Sprig, one program seen at every stage, interpreters and compilers. Unit 2, reading Sprig: words with their places, expressions by strength, statements, saying well what's wrong, going on after a mistake. Unit 3, doing what it says: values, names and where they're valid, choices and loops, functions, returning, functions that remember. Unit 4, mistakes found beforehand: which name is meant, types for Sprig, checking types, types that are worked out, what a checker can promise. Unit 5, a machine with a stack: instructions for a stack, expressions, names as places, jumps, calling, running it. Unit 6, down to Twig: the stack in Twig's memory, one instruction at a time, calling on real registers, multiplying without an instruction for it, lists in memory, printing and drawing, the whole compiler. Unit 7, doing it better: working out what's known, looking through a small window, pieces without jumps, which values are still needed, sharing out registers, how much it brings. Unit 8, is it right: comparing with the interpreter, programs made at random, what "right" means, a proof for a small compiler, why Rattle checks its own output. Unit 9, memory that cleans up: what's garbage, counting references, mark and sweep, moving what's alive, what it costs. Unit 10, the big ones: a compiler that compiles itself, how the first one came about, whom to trust, compiling while it runs, what your laptop's compilers do. Unit 11, Spati: a language with Lojban words, its grammar, the same tree, checking, a game on Twig's screen, and a last round without help.

*How you practise.* Seven new card kinds. You write a program in Sprig, and the app runs it with several inputs. You write instructions for the stack machine, or fill in what's on the stack after each one. You put brackets where the grammar puts them. You tap which variables are still needed at a line. You share out registers so that nothing gets overwritten. And you play garbage collector: tap what may go. The parts of the compiler are written in Python and tested against the app's own compiler with programs you haven't seen, and the proof is checked by AnTT.

*In the Lab.* A Compiler tab: write a program in Sprig or Spati and see its words, its tree, the stack machine's instructions and Twig's, step through any of them, and watch what each improvement saves.

## COURSE 17 SYLLABUS: NETWORKING

*Status: Claude (delegated), 2026-12-30.* Chosen under BRIEF.md Addendum 9. It fills in the outline of Course 17 above.

*Real networks inside the app.* The practice Linux gets several computers in one. Linux can split its network into parts that know nothing of each other (that's what containers are made of, Course 14), and join them with virtual cables and switches. So the app can put a small internet in front of you, with your own computer, a router, a name server and a web server, let you look at every packet with the same tools that professionals use, and break something for you to find. It all runs offline and on the phone, and nothing in it can reach your real network. The image grows by one or two megabytes for it.

*The material.* The lessons are our own. They follow the order of "Computer Networks: A Systems Approach" (Peterson and Davie, CC BY 4.0), which the units name for reading on, and the standards themselves (the RFCs, free to read). What's said about Linux is tried in the practice network.

*Where it starts and ends.* You know how one computer works, from gates to processes. This course joins them. How can two machines agree on anything when every message between them may be lost, come twice, or come in the wrong order? How does a packet find its way through eighty thousand networks that nobody runs as a whole? Why doesn't the internet choke when everybody sends at once? Then the parts you use every day: names, the web, and how two strangers agree on a secret while everybody listens. It ends with an internet of your own: you give it addresses and routes, names, a web server with encryption explained, and you repair it when it's broken.

*Unit outline.* Unit 1, how it all fits: what happens when you open a page, packets, layers, one thing wrapped in another, how fast is fast, the practice network. Unit 2, one wire: bits on a wire, where a message begins, noticing mistakes, a better checksum, Ethernet, switches that learn, circles in the wiring, by radio. Unit 3, from net to net: addresses, prefixes, who has this address, passing packets on, what's in the header, packets that die on the way, too big, getting an address, many behind one address, IPv6, a router of your own. Unit 4, finding the way: telling the neighbours, bad news travels slowly, a map for everyone, networks that belong to somebody, routes as politics, when it goes wrong. Unit 5, nothing gets lost: doors and datagrams, send and wait, which copy is this, many on the way, how many numbers it takes, TCP counts bytes, shaking hands, saying goodbye, how long to wait, not too fast for the other side, what can't be done. Unit 6, sharing the line: queues, the day it collapsed, half as much and one more, starting slowly, is it fair, newer ideas. Unit 7, programs that talk: calling, being called, a stream has no messages, numbers on the wire, many at once, datagrams in C, when the other side is hostile. Unit 8, names: a tree of names, asking the way down, remembering, kinds of records, a question in bytes. Unit 9, the web, and secrets: HTTP, fewer trips, copies close by, a shared secret, agreeing in public, signing, who says so, the TLS handshake, what others still see. Unit 10, your own: a protocol in Lojban, one that survives everything, a resolver, a small internet, broken networks, a last round.

*The Lojban bridge.* Lojban has words for just this. Its reference grammar gives a set of short calls for talking over a bad line: «be'e» asks to send, «re'i» says ready, «je'e» is "got it", «ke'o» is "please repeat", «mu'o» is "over" and «fe'o» is "over and out". In the last unit you turn them into a protocol and prove, by trying everything, that it never delivers a message twice or loses one.

*How you practise.* Seven new card kinds. You read a packet: tap the bytes that hold something, or say what a field is. You choose the line in a router's table that a packet follows. You fill in what routers know after each round of telling each other. You fill in the numbers in a conversation between two computers. You find the losses that make a protocol go wrong. You write a protocol as a small machine for each side, and the app tries every way in which messages can get lost, come twice or be late. And you say how much a sender may have on the way after each round. Tasks in the practice network and programs in C and Python make up the rest.

*In the Lab.* A Network tab: paste a packet and see every field, try a protocol against every accident, watch senders share a line, and a practice network to wire up yourself.

## COURSE 18 SYLLABUS: SECURITY IN DEPTH

*Status: Claude (delegated), 2026-12-30.* Chosen under BRIEF.md Addendum 9. It fills in the outline of Course 18 above.

*Attacks, but only on machines built for it.* You learn to defend something by seeing how it breaks. So you break things here: small programs, pages, computers and networks that were made with a hole in them, inside the app, with nothing real behind them. Each hole is then closed by you, and the attack has to fail afterwards. The course says early on what the law says: trying the same on somebody else's system without being asked is a crime nearly everywhere, however harmless it was meant. Programs whose only use is harm (viruses, ransomware, floods) are explained so that you can recognise and stop them, and never written.

*The material.* The lessons are our own. They follow the order of the "Computer Security" textbook of UC Berkeley's CS 161 (CC BY-SA 4.0), which the units name for reading on, with Ross Anderson's "Security Engineering" (free to read) for how it goes wrong in the world and the OWASP Cheat Sheets (CC BY-SA 4.0) for the web.

*Where it starts and ends.* The skills lane told you what to do: a password manager, updates, backups. This course says why, and what's behind it. How does a text that's too long take over a program? Why does a lock that nobody can pick still get opened? What does it mean that something is "secure", and can it be proved? It uses C and Linux from Course 14, SQL from Course 7, web pages from Course 9, networks from Course 17, and the logic of knowing from Course 12. It ends with four machines that you break into and then repair, and a plan for your own devices.

*Unit outline.* Unit 1, thinking like an attacker: what's worth protecting and from whom, where trust ends, trees of attacks, rules that have held for fifty years, what's allowed. Unit 2, memory gone wrong: the stack once more, writing too far, the variable next door, where the function returns to, numbers that wrap round, the guards that systems put up, going round them, languages in which it can't happen. Unit 3, more power than it needs: programs that run as somebody else, the wrong program by the right name, texts that become commands, paths that lead out, checked and then changed, giving power away, walls. Unit 4, good locks used badly: hidden isn't sealed, patterns that shine through, the same stream twice, seals that can be stretched, an error that says too much, numbers that can be guessed, how long it takes gives it away. Unit 5, who are you: storing passwords, guessing them, making guessing slow, a second factor, keys instead of passwords, staying signed in. Unit 6, the web: a question inside an answer (SQL), foreign scripts in your page, requests you never made, which site may read what, whose bill is this, asking the server to ask. Unit 7, on the wire: pretending to be the router, false names, looking which doors are open, a firewall, floods, being downgraded, who sees where you go. Unit 8, protocols with an enemy in the middle: messages with locks, an enemy who can do everything but break them, repeating an old message, seventeen years unnoticed, who knows what, putting it right, saying it in Lojban. Unit 9, finding holes and noticing burglars: random input, reading for holes, whose code is that, how malware works, alarms and false alarms, what the log says, the morning after. Unit 10, all of it: secrets that don't leak, what a proof covers, four machines, your own plan, a last round.

*The Lojban bridge.* A security protocol is a conversation in which somebody lies. Lojban marks how you know what you say: «ti'e» for hearsay, «ja'o» for what you've concluded, «ju'a» for what you simply state. In Unit 8 you read a protocol aloud that way and see at which step hearsay is taken for knowledge. That's exactly where the famous attack goes in.

*How you practise.* Six new card kinds. You find the input that makes a program do what it mustn't, and see it happen. You fill a buffer and watch the bytes run over what lies behind it. You play the enemy in a protocol: listen, hold back, repeat, pretend. You write a protocol, and the app looks for an attack. You write the rules of a firewall, and the app finds the packet that gets through wrongly. You choose measures in a tree of attacks, as cheap as possible. Closing a hole is a program card: the attacks must fail and everything else must still work. Tasks on the practice Linux and the practice internet make up the rest.

*In the Lab.* A Security tab: fill memory and watch, try a protocol against the enemy, a tree of attacks of your own, and what a password is worth.

## BRIDGE PROJECTS

Each one is placed in the course that unlocks it, so it uses only what you've learned.

In Course 2 (Lojban): translate Lojban sentences into logic by hand, checked on small models.

In Course 3 (Prolog): a family-tree and word-relations knowledge base, then a Lojban-to-logic translator for a growing part of the grammar, written with DCGs. Inputs are confirmed by camxes; outputs are tested against expected formulas.

In Course 4 (Python): a Lojban glosser and place-structure quiz generator built on the real dictionary file.

In Course 5 (probability): your Course 3 knowledge base made uncertain in ProbLog, so it answers "how likely" instead of "yes or no," checked against the app's own inference engine; and the Lojban likelihood and evidentials lesson.

In Course 7 (databases): the Lojban dictionary loaded into SQL, queried for word families and place structures, with every query checked against Prolog answers to the same questions.

In Course 8 (computer architecture): every chip you build is a truth-functional formula from Course 1; you'll prove small chips equivalent to their truth tables, then build the assembler in Python.

In Course 9 (JavaScript): a proof checker for truth-functional logic, tested against the app's own checker on a set of right and wrong proofs.

In Course 10 (automata): a regular-expression engine and a small parser generator; compare your grammar's behavior with camxes.

In Course 11 (metalogic): truth tables, a model checker and a resolution theorem prover in Python, then a Prolog interpreter written in Prolog.

In Course 13 (higher-order logic): an interpreter and type checker for the simply typed lambda calculus.

In Course 14 (operating systems): a tiny shell and a memory allocator in C, tested in the sandbox, which Rattle then revisits with proofs.

In Course 15 (Rattle): the verified Lojban word classifier above, tested against camxes on the whole dictionary.

In Course 16 (compilers): a compiler for a small Lojban-flavored programming language down to the computer you built in Course 8.

In Course 20 (semantics): extend the lambda-calculus interpreter to compute meanings for a slice of Lojban and English.

In Course 24 (NLP): an n-gram language model, then a tiny transformer, trained on the Lojban corpus. The test is what share of their generated sentences pass the parser, a direct, measured comparison of statistics and neural networks against grammar rules.

In Course 25 (AI), the capstone of everything: a Lojban conversation agent that parses what you say, turns it into logic, reasons over a Prolog knowledge base with uncertainty from Course 5, and answers in grammatical Lojban, with an optional language-model front end that the parser gates.

## THE CONCEPT MAP

Each course lists its concepts with IDs, which lessons teach them, and links to other courses' concepts: "needs," "is the same idea as" and "is used by." The app draws these as a map, colors what you know (from your review data), and jumps to a lesson from any node. A test in `npm run check` fails if any link points at a concept or lesson that doesn't exist, or if a course concept is missing from the map.

*Map details (Claude (delegated), 2026-12-25).* On a phone a free-floating web of 45 ideas is unreadable, so concepts sit in rows by unit with lines to what they need, and tapping one lights up only its own links and opens a panel with its lesson. Gold lines go to what it needs, blue lines to what uses it. "Known" means 80 percent of a concept's cards are solid (the scheduler expects you to recall them in three weeks). An "All subjects" view shows all the planned courses and how they build on each other, with unbuilt ones dashed. Links between ideas in different courses are added as each course is built, since a link may only point at something that exists.

## TECH STACK, IN PLAIN LANGUAGE

*Look (Sean's request, 2026-12-19).* The app matches the visual style of Sean's knowledge app (seanryanhoffman/knowledge): dark only, near-black greys (#121212 background, #171717 panels), the Newsreader serif for headings and an italic serif wordmark, pill-shaped buttons and section switcher, small uppercase labels. Newsreader (SIL Open Font License) is bundled with the app so it works offline.


*The app.* A website that installs like an app and works offline, built with TypeScript, React and Vite. These are the most widely used tools for this, which means future build sessions make fewer mistakes. Data lives on each device in the browser's database (IndexedDB, through Dexie).

*Your history can't be lost by a merge.* Every review is saved as a permanent record that is never edited, only added to, and card schedules are recomputed from those records. Syncing two devices means combining their records, which can't overwrite anything. The backup file is the same records in one file, and importing it combines rather than replaces.

*Sync.* A free Supabase project stores the review records. You sign in with an emailed link, no password, and database rules make the records readable only by you. The free tier pauses after a week without use. The app keeps working offline while it's paused, and unpausing is one click. On iPhone, add the app to your home screen; that also protects its data from Safari's automatic cleanup.

*Sync details (Claude (delegated), 2026-12-19).* The sign-in email carries a 6-digit code as well as the link, because on the iPhone a link tapped in Mail opens Safari rather than the home-screen app. The server table only accepts new rows from their owner and has no way to change or delete one, matching the app's append-only log. Recommended project: reuse Sean's existing free Supabase project (one new table, `logic_reviews`), which needs his go-ahead and two dashboard settings only he can change; the steps are in `docs/SYNC_SETUP.md`. "Cards studied" and "solid" on the progress page: a card counts as solid once the scheduler expects you to still recall it in three weeks. Finish dates use the last two weeks' pace of new cards (the daily cap until there is a week of history) and assume one main course at a time, in order.

*Checkers.* The app's own proof checker and model checker for logic (and later the lambda calculus); camxes for Lojban; SWI-Prolog's WebAssembly build for Prolog; Pyodide for Python and ProbLog; the browser for JavaScript and WebPPL; SQLite's WebAssembly build for SQL; the app's own Bayesian-network engine and calibration scoring; the app's own simulator for chips and for Twig, the computer of Course 8; v86 for the Linux sandbox; AnTT's own WebAssembly build for AnTT; the Tiny C Compiler inside the sandbox for C; and the Codespace runner for Rattle. Heavy parts load only when a course needs them and then stay cached for offline use.

*The Linux sandbox.* v86 (open source, BSD license) simulates a small PC running Linux entirely inside the app, with no server, so it works offline and on the phone (slower there, but usable). It resets to a clean state with one tap, so deleting everything is a safe lesson. A hidden script inside it checks each task. I chose it over WebVM, which is faster but depends on a proprietary engine and streams its disk from the company's servers. Your real laptop's WSL is used only for lessons about your real laptop.

*Sandbox and side-lane details (Claude (delegated), 2026-12-19).* The sandbox is a 9 MB Linux image built with Buildroot (kernel 6.19, BusyBox, bash, nano, since M10 git, since M22 a C compiler and `strace`, and since M25 networking tools; `sandbox/README.md`), fetched the first time a task or the Lab's Linux tab needs it and then kept for offline use. The first start boots Linux once (a few seconds) and saves the booted machine in the browser; after that every start and every Reset restores that copy in about a second. Each task starts on a freshly reset machine with its own files in place, so one task's leftovers can't confuse the next; free practice lives on the Lab's Linux tab. The phone gets a row of keys the iPhone keyboard lacks (Tab, Ctrl-C, arrows). Checks can see the files, the folder the learner's shell is in, and the commands typed. The side lane gets a third of each day's new cards (about 8 of 25), spread evenly through the main course's, from the first session on; a lane with nothing left gives its share to the other, and the Progress page projects both lanes that way. The short check at the start of each unit that lets you skip ahead is not built yet; it comes with side lane part 2 (M8), and until then the everyday-skills cards move quickly because they are short recall and multiple-choice cards. Manual pages are left out of the small image, so the lessons teach `--help` here and mention `man` for a full Linux system.

*Online-only exercises (my call, as you asked).* Only Rattle needs anything beyond the app itself; see the Rattle section. (AnTT was on this list until it turned out to run in the browser, 2026-12-27.) Everything else grades offline.

*Entering proofs and logic symbols on a phone.* A tap keyboard for the logic symbols and a line-by-line proof editor, designed for the iPhone first.

*Audio.* eSpeak NG generates the Lojban audio during the build, and the files are committed. A test checks that every bundled sentence has a matching audio file.

*Lojban course details (Claude (delegated), 2026-12-26).* The first half is 22 lessons in five units. Unit 1, sounds: vowels, consonants, stress and word shapes. Unit 2, first sentences: claims, up to five places, «lo» and «cu», names, greetings. Unit 3, asking and reacting: yes-or-no questions and «na», «ma» and «mo», pronouns, requests, feelings. Unit 4, moving the pieces: «se» to «xe», «fa» to «fu», tanru, «be», «pe», joining. Unit 5, numbers and time: counting, how many, past, present and future. The second half (M9) covers the rest of la karda: subordination, abstractions, tenses in full, prepositions, more connectives, letters and quoting. Words come mostly by how often they appear in Tatoeba's Lojban sentences. The example sentences are written by AI and labelled so on the course page; tests hold them to the parser, the dictionary and the place structures. The voice speaks at 135 words a minute, with a slow button. Recordings are never kept.

*Lojban course, second half (Claude (delegated), 2026-12-26).* 25 more lessons in four units, 47 in all. Unit 6, sentences inside sentences: «nu», «du'u», «poi» and «noi», «ka», comparing, «kau», «tu'a» and the closing words. Unit 7, time, place and reasons: the stages of an event, when-clauses and how often, clock and calendar, where, four kinds of because, extra roles. Unit 8, shades of meaning: how you know, scales of feeling, discourse words, shades of not, groups, enough and too many. Unit 9, words and real talk: quoting, letters and short names, compound words, getting unstuck, answering without English, and a capstone. Practice outside the reviews (the daily line, drills, readings, the Claude bridge) is kept in a separate log and never changes the schedule, because the schedule should only learn from recall it chose the time for.

*Skipping units (Claude (delegated), 2026-12-26).* The check asks five to eight questions from across the unit and allows one slip. It's offered at a unit's first lesson and on the course page, and a skipped unit can be brought back at any time.

*Hosting.* GitHub Pages, free, deployed automatically on every push to main. The repo is public now, so this works.

*What `npm run check` proves.* Unit tests for the scheduler, storage, sync merging and every checker. A known-good and known-bad suite for the proof checker and for Lojban. Content tests: every bundled proof checks, every bundled Lojban sentence parses, every bundled program passes its tests, every bundled chip passes its simulator tests, every bundled ProbLog and WebPPL model gives its stated answer and the two engines agree with the app's own inference engine, every calibration question has an answer and a source, every sandbox task's check script passes on its model answer and fails on an untouched machine, every AnTT proof checks, every Rattle example has a fresh receipt, every concept-map link resolves, every language pack (Lojban and the made-up test pack) passes the same language checks, and every sentence has audio. Then the production build and a short browser test of the main screens. CI allows ten minutes, so slow parts run in parallel.

## WEAK SPOTS, RISKS AND ASSUMPTIONS

The proof checker and the course text are mine. The rules come straight from forall x and get tested against the book's own proofs, but a bug in the checker would mark a right proof wrong, or a wrong one right. The checker's test suite is the defense, and a wrong grade you can't explain is a bug to report.

Checking whether two formulas mean the same can't be fully automated. The app tests them on many small models: any difference proves your answer wrong, and no difference is strong evidence, not proof, that it's right. The app says which of the two it is.

The Lojban parser checks grammar, not meaning.

AI and Lojban: now read. The 2026 paper (Tan et al., TMLR) and the benchmark it builds on show older models (GPT-3.5 through o4-mini) writing confident, wrong explanations of Lojban grammar. With no reference material, a model scored 48% on two-way grammar judgments, about chance. With the right dictionary entries and CLL sections provided, it scored 66%. Current Claude models weren't tested. So: AI Lojban is always parser-gated, AI explanations of grammar are never shown as authoritative, and before any paid AI partner, a small test measures current models first. Details in RESEARCH.md.

Rattle is the riskiest course. It was released one day ago, its authors say it's unmaintained and has known soundness holes (a proof it accepts may, rarely, be wrong), there are no tutorials, exercises or community, and its docs assume Rust or are written for AI agents. So nearly all course text is mine, checked only by the compiler accepting the examples. It could also break with new Linux versions, with nobody fixing it. To protect against that, the build pins one exact version and keeps our own copy of the built programs. If it becomes unusable, the fallback is the same syllabus in plain Rust with the Rust Playground, minus the proofs.

The Rattle runner depends on GitHub's free Codespace hours (120 core-hours a month now), which GitHub could change. The one-time build may also need more disk than the free 15 GB of Codespace storage while it runs; if so, it's a few cents of storage or a short paid machine, and I'd ask first.

AnTT uses an advanced kind of equality (cubical type theory) that will be the hardest part of Course 13's last unit. The course will introduce it slowly, but it's less well-trodden than Lean.

The Nand2Tetris course materials' license page couldn't be read reliably from here. The simulator is MIT; I'll recheck the project files and tests before bundling them, and write our own if needed. (Done in M16: nothing of it is bundled, and the course has its own computer and tests.)

v86 simulates an old 32-bit PC, so it's slow for heavy work and on the phone. It's fine for shell lessons; anything heavy runs on the runner instead.

ProbLog's fast solvers don't run in a browser. The app uses its slower pure-Python solver, which handled my test model in 1.6 seconds; fine for course-sized models, too slow for big ones. WebPPL's last release was in 2022: stable, but not actively developed.

The best beginner texts for probabilistic programming (probmods.org) and Bayesian updating (Think Bayes) aren't openly licensed, so they're links, and the probabilistic-logic lessons are mostly my own writing, checked by the engines but not by an outside author.

Calibration questions generated from Wikidata can inherit its occasional errors. Each question links to its source, and a wrong one can be reported and removed.

The language-pack format can only be fully proven by a second real language. The made-up test pack is the stand-in until Lojprob is ready; Lojprob may still need format changes, especially if its grammar can't be written in the same kind of grammar file.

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

M7, Lojban writing: the language-pack format with the made-up test pack, camxes in the app as the Lojban pack's parser, the plain-language parse view, the glosser, and the known-good and known-bad sentence suite.

M8, Lojban part 1: sounds lessons, the audio pipeline, record-and-compare and shadowing, the first half of the lessons, and vocabulary and place-structure cards. Also side lane part 2: the rest of the command line and the WSL lesson.

M9, Lojban part 2: the rest of la karda's coverage, reading and listening with tap-to-gloss, "think in it" and timed drills, the Claude copy-and-paste bridge, your README, and the list of what isn't done. This completes BRIEF.md's v1 done list.

M10 onward: one milestone per course, in the order above, plus side lane part 3 (git) alongside Prolog. Each starts with a syllabus for your approval and ends with its capstone. Course 5's milestone adds ProbLog and WebPPL to the app, the Bayesian-network engine and the calibration track. The Codespace runner (job queue, runner script, the one-time Rattle and AnTT build) is built as part of Course 13's milestone, since its last unit is the first to need it.
