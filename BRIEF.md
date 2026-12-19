# Build brief: a learning app for Lojban, logic, programming and the fields that connect them

## What I want and why

I want to become fluent in Lojban: read and write it, speak and understand it in real time, and eventually think in it without translating from English in my head. I want an app that gets me there as efficiently as the research allows and makes what I learn stick for the long term. I'll use it every day in my morning study block, so it has to work for a focused 20 to 45 minute session and for short gaps on my phone.

I'm a college student (English major) and not very technical, so you make the technical calls and explain them to me in plain language. I sometimes word technical things loosely: treat what's below as my vision, not a spec, and improve on it wherever you know better.

## Step 1: research, then ask, then plan (before writing any app code)

Research first, and back your conclusions with sources:

1. How adults actually reach fluency in a second language: spaced retrieval, comprehensible input, output with fast corrective feedback, automaticity and speed drills, interleaving, and anything newer and better supported.
2. What makes Lojban different to learn: unambiguous grammar, place structures, gismu, rafsi and lujvo word building, attitudinals, phonemic spelling, the small core vocabulary.
3. What Lojban tooling and content exist today. Leads I know of (verify each is current and check its license before bundling anything):
   - Grammar parser: ilmentufa / camxes.js (github.com/lojban/ilmentufa). `camxes.parse(text)` returns a parse tree or throws on ungrammatical input, so it can grade my sentences offline.
   - Dictionaries: jbovlaste (now read-only; its replacement is lensisku.lojban.org), la sutysisku (offline dictionary), the public-domain gismu and cmavo lists.
   - Courses: la karda, the Wave Lessons and the lojban.io "Getting started" course built from them, Lojban for Beginners (CC BY 2.5), and The Complete Lojban Language v1.1 as the reference.
   - Memory scheduling: FSRS through a maintained JS library such as ts-fsrs. Use the newest FSRS version available.
   - Audio: check whether eSpeak NG's Lojban voice is good enough for listening practice.
   - AI quality: mw.lojban.org's news page links a 2026 community assessment of how LLMs perform on Lojban. Read it before relying on any model for Lojban content.

Then ask me all your questions in one batch. At minimum: my current Lojban level, which devices I'll use, how much time a day I have, whether I'll pay for an AI API for conversation practice (and a monthly limit), and where the app should be hosted.

Then write a short design doc for me: the learning method and why it's the best one, what goes in v1 and what waits, the tech stack, and the weak spots, risks and assumptions you're aware of. Wait for my OK before building.

## What the app should help me do

This is my picture. Change it if the research points somewhere better, and say why.

- Remember: one spaced-repetition queue for everything, not just word-to-English cards. Words, place structures, grammar patterns, listening, and producing sentences. Production cards ("say or write this in Lojban") should be graded by the parser where possible.
- Write: free writing and translation exercises checked live by the parser, with the parse shown in plain language and a word-by-word gloss, so I learn from each mistake right away. The parser checks grammar, not meaning; make that clear in the app.
- Read and listen: graded input from freely licensed Lojban texts, with tap-to-gloss on every word and audio.
- Speak: pronunciation drills, shadowing, and record-and-compare. Because Lojban spelling is phonemic, research whether in-browser phoneme recognition can score my pronunciation; if it can't do it reliably, pick the best fallback and tell me the trade-off.
- Think in it: exercises that cut English out, such as describing pictures and scenes, place-structure drills, a short daily journal or inner-monologue prompt, and timed drills that build speed.
- Converse (only if I approve the cost): an AI partner that chats in Lojban at my level. Run every sentence it produces through the parser before showing it to me, because model Lojban is unreliable.
- See progress: a few honest measures (words retained, sentences produced, minutes spoken) and a clear path from zero to holding a conversation. Motivation features only where they help learning, no streak-for-its-own-sake mechanics.

## Constraints, with the reasons

- Works offline and on all my devices, and my review history is saved and easy to back up. I study in different places, and losing review history ruins spaced repetition.
- Free or near free to run. I'm saving for a car.
- Prefer established sources (CLL, the dictionaries, the courses above) over generated content. Any generated example sentence must pass the parser and be labeled as generated, so I don't memorize bad Lojban.
- Calm, fast, uncluttered interface. Less friction means I actually use it daily.
- Repo setup: this repo already has my standard kit (deny rules, Stop hook, CI, verify skill, REVIEW.md, CLAUDE.md). `scripts/check.sh` is locked and runs `npm run check` once a package.json exists, so put every test and the build in that script. Update the verify skill and CLAUDE.md as the app takes shape.

## What needs me and what you just decide

Ask me first: anything that costs money (API keys, paid hosting, subscriptions), creating accounts, making anything public, deleting my data, signing off the design doc, and changing the learning method after sign-off.

Decide yourself and tell me afterwards: stack, libraries, file layout, UI details, content order, bug fixes, refactors.

## What done looks like for v1

1. I can open it from a URL on my laptop and phone, install it, and use it offline.
2. Starting from zero, the lesson path teaches pronunciation and basic sentences and covers at least the core grammar that la karda covers.
3. The review queue runs on FSRS, keeps my full history, and exports and imports a backup file.
4. Writing practice gives live parser feedback, and a test suite of known-good and known-bad sentences passes.
5. Listening and speaking practice work with audio.
6. `scripts/check.sh` runs the tests (parser, scheduler, and content validation that every bundled Lojban sentence parses) plus the build, and it passes in CI.
7. A short README written for me: how to open it, how to back it up, what each mode is for.
8. A list of what isn't done, the known weak spots, and your suggestions for v2.

## How to work

- Break the build into milestones and keep `PLAN.md` and `PROGRESS.md` current, so I can run each milestone in its own fresh session and a separate fresh session can review the work.
- At the end of each milestone, run the checks and show me screenshots of the app before moving on.
- Back up claims with sources, and name your assumptions and weak spots instead of glossing over them.
- If the same mistake happens twice, fix it in the system (a test, a check, or a CLAUDE.md line) rather than one instance at a time.

# Addendum 1: more subjects

## What I want and why

Beyond Lojban, I want to fully learn these, the same way: Prolog, first-order logic, higher-order logic, Python, JavaScript and Rust. By "fully" I mean from zero to being able to read, write and reason in each one without looking things up, and to build real things in the programming languages. Same goals as for Lojban: learn as efficiently as the research allows, and remember it long term.

## What changes in the design

- Build one learning engine with Lojban as the first course, not a separate app per subject. Each subject is a course on the shared engine: one review queue across all of them, the same progress tracking, and the same daily session. Mixing subjects in review is fine where the research says interleaving helps.
- Apply the same method to each subject, adapted to what it is. The parser for Lojban becomes the real thing for each subject: run my Prolog, Python, JavaScript and Rust code against tests, and check my logic proofs with a proof checker. Grade what I produce on whether it actually works, not on whether it matches an answer key.
- "Thinking fluently" here means solving problems and writing proofs and programs without translating step by step or looking up syntax. Include speed and recall drills for syntax and core library functions, reading and explaining other people's code and proofs, and projects that get bigger as I go.
- Connect subjects where it helps learning, not just to be clever. Lojban is built on predicate logic, so the logic courses and Lojban can reinforce each other. Prolog is logic programming, so it bridges both.

## Research for these subjects (verify each, check licenses)

- Curricula to base each course on: for example the Rust Book, Learn Prolog Now!, and forall x (an open-licensed logic textbook). Find the best current option for each subject and tell me why you chose it.
- Running code and checking proofs in the app, ideally offline. Leads to check: Pyodide for Python, the browser itself for JavaScript, SWI-Prolog's WebAssembly build or Tau Prolog, and Lean or a simpler checker for proofs. Rust is the hard one, since a full Rust compiler doesn't run easily in a browser. Find the best option and spell out the trade-off, for example online-only Rust exercises or running them through my laptop.
- What "higher-order logic" should cover for me, and in what order relative to first-order logic and type theory. Propose a scope.

## Order and what done looks like

- Lojban stays the first course, and v1's done list from BRIEF.md still applies to it. Don't hold it back to build the other courses.
- Propose an order for the other subjects, with your reasoning, and make each one its own milestone.
- A course is done when it goes from zero to the full syllabus you proposed and I approved, every exercise is graded by actually running or checking it, its cards are in the shared review queue, it ends with at least one real capstone project or proof set, and `npm run check` covers its content (every bundled program runs and passes its tests, every bundled proof checks).

## Questions to add to your batch

- My current level in each subject.
- The order I want, if it differs from yours.
- Whether online-only exercises are acceptable for anything that can't run offline.

# Addendum 2: related fields, and the repo rename

## Repo rename

I renamed the repo from `lojban` to `logic`, because it now covers much more than Lojban. GitHub forwards the old address, but update your git remote to `https://github.com/seanryanhoffman/logic`. Also update the title in CLAUDE.md and the README so they describe the whole app.

## What I want and why

I want to understand how everything I'm learning connects, not just learn each subject on its own. Add courses for metalogic, natural language processing and artificial intelligence. Then propose any other closely related fields worth adding, such as set theory, computability, type theory, formal semantics, linguistics or philosophy of language. "All related fields" has no natural edge, so give me a bounded list with a short reason for each. I'll pick which ones go in, and you won't add any without my OK. Teach these the same way as the rest: active practice that's actually checked, spaced review, and building real things.

## How the subjects should connect

Teach the connections explicitly, because seeing how the fields fit together is a big part of what I want. A few I know of; find more and better ones:

- Lojban grammar is built on predicate logic, and formal semantics translates natural language into logic. Lojban is unusually clean test material for that.
- Prolog is logic programming, a classic of symbolic AI, and a natural tool for parsing and reasoning about language.
- Metalogic asks what logic itself can and can't do: soundness, completeness, incompleteness and computability. That ties back into the logic courses and into the limits of AI.
- Higher-order logic and type theory connect to the lambda calculus, to how meaning gets built up in formal semantics, and to the type systems of Rust and other languages.
- NLP and AI span the symbolic approach (logic, rules, knowledge representation) and the statistical and neural approaches (machine learning, language models). Teach both, how they differ, and where they're combined.

## What changes in the app

- Add a map of all the subjects and how their concepts connect. Show where I am on it, and let lessons link across subjects.
- Add bridge lessons and projects that use several subjects at once. For example: a Lojban-to-logic translator in Prolog, a Lojban parser in Rust, a small NLP pipeline in Python, a proof checker, or a tiny language model. Propose the best set, ordered so each one builds on what I already know.
- Grade these like everything else. Code runs against tests, proofs go through a checker, and real Lojban gets checked by the parser.

## Research (verify each, and check licenses)

- The best current open curricula and textbooks for metalogic, NLP and AI, each with a reason you chose it.
- What machine learning I can practise on my own devices, in the browser or on my laptop, without paying for compute. Tell me what needs more than that, and the cheapest way to do it.

## Order and what done looks like

- Lojban stays first, and v1 still ends at BRIEF.md's done list. Fit the new courses into the milestone order you proposed, after the subjects each one depends on. For example, metalogic comes after first-order logic, and NLP comes after Python plus some logic.
- Each new course has the same finish line as in Addendum 1: a full syllabus I've approved, exercises that are actually checked, cards in the shared review queue, a capstone, and content tests in `npm run check`.
- The map is done when every course's concepts appear on it, each link between subjects points to a real lesson, and a test confirms that no link is broken.

## Questions to add to your batch

- Which of the extra related fields you proposed I want.
- My current level in metalogic, NLP and AI.

# Addendum 3: decisions from Sean's answers (recorded 2026-12-18)

Recorded from Sean's answers so later sessions follow them. Where this disagrees with the text above, this wins.

- Starting level: zero in every subject.
- Order: first-order logic first, then Lojban, Prolog, Python, JavaScript, Rust, metalogic, NLP, AI. So first-order logic, not Lojban, is now the first course. v1's done list above still applies to the Lojban course, which comes second.
- Add every optional field proposed in docs/DESIGN.md except category theory: formal semantics, probability and statistics, math for machine learning, algorithms and data structures, automata and formal languages, linguistics, modal and non-classical logic, and philosophy of language. Claude places them in the sequence.
- Online-only exercises (Rust, Lean): Claude decides what works best.
- Make the repo public (approved).
- Fine with the whole plan taking years; Sean learns each course as it gets built.

# Addendum 4: replace Rust with Rattle

(Sean titled this "Addendum 3"; it was renumbered because Addendum 3 already records his decisions.)

## What changes

Remove Rust from the app completely and teach Rattle in its place: https://github.com/anthropics/rattle. Rattle is Anthropic's research-preview language. It looks like Rust, but it's dependently typed: functions carry requires/ensures contracts that get proved in AnTT, the proof assistant in the same repo. I want it because it joins programming with the logic and proof work in the rest of the app. Anything in the earlier addenda that mentions Rust now means Rattle. That includes the "Lojban parser in Rust" project idea, which becomes a Rattle project, verified if that's practical.

## Read the real thing first

Clone the repo and read rattle/README.md, rattle/docs/GUIDE.md, antt/docs/primer.md, the demos, and the skills/ folder before you design the course. Base the course on what those actually say, not on guesses from Rust, and tell me where the docs are thin.

## Known constraints (verify each)

- It's a research preview that the README says is unmaintained and closed to contributions. There's no package registry and very little outside material, so most course content will be yours. Every bundled example has to compile and verify with the real compiler, and `npm run check` has to prove that.
- It targets x86-64 Linux only and builds with Bazel, so it won't run in a browser. My laptop runs Windows. Work out the best way for me to run exercises (for example WSL on my laptop, or a remote runner), what it costs, and how the app hands code to it and shows the results. Anything that needs me to install or set something up, give me plain step-by-step instructions.
- Its docs probably assume you already know Rust, and there's no Rust course now. So teach the Rust-like ideas Rattle needs (ownership, borrowing, traits, unsafe) inside the Rattle course, from zero.
- Check whether AnTT could also be the proof checker for the higher-order logic and type theory courses. Compare it with the other options on how reliable it is, how easy it is to use, and whether it can run offline, and recommend one.

## Order and done

Place Rattle after Python and JavaScript, and after enough logic for the contracts to make sense, unless you have a better order. Its finish line is the same as every other course: an approved syllabus, exercises checked by the real compiler and verifier, cards in the review queue, a capstone (a small verified program), and content tests in `npm run check`.

## Question to add to your batch

- Whether I'm OK with Rattle exercises only working when my laptop or a remote runner is available.

# Addendum 5: how computers work, Linux, and using computers well

(Sean titled this "Addendum 4"; it was renumbered because Addendum 4 is the Rattle change.)

## What I want and why

I want to understand computers all the way down and be genuinely good at using them. That means:

- How they're made and how they work, from transistors and logic gates up through the CPU, memory, storage, the operating system, networks and the internet.
- How Linux works: the kernel, processes, the file system, permissions, the shell, package management, and how a Linux system boots and runs.
- How to operate computers well day to day: the command line, files and folders, keyboard-driven speed, backups, security and privacy basics, troubleshooting, and keeping a machine fast and healthy. That covers both my Windows laptop and Linux.

"And so on" has no natural edge, so as in Addendum 2, propose a bounded list of closely related topics worth adding (for example networking, version control with git, or how compilers work), each with a reason. I'll pick which ones go in.

Teach these the same way as everything else: active practice that's actually checked, spaced review, and building real things. I'm not technical yet, so start from zero and don't assume jargon.

## How it connects

- Logic gates are propositional logic in hardware, so link this course to the logic courses.
- Rattle targets x86-64 Linux, and my laptop will need WSL to run it. Make setting up and using WSL a real lesson in this course, so the Rattle setup doubles as practice.
- Compilers, operating systems and machine code connect to the programming courses and to Rattle's verification down to the executable.

## Hands-on practice (research, verify, check licenses)

- Curricula leads: Nand2Tetris (building a computer from logic gates up, with its own hardware simulator and web tools), MIT's "The Missing Semester of Your CS Education" (command line, shell, git, everyday tools), Operating Systems: Three Easy Pieces (free online), and Linux Journey. Find the best current option for each part and tell me why.
- Exercises should be graded by actually checking them, like everything else. Examples: chips I design pass the simulator's tests, and shell tasks get checked in a real Linux environment. Leads for Linux in the browser: v86 or WebVM. Otherwise use WSL on my laptop. Recommend one.
- Practise destructive or system-level things (deleting files, permissions, installing software) only in a sandbox, never on my real files or system. For lessons that do touch my actual laptop (WSL setup, backups, settings), give me plain step-by-step instructions, and tell me before any step that's hard to undo.

## Order and done

- Lojban still comes first. I'd like the practical "operating computers well" and command-line basics early, because they make every other course and the Rattle setup easier. Put the deeper material (architecture, operating system internals) where it fits best after the subjects it depends on, or propose a better order with your reasoning.
- Same finish line as every other course: an approved syllabus, exercises that are actually checked, cards in the shared review queue, a capstone (for example a working computer built from gates in the simulator, or a shell tool I wrote and use), content tests in `npm run check`, and its concepts on the subject map.

## Questions to add to your batch

- My current comfort level with computers, the command line and Linux.
- Which of the extra related topics you proposed I want.

# Addendum 6: decisions from Sean's answers (recorded 2026-12-18)

Recorded from Sean's answers to the questions after the third design draft. Where this disagrees with the text above, this wins.

- Rattle and AnTT exercises grading only when a runner is reachable: OK.
- The Rattle runner is a GitHub Codespace, not the laptop.
- Using the free Codespace hours on Sean's GitHub account: OK.
- Comfort with computers, the command line and Linux: slightly comfortable, not very technical.
- Optional computer topics: add all of them (git, networking, compilers and interpreters, security in depth, databases and SQL, web fundamentals, C for systems).
- Order: first-order logic first. "Lojban still comes first" in Addendum 5 does not change that.
- Sean approved the third design draft and the Course 1 syllabus. Addendum 7 arrived with that approval and says to wait for his OK again once it's folded in, so building still waits.
- The repo is now public (Sean changed it; confirmed through the GitHub API).
- Level in probability and statistics: low.

# Addendum 7: probabilistic logic, and a future Lojprob course

(Sean titled this "Addendum 5"; it was renumbered because Addenda 5 and 6 already exist.)

Add this section to the end of BRIEF.md and commit it, then fold it into your design doc. Wait for my OK before building.

## What I want and why

Add a probabilistic logic course. I want to reason fluently about uncertainty the way the other courses teach me to reason about truth: probability theory from zero, conditional probability, Bayes' rule and updating, independence, Bayesian networks, logics that attach probabilities to logical sentences, and probabilistic programming. Teach the difference between probabilistic logic and nearby things that get confused with it, such as fuzzy logic and many-valued logic. Teach it the same way as everything else: active practice that's actually checked, spaced review, and building real things. Include calibration practice: give probabilities for claims and get scored, so my estimates get more accurate and not just my math.

## How it connects

- Prolog and probability meet in probabilistic logic programming, for example ProbLog. That's a natural bridge project.
- It's the foundation of most modern AI and NLP (machine learning, language models), so link it to those courses.
- Lojban already has some tools for talking about likelihood and certainty, such as words for "probably" and words that mark how you know something. Teach those as a bridge lesson.

## Lojprob (later)

I'm having a separate project design Lojprob, a branch of Lojban built around probabilistic logic, meant to be spoken and thought in. It isn't ready yet. Design the engine so a new language course can be added later from a spec and a grammar file, the same way the Lojban course works. Don't build a Lojprob course now.

## Research (verify each, and check licenses)

- The best open curricula for probability and probabilistic logic, with a reason for each choice.
- What can run and be checked in the app: probability exercises in Python or JavaScript, probabilistic programs, and calibration scoring. Leads to check: ProbLog, and probabilistic programming libraries that run in the browser or in Pyodide.

## Order and done

Place it after first-order logic and enough Python, unless you have a better order. Same finish line as every other course: an approved syllabus, exercises that are actually checked, cards in the shared review queue, a capstone (for example a small probabilistic reasoning program, or a Bayesian network for a real question I care about), content tests in `npm run check`, and its concepts on the subject map.

# Addendum 8: decisions from Sean's answers (recorded 2026-12-18)

Recorded from Sean's answers to the fourth design draft. Where this disagrees with the text above, this wins.

- The fourth design draft (docs/DESIGN.md) is approved. Building can start.
- The daily session is an hour, not 20 minutes, with an option for extended study sessions. The 20 to 45 minute figure in the original brief is replaced.
- Lojprob: Sean will send all of its material when that project is finished. Don't build any Lojprob course until then; the engine just keeps the language-pack format ready for it.

# Addendum 9: Lojprob material and working on my own (recorded 2026-12-19)

Sean's message, verbatim: "https://github.com/seanryanhoffman/lojprob / here is the lojprob github. / also please stop asking me things for now, just go with the reccomended for everything and continue autonomously, I'm getting off for the night but I just want you to keep going. You can merge to main."

What this means, until Sean says otherwise:

- The Lojprob material is the public repo seanryanhoffman/lojprob (read at commit 007da8f): spec, grammar (camxes.peg plus two changed lines), lexicon, a 125-sentence corpus with parse trees and formal meanings, a six-lesson course with 25 checked drills, a trap checker and a translator into probability logic. Its own plan is finished. That replaces Addendum 8's "hold off on Lojprob."
- Claude takes the recommended option wherever the design or plan says "needs Sean," marks each such decision "Claude (delegated)" in the design doc so Sean can revisit it, and keeps working through the milestones.
- Claude may merge finished, checked milestones into main (which publishes them).
- Still not delegated, because the brief's hard limits are about Sean's money, accounts and data: anything that costs money, creating accounts in Sean's name, deleting his data. Those wait for him and are listed in PROGRESS.md.
