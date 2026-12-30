# Research for the Lojban fluency app

Step 1 of BRIEF.md, done on 2026-12-18. Everything marked "checked" was verified directly that day (downloaded, run, or read at the source). Learning-science claims cite the standard peer-reviewed sources; those were not re-read today, so treat the exact effect sizes as approximate.

## HOW ADULTS REACH FLUENCY

*Spaced retrieval is the best-supported single technique.* Recalling something from memory (not rereading it) strengthens it more than studying it again (Karpicke & Roediger 2008, Science; Rowland 2014 meta-analysis, Psychological Bulletin), and spreading those recalls out over growing gaps beats cramming (Cepeda et al. 2006 meta-analysis, Psychological Bulletin). It holds for second-language vocabulary and grammar specifically (Kim & Webb 2022 meta-analysis, Language Learning). A modern scheduler like FSRS predicts when each item is about to be forgotten and schedules it just before, which needs fewer reviews than older Anki-style rules for the same retention (open-spaced-repetition srs-benchmark).

*Input is necessary but not sufficient.* Large amounts of understandable reading and listening drive acquisition (Krashen's input hypothesis; extensive-reading meta-analyses such as Jeon & Day 2016). But input alone leaves gaps in accurate production, which is why output matters (Swain's output hypothesis: producing language makes you notice what you can't yet say).

*Output with fast corrective feedback works.* Meta-analyses find corrective feedback produces real, lasting gains, and explicit feedback that tells you what was wrong tends to beat implicit recasts (Li 2010, Language Learning; Lyster & Saito 2010, SSLA). Immediate feedback matters most when you are learning a new rule.

*Automaticity is a separate skill from knowledge.* Skill Acquisition Theory (DeKeyser) describes three stages: knowing a rule, using it slowly, then using it fast without thinking. The last stage only comes from lots of repeated, meaning-focused practice under some time pressure. Fluency drills like 4/3/2 (retell the same thing in 4, then 3, then 2 minutes; Nation 1989, de Jong & Perfetti 2011) measurably raise speaking speed and smoothness.

*Interleaving and other "desirable difficulties."* Mixing item types in one session beats blocks of the same type for math and category learning (Rohrer & Taylor 2007). For second-language grammar the evidence is mixed and seems to depend on the learner already knowing each rule a little first (Nakata & Suzuki 2019, Modern Language Journal; Suzuki, Nakata & DeKeyser 2019). So: teach each pattern once in isolation, then interleave it in review.

*Pronunciation and listening.* Explicit pronunciation instruction has medium-to-large effects (Lee, Jang & Plonsky 2015, Applied Linguistics). Shadowing (repeating audio a half-beat behind) improves listening and speech rhythm (Hamada 2016).

*Thinking in the language.* Evidence here is thinner. Studies of inner speech in a second language (de Guerrero 2005) suggest it grows with proficiency rather than causing it. The practical, defensible version is lots of practice where the prompt is a picture, a situation, or Lojban itself, never English, so the retrieval path doesn't run through English.

*Conclusion for the method.* One spaced-retrieval queue for every skill, a short explicit lesson before each new pattern, graded reading and listening every day, production with immediate parser feedback, and timed drills that push recall toward automatic. That is close to the picture in the brief; the main change is that I'd interleave only patterns you've already been taught.

## WHAT MAKES LOJBAN DIFFERENT TO LEARN

*Grammar is machine-checkable.* Lojban has a formal grammar, so a parser can say with certainty whether a sentence is grammatical. No natural language allows that. It is the single biggest advantage for this app: every written exercise can get instant, trustworthy grammar feedback. It cannot check meaning; for example `mi do klama klama klama` parses fine (checked).

*Spelling is phonemic.* Each letter is one sound, stress is regular (second-to-last syllable of content words). You can pronounce anything you can read after one lesson, so listening and reading can be linked from day one.

*The vocabulary core is small but dense.* About 1,350 root words (gismu) and a few hundred grammar words (cmavo) cover most text. Each gismu carries a place structure: `klama` is "x1 goes to x2 from x3 via x4 by means of x5." Learners report place structures, not the words themselves, as the main memory load, so they need their own cards.

*Word building.* Compound words (lujvo) are built from short combining forms (rafsi), so learning rafsi pays off across many words. Worth teaching once the core gismu are in.

*Attitudinals.* Emotion words like `.ui` (happy) and `.oi` (complaint) are grammatical particles. They're quick to learn and good for "thinking in it" drills.

*Tiny community, little audio.* There are few fluent speakers and almost no freely licensed human recordings (see below), so input will lean on text plus synthetic speech.

## TOOLS AND CONTENT THAT EXIST TODAY

*Parser: ilmentufa / camxes.js.* Checked: cloned, runs in Node, `camxes.parse(text)` returns a tree or throws (e.g. `mi klama le` fails with "Expected [yY] but "e" found"). Code is MIT; last commit January 2026. Includes a glosser and a standard grammar plus experimental variants. Use the standard grammar. Source: github.com/lojban/ilmentufa.

*Dictionary: lensisku.* jbovlaste is read-only; lensisku.lojban.org replaced it. Checked: it publishes daily exports, and `https://lensisku.lojban.org/api/export/cached/en/json` returned a 12.5 MB JSON of all Lojban-to-English entries (word, type, selmaho, definition, gloss keywords, score) generated today. The site states "All content is public domain"; its code is MIT. This is the dictionary to bundle.

*Official word lists.* The gismu, cmavo, rafsi and lujvo lists at lojban.org/publications/wordlists are public domain by LLG declaration (checked, public_domain.txt).

*la sutysisku.* Offline dictionary app, MIT code. Useful as a reference for offline search, not needed as a dependency.

*Courses.*
la karda (mw.lojban.org/papri/la_karda): a compact overview in 9 parts: core grammar, conversation, sumti manipulation, selbri manipulation, subordination, time, prepositions, and miscellaneous. Last edited October 2020. No license is stated on the page and the wiki has no site-wide license page (checked), so its text can't be bundled. I'll use its table of contents as the coverage checklist for the lesson path and write original lessons, linking to it.
The Wave Lessons: same wiki, no license found. Same treatment: link, don't copy.
lojban.io "Getting started": code is BSD-3-Clause, course text is adapted from the Wave Lessons, and it has switched to the "terminator-later" teaching style from Lojban for Beginners (checked in its repo). Because the underlying text has no clear license, don't copy its lessons; link to it.
Lojban for Beginners: Creative Commons Attribution 2.5 (checked on its wiki page). Can be bundled with credit.
The Complete Lojban Language (CLL) v1.1: its repo says the book's license is effectively CC BY-SA (checked). Short excerpts can be bundled with credit, under the same license.

*Sentence corpus: Tatoeba.* Checked: 17,500 Lojban sentences (CC BY 2.0 FR). 16,256 (92.9%) parse with the standard parser; the rest use experimental grammar or are wrong. None of them have human audio. These are a good pool for graded reading and listening cards, labeled as community-written. Passing the parser doesn't prove the English translation is right, so I'd prefer sentences from CLL and Lojban for Beginners for early lessons.

*Scheduler: ts-fsrs.* Checked: version 6.0.1, released 2026-11-22, MIT. It defaults to FSRS-7, the newest model.

*Audio: eSpeak NG.* Checked: it has a Lojban voice, and its phoneme output is right on test sentences (`c` as "sh", apostrophe as "h", `x` as the throat sound, stress on the second-to-last syllable). It sounds robotic but is accurate, which for a phonemic language is what matters. Plan: generate audio files for every bundled sentence at build time, so the app plays small files offline and doesn't ship eSpeak itself (eSpeak is GPL licensed, generated audio isn't).

*Pronunciation scoring in the browser.* Not reliable yet. The Web Speech API doesn't support Lojban. The open phoneme-recognition models are either large (wav2vec2 phoneme models, about 300 million parameters, no ready browser build) or new and not packaged for browsers (ZIPA, 2025, 64 million parameters; arXiv 2505.23170). Running one on a phone would mean a large download and slow, unproven accuracy on an English speaker's Lojban. Best fallback: record-and-compare (play the model, record yourself, play both back to back, with the syllable stress shown) plus a short self-check of the sounds English speakers get wrong (`c`, `x`, `'`, `y`, `r`). A phoneme scorer is a good v2 experiment on the laptop.

*AI quality.* The Lojban news page (mw.lojban.org/papri/nuzba/en) lists, for July 2026, "Investigating the limits of free-form debate as a scalable oversight strategy" (Tan, Tsyplenkov, Nastase, Recchia; TMLR 07/2026). Sean supplied the PDF; read 2026-12-18. What it says about AI and Lojban:

The Lojban material comes from the CELS-Lojban benchmark (Recchia et al. 2025, "FindTheFlaws", arXiv 2503.22989). It is made of explanations of Lojban grammar written by GPT-3.5 and GPT-4, each checked by two human experts. Many of those explanations are confidently wrong. The paper's example has GPT-4 explaining that `le tu` is a valid noun phrase, which it isn't, and building a fluent but false grammar argument on top of it. In the earlier benchmark, only OpenAI's o3 matched human experts at spotting which explanations were flawed.

In this paper's development set (124 questions), a single model answering Lojban grammar questions with no reference material scored 48%, about coin-flip on a two-way judgment. With the relevant dictionary entries plus the two most relevant sections of CLL and the Wave Lessons retrieved for each word, it reached 66%. Judges in the main experiments scored 58% to 77%. Models tested: Llama-3-8B, GPT-4-Turbo, GPT-4.1 and o4-mini. No Claude models, and none from the current generation.

What this means for the app: (1) model-written Lojban, and especially model explanations of Lojban grammar, are unreliable. Explanations can't be checked by the parser, so the app never shows an AI explanation of grammar as authoritative. (2) Giving a model the exact dictionary entries and reference sections for the words in play raised accuracy by about 20 points, so any future AI partner gets that context automatically. (3) Current models may do much better, but nobody has measured it. Before paying for an AI partner, run a small test of current models against the parser and a set of expert-checked items.

## SOURCES CHECKED DIRECTLY

github.com/lojban/ilmentufa (LICENSE, README, run in Node)
lensisku.lojban.org/api/export/cached and github.com/lojban/lensisku (README, license, public-domain notice)
lojban.org/publications/wordlists/public_domain.txt
mw.lojban.org/papri/la_karda, /Lojban_Wave_Lessons, /Lojban_For_Beginners, /nuzba/en
github.com/jqueiroz/lojban.io (LICENSE, course credits)
raw.githubusercontent.com/lojban/cll/master/LICENSE
downloads.tatoeba.org/exports (Lojban sentences, sentences_with_audio)
npm: ts-fsrs 6.0.1 readme
github.com/espeak-ng/espeak-ng (jbo voice) and eSpeak NG 1.51 run locally
arxiv.org/abs/2505.23170 (ZIPA); huggingface.co model listings for wav2vec2 phoneme models
jmlr.org/tmlr/papers/bib/vRCGzuAhOM.bib (citation only)

# ADDENDA RESEARCH (2026-12-18)

Research for BRIEF.md addenda 1 and 2. "Checked" means verified directly today. A license marked "not confirmed" means I couldn't load the page or license file from here; it has to be checked before any of that text is bundled.

## A NOTE ON LICENSES

For a free, personal, non-commercial app, there are three kinds of license. CC BY, CC BY-SA, MIT and Apache let us adapt text and code with credit. NonCommercial licenses (NC) also allow adapting, as long as the app stays non-commercial. NC-SA additionally means the adapted lessons carry the same license. NoDerivatives (ND) and "free to read, no license" mean link only: the app teaches the same topics in its own words and exercises and links to the book.

## CURRICULA

*First-order logic: forall x: Calgary.* CC BY 4.0 (checked on forallx.openlogicproject.org). Built for a first logic course from zero, with Fitch-style natural deduction. Its rules are precise enough to build the app's proof checker from them. It's part of the Open Logic Project, so its notation matches the metalogic course.

*Metalogic, set theory, computability: Open Logic Project, "Sets, Logic, Computation."* CC BY 4.0 (stated across the project; the build page loaded, the license file path didn't, so recheck before bundling). It covers naive set theory, induction, soundness and completeness of first-order logic, Turing machines, undecidability, and incompleteness, all in forall x's notation. (M19 follows its order of topics and credits it; the text and the exercises are the app's own.) It's the only fully open textbook I know that does all of that.

*Python: Think Python, 3rd edition (Downey).* CC BY-NC-SA 4.0 (checked). Written for people who have never programmed, with exercises in every chapter. The official Python tutorial (PSF) works as a link-out reference.

*JavaScript: Eloquent JavaScript, 4th edition (Haverbeke).* Text CC BY-NC, code MIT (checked on the site). Good as a second language after Python, and it covers the browser, which is where the app runs. javascript.info (CC BY-NC-SA, checked) is the reference.

*Compilers (checked 2026-12-29, M24).* The order follows Nand2Tetris part 2 and Robert Nystrom's "Crafting Interpreters" (craftinginterpreters.com, free to read; code MIT, text not to be changed), and nothing is copied from either. Sources for what's said about history and real compilers: the FORTRAN and IBM 704 papers kept at softwarepreservation.org; Ken Thompson, "Reflections on Trusting Trust" (1984) and David A. Wheeler's page on answering it by compiling twice (dwheeler.com/trusting-trust); the Guix project's report of 2023 on building a system from a seed of a few hundred bytes (guix.gnu.org); Yang, Chen, Eide and Regehr, "Finding and Understanding Bugs in C Compilers" (PLDI 2011); compcert.org for the proved C compiler; Milner, "A Theory of Type Polymorphism in Programming" (1978); PEP 836 and the documentation of V8 for compilers that work while the program runs. The grammar of Spati was tried on thousands of random programs against camxes; that turned up a rule nobody would guess, that a function's name in a formula has to be closed with `boi` or `te'u`, and before some words only with `te'u`.

*Operating systems (checked 2026-12-27 to 29, M22).* The order follows "Operating Systems: Three Easy Pieces", which is free to read at ostep.org but not openly licensed, so nothing is copied; units 2 to 8 name the chapters to read. What's said about Linux was tried in the practice Linux (kernel 6.19, musl, BusyBox) or checked against its manual pages. The C compiler is Tiny C (LGPL 2.1), built into the sandbox image; its bounds checker is what names the line that reaches too far. Claims that a review corrected and that are easy to get wrong again: Peterson's lock isn't safe on today's processors with ordinary reads and writes; `fork` isn't "the only way"; since Meltdown the kernel's memory isn't in every process's table on every processor; Python can't move its objects either; the 70 % of Microsoft's security holes are of all those with a CVE number, not of the serious ones.

*Higher-order logic and type theory (checked 2026-12-27, M21).* No free textbook takes this path at this level, so the lessons are the app's own, after the standard presentations: Church's "A Formulation of the Simple Theory of Types" (1940), Henkin's completeness proof (1950), and the articles on type theory and higher-order logic in the Stanford Encyclopedia of Philosophy (cited, not copied). AnTT and its library are Apache 2.0, from commit 3237c1496 of Anthropic's Rattle repository. One thing the review caught: "A or not A" for *all* types is false in AnTT, because it contradicts univalence; it has to be limited to types with at most one proof.

*Modal and non-classical logic (checked 2026-12-26, M20).* All CC BY 4.0: the modal part of forall x: Calgary (its rules are the app's), Richard Zach's "Boxes and Diamonds" from the Open Logic Project (frames, trees, time, knowledge, conditionals, intuitionistic logic), and the Open Logic Project's part on many-valued logic, still a draft. The text and the exercises are the app's own.

*Automata and formal languages (checked 2026-12-26, M18).* Erickson's "Models of Computation" notes: CC BY-NC-SA 4.0 (his textbook Algorithms is CC BY 4.0, the other notes aren't). Maheshwari and Smid, "Introduction to Theory of Computation": CC BY-SA 4.0. Russ Cox, "Regular Expression Matching Can Be Simple And Fast" (2007, all rights reserved, link only): engines that try one way after another need about 2^n steps for `a?` n times, then `a` n times, on n letters a, while following all ways at once needs about n². Ford's page on parsing expression grammars: ordered choice instead of free choice, so there's never a second tree, and any such grammar has a parser that takes linear time.

*Rust: dropped.* BRIEF.md Addendum 4 replaces Rust with Rattle; see the Rattle section below. (For the record: the Rust Book is MIT/Apache-2.0 and Rustlings is MIT, both checked, and the Rattle course can link to them for background.)

*Prolog: Learn Prolog Now! as the spine, The Power of Prolog (Triska) for modern style.* LPN is free online, but I found no open license (lpn.swi-prolog.org checked), and The Power of Prolog has none stated either. So link to both and write our own exercises. LPN is short and starts from zero, and its chapters on definite clause grammars are exactly the tool for parsing Lojban. Simply Logical (Flach) is a possible open alternative; license not confirmed.

*Higher-order logic and type theory.* Open Logic's lambda calculus material (CC BY 4.0); Theorem Proving in Lean 4 (Apache-2.0, checked); Logic and Proof (Avigad et al., Lean, Apache-2.0, checked); Programming Language Foundations in Agda (CC BY 4.0, checked) as reference; the Natural Number Game (Apache-2.0, checked) as a gentle start to Lean.

*Artificial intelligence: Poole & Mackworth, Artificial Intelligence: Foundations of Computational Agents, 3rd edition (2023).* The text is CC BY-NC-ND 4.0 (checked), so link only. Its companion Python code, AIPython, is CC BY-NC-SA 4.0 (checked), so it can be adapted. It's the free textbook that covers symbolic AI (search, logic, knowledge representation, planning) and machine learning in one course, with runnable Python. Russell & Norvig is the standard but isn't free.

*NLP: Jurafsky & Martin, Speech and Language Processing, 3rd edition draft.* Free online and current through transformers and large language models, but not openly licensed (the site didn't load from here; known free draft). Link only. NLTK book: CC BY-NC-ND (site checked), link only. For neural language models: Karpathy's Neural Networks: Zero to Hero (code MIT, checked), which builds a language model from scratch on a laptop.

*Machine learning: Dive into Deep Learning (d2l.ai).* Text CC BY-SA 4.0, code MIT (checked). Runnable notebooks.

*Candidates for the optional fields.* Formal semantics: Coppock & Champollion, Invitation to Formal Semantics (free online; license not confirmed). Linear algebra: Axler, Linear Algebra Done Right, 4th edition (open access, Creative Commons, checked). Algorithms: Erickson, Algorithms (CC BY 4.0, checked). Statistics: OpenIntro Statistics (CC BY-SA; page didn't load, not confirmed). Linguistics: Essentials of Linguistics, 2nd edition (eCampusOntario; not confirmed). Philosophy of language: the Stanford Encyclopedia of Philosophy (free, not openly licensed, link only).

## RUNNING CODE AND CHECKING PROOFS

*Python: Pyodide.* Checked: version 314.0.8 (December 2026), MPL-2.0. Ran `sum(x*x for x in range(10))` in Node: it returned 285, with 1.8 s startup. About 14 MB, cached for offline use. Includes numpy and scikit-learn.

*JavaScript: QuickJS and the browser (updated 2026-12-26, M17).* Programs run in QuickJS compiled to WebAssembly (`quickjs-emscripten`, MIT) inside a Web Worker. The browser's own engine would give every program the app's rights and the reader's clock; QuickJS gives neither, can be stopped after a fixed amount of work, and gives the same result on every device. Pages need a real browser, so they run in a sandboxed frame without the app's origin.

*Prolog: SWI-Prolog WebAssembly (`swipl-wasm`).* Checked: version 8.3.1 (November 2026), BSD-2-Clause. Ran a grandparent query in Node; it returned `W = ann` in 171 ms. About 14 MB. Full SWI-Prolog, including DCGs and constraint libraries. Tau Prolog is smaller but last released in 2022 and less complete. Trealla (MIT, 9.5 MB) is the backup choice.

*First-order logic proofs: write our own checker.* A Fitch-style checker for forall x's rules is a few hundred lines of TypeScript, runs offline, and can be tested exhaustively. Checking whether your translation of a sentence into logic means the same as the answer can't be fully decided in general. The practical method is to evaluate both formulas on many small models: any difference proves you wrong, and no difference across thousands of models is strong evidence you're right. The app should say which of the two it is.

*Higher-order logic and Lean.* No offline Lean 4 in the browser exists yet. xeus-lean claims a WebAssembly build, but discussion as recently as February 2026 calls it a roadmap item. Options: (1) our own small checker for higher-order logic, built in the style of HOL Light's kernel, which is a few hundred lines. It runs offline and its rules can be shown to you. (2) Lean 4 for the dependent-types unit, run online through the public Lean web editor or installed on your laptop. The app can't confirm a Lean proof by itself, so those exercises would be self-reported.

*Rust: dropped* in favor of Rattle; see the Rattle section below.

## MACHINE LEARNING ON YOUR OWN DEVICES

In the browser on any device: scikit-learn and numpy through Pyodide (classic machine learning on small datasets); TensorFlow.js (4.22.0, Apache-2.0) to train small neural networks; Transformers.js (4.3.2, Apache-2.0) and ONNX Runtime Web (1.31.1, MIT) to run pre-trained models, such as small language models, without training them.

On a Windows laptop with Python and PyTorch on the CPU: everything in Zero to Hero, including a character-level transformer of a few million parameters trained on the Lojban corpus in minutes to an hour. That covers the full "tiny language model" project.

Needs more: training models with tens of millions of parameters or more, or fine-tuning a real pre-trained language model. Cheapest options: Kaggle Notebooks, free GPU time commonly reported at about 30 hours a week (Kaggle doesn't publish a fixed number), and Google Colab's free tier (sessions up to 12 hours, no published GPU quota). Both need a free account. Nothing on the syllabus I'd propose needs paid compute.

## USING YOUR CLAUDE SUBSCRIPTION IN THE APP

A Claude subscription (Pro or Max) covers claude.ai, the Claude apps and Claude Code. It doesn't include API access for your own apps. The API is a separate, pay-as-you-go Claude Console account. Upgrading the subscription doesn't change that. Two free ways to use the subscription anyway:

(1) A copy-and-paste bridge. The app writes a prompt that sets your level and vocabulary. You chat in the Claude iPhone app and paste Claude's Lojban back into the app, which runs it through the parser and glosses it.

(2) Build-time content. These Claude Code sessions can draft example sentences and exercises. The content tests reject any that fail the parser or their tests, and the drafts stay labeled as generated.


# RATTLE AND AnTT (2026-12-18)

Cloned github.com/anthropics/rattle (one commit, "Initial release", dated 2026-12-17) and read the top-level README, rattle/README.md, rattle/docs/GUIDE.md, antt/README.md, antt/docs/primer.md (its sections and §1 in full), skills/rattle and skills/antt, and the lists of demos and example programs. I built AnTT here and tested it. I could not build the Rattle compiler, for the hardware reasons below.

## WHAT IT IS (checked in the docs)

Rattle is a Rust-like language whose functions carry `requires` and `ensures` contracts written in AnTT, a proof assistant similar to Agda or Lean. Building a crate also verifies it, and the build fails unless every proof checks. The compiler handles routine memory reasoning and leaves "goals" for you to prove, with a default tactic that closes many automatically. There's also a Rust dialect (`#![dialect(Rust)]`) where ordinary Rust-style code gets proved memory-safe with no contracts or proofs at all; the 26 programs in `rattle/tests/first_programs` (bank, tic-tac-toe, grades and so on) are written that way. Beyond Rust: types are linear by default (a value must be used exactly once unless its type implements `Drop` or `Copy`), arithmetic and indexing create proof obligations instead of run-time checks, and panics abort. License: Apache-2.0 for the code (checked), with third-party notices.

## STATUS AND LIMITS (checked in the docs)

"Research preview. Not maintained and not accepting contributions." There are known soundness holes in both Rattle and AnTT, listed by the authors. No package registry, no procedural macros, a standard library mostly without functional contracts ("you can't prove anything that depends on what some iterators yield"), and some valid code the compiler can't generate proofs for.

Hardware: x86-64 Linux with AVX2, 16 GiB of memory, about 10 GB of disk, gcc, and Bazel. There are no prebuilt binaries in the repo: you build the compiler from source by bootstrapping, which "takes four to six hours on 12 cores with 32 GiB of memory." The first build of any crate also checks the standard library's proofs, about 5 minutes on 12 cores. It doesn't run on Windows, macOS or in a browser.

## WHERE THE DOCS ARE THIN (for a learner)

The guide says outright: "Rattle should feel familiar if you know Rust." It assumes Rust throughout. Ownership, borrowing, traits and lifetimes are named, never taught.

The AnTT primer is titled "a primer for an agent that writes proofs." It's written for AI models, in a dense reference style, and it explains AnTT by contrast with Lean, Agda and Rocq ("what you may look for, coming from Lean…"). Nothing in it is written for someone new to proof assistants.

The `skills/` folder is instructions for AI agents ("expect twenty runs or more").

There are no tutorials, exercises, videos, forums or outside books. Everything a beginner needs (what a contract is, how to read a goal, how to choose a loop invariant, what separation logic is) will be written by us.

AnTT uses cubical type theory, where equality is a "path." That's more advanced than the equality in Lean or Agda, and beginners will meet it the first time they prove two things equal.

The demos (a verified compiler, zlib and a ray tracer) are impressive, but far beyond a course. The small `tests/programs` (cat, counter, quadratic and so on) and `tests/first_programs` are the usable examples.

## AnTT, TESTED HERE

Built with `cargo build --release -p antt -p antt-core` on this 4-core, 15 GB machine: 15 minutes 39 seconds (the docs say about 15 minutes and 9 GiB). Checking the primer's worked project (5 modules, 155 declarations, 38 library modules) took 1.2 seconds cold. A small beginner file (swapping "and" and "or," modus ponens, commutativity of addition, plus one deliberate hole) checked in 0.04 seconds warm. For the hole, it printed a clear goal (the hypotheses `f : A → B`, `g : B → C`, `a : A`, and the target `⊢ C`), exactly the feedback a learner needs.

Offline in the browser: not as it comes. (Update, 2026-12-27, M21: it does now, see below.) I tried compiling AnTT to WebAssembly (`wasm32-wasip1`), and it fails on Linux-only system calls (`mmap`, `getrlimit`, `mprotect`). Porting it is possible in principle, but that would mean maintaining a fork of unmaintained code. It runs on Linux only (WSL or a remote machine), but it's light: a prebuilt binary (56 MB) checks small files in well under a second.

*In the browser after all (2026-12-27, M21).* The system calls turned out to be few: AnTT asks for memory in one place, for threads in a few, and for its own process number in one. A patch of about 300 lines, a small stand-in for the memory calls and a build with nightly Rust's own standard library give a WebAssembly program of 35 MB, 13 MB packed. None of the logic's rules are touched, and overflow checks stay on. The first check in a session takes 1 to 2 seconds on this machine, later ones a fraction of one; it plans with about 720 MB of addresses and touches about 135 MB. Run in Chrome and Node; not tried on an iPhone, where memory is the thing to watch. `antt/README.md` says how it's built.

## RUNNING RATTLE EXERCISES

*Your laptop through WSL.* Works only if the laptop has an x86-64 CPU with AVX2 (most Intel and AMD laptops from 2015 on) and enough memory. WSL gets half of the laptop's memory by default, so meeting Rattle's 16 GiB realistically needs a 32 GB laptop, or a 24 GB one with WSL's limit raised. Free.

*A GitHub Codespace (recommended unless your laptop has 32 GB).* A cloud Linux machine that GitHub runs, opened in the browser. Free personal accounts get 120 core-hours and 15 GB-months of storage a month; a 4-core, 16 GB machine is about 30 hours a month free. With no payment method on file, use is blocked when the quota runs out, not billed. With one, overage is $0.36 an hour for 4 cores and $0.07 per GB-month (GitHub billing docs, via search). Reported caveat: stopped codespaces still use storage quota.

*Building the compiler once.* The bootstrap needs 32 GiB, so neither this session's machine (15 GB) nor a standard GitHub Actions runner (16 GB) can do it. An 8-core, 32 GB Codespace can, using roughly 50 to 70 of the month's 120 free core-hours, or a few dollars of an hourly cloud VM. The result (the `rattle` and `antt` binaries) can then be stored as a release download in your repo, which Apache-2.0 allows, with the notices. Every runner after that downloads it instead of rebuilding.

## AnTT VERSUS THE OTHER CHECKERS FOR HIGHER-ORDER LOGIC AND TYPE THEORY

The app's own small checker: runs offline in the browser and on the phone, with notation designed for teaching. Its reliability rests on our tests. It covers the lambda calculus, simple types and higher-order logic, but not full dependent type theory.

Lean 4: mature and widely used, with the best beginner material (the Natural Number Game, Theorem Proving in Lean 4). Runs natively on Windows and in an online editor. Not offline in the browser. A different syntax from the one Rattle uses.

AnTT: the same checker Rattle uses, so everything learned transfers directly. Fast, with clear goals (tested above). But: a research preview, unmaintained, with author-listed soundness holes; docs written for AI agents; cubical equality; Linux only as it comes, though it now also runs inside the app (M21).

Recommendation: the app's own checker for the lambda calculus, simple types and higher-order logic (offline, on the phone), and AnTT, not Lean, for the dependent-types unit, because that unit is then also the on-ramp to Rattle. Lean is optional reading. AnTT exercises run in the app itself since M21.

# COMPUTERS, LINUX AND EVERYDAY SKILLS (2026-12-18)

## CURRICULA

*Everyday computer skills and the command line: The Missing Semester of Your CS Education (MIT).* CC BY-NC-SA (checked on the site). Covers the shell, scripting, editors, data wrangling, git, debugging and security basics, as short lessons with exercises. It assumes you already use a computer and know what a file is, so the course adds a from-zero start and Windows-specific lessons in our own words. For the Linux command line in depth: The Linux Command Line by William Shotts (CC BY-NC-ND, checked, link only). Linux Journey's site blocked automated access from here, so its license is not confirmed, and I'd use it only as a link. OverTheWire's Bandit is a free shell-skills game, good as optional practice (link only).

*How computers work, from gates up: Nand2Tetris (Nisan and Schocken).* You build every chip from NAND gates up to a working CPU and computer, then an assembler, a virtual machine, a compiler and a tiny operating system. Each project is graded by its test scripts in a hardware simulator. The new web IDE (github.com/nand2tetris/web-ide) is MIT-licensed (checked) and written in TypeScript, with the simulator as a separate package and the course's project files and tests in the repo, so the app can run your chips against real tests offline. The course site's license page is a JavaScript page I couldn't read reliably; recheck the materials' license before bundling any text. (Rechecked for M16, 2026-12-26: the site puts all materials under CC BY-NC-SA 3.0 and asks that solutions not be posted in public, while the web IDE's repository says MIT. The app therefore bundles none of it and uses a computer of its own; see the Course 8 syllabus in `DESIGN.md`.) The book itself isn't free, so lessons are our own words.

*Operating systems: Operating Systems: Three Easy Pieces (Arpaci-Dusseau).* Free online (checked) but not openly licensed, so link only. It's the standard free OS book, organized around virtualization, concurrency and persistence, and most of its homework uses small Python simulators, which fits Pyodide.

*Networking: Computer Networks: A Systems Approach (Peterson and Davie), 6th edition.* CC BY 4.0 (checked in M25). The course follows its order; the text is our own. Dordal's "An Introduction to Computer Networks" is CC BY-NC-ND: link only. The RFCs are free to read.

*Networking facts used in Course 17 (checked against their sources in M25, 29 and 30 December 2026).* 1,094,345 IPv4 prefixes and 80,274 autonomous systems (cidr-report.org). 13 names of root servers, 12 organisations, about 2,060 machines (root-servers.org). TCP is RFC 9293: a packet is assumed to live two minutes at most, so TIME-WAIT is four; Linux waits 60 seconds. TLS 1.3 was RFC 8446 (2018) and is now RFC 9846 (July 2026). The first window of ten packets is RFC 6928, CUBIC RFC 9438, QUIC RFC 9000 (2021), HTTP/3 RFC 9114 (2022). The collapse of 1986, from 32 Kbps to 40 bps over 400 yards, is from Jacobson's paper of 1988. Pakistan and YouTube, 24 February 2008, 18:47 to 21:01 UTC: RIPE's study. Facebook, 4 October 2021: Meta's own report. Browsers trust between about 95 (Chrome) and 204 (Microsoft) root keys. Shares of IPv6, HTTP/3 and post-quantum encryption couldn't be fetched, so the course gives no numbers for them.

*Version control: Pro Git.* CC BY-NC-SA 3.0 (checked).

*Compilers: Crafting Interpreters (Nystrom).* Free online; text CC BY-NC-ND 4.0 and code MIT (checked). Plus Nand2Tetris part 2.

## LINUX IN THE BROWSER: v86 OR WebVM

v86: an x86 emulator in JavaScript and WebAssembly, BSD-2-Clause (checked), version 0.5.494 (November 2026). It runs a small Linux entirely inside the page, with no server. So it works offline, can be bundled with the app, can be reset to a clean state in a second, and lets a hidden check script inside the virtual machine grade the result. It emulates an older 32-bit PC, so it's slower than real hardware, but plenty for shell practice; on the phone it's usable, not fast.

WebVM: faster (it runs real 64-bit-style Linux binaries through Leaning Technologies' CheerpX engine), but the engine is proprietary under a "Community License" (free for personal use; checked), and its disk images normally stream from their servers, so it's online-first.

Recommendation: v86 for every shell and Linux exercise in the app: offline, open license, sandboxed, resettable, gradable. WSL on your laptop for the lessons that are about your real machine (setting up WSL itself, which Rattle needs, plus backups and settings), with step-by-step instructions and a warning before anything hard to undo.

# PROBABILITY AND PROBABILISTIC LOGIC (2026-12-18)

Research for BRIEF.md Addendum 7.

## CURRICULA, WITH LICENSES

*Probability from zero: Grinstead and Snell, Introduction to Probability.* GNU Free Documentation License (the authors' page at chance.dartmouth.edu, and the AIM and University of Minnesota open-textbook listings). It's the standard free probability textbook, with simulation built into the teaching and many exercises with answers. The license allows adapting exercises, as long as the adapted text stays under the same license with a notice. Lessons will still be in our own words, with exercises adapted where useful.

*A gentler start: OpenIntro Statistics.* CC BY-SA 3.0 (openintro.org/license). Its probability chapter is easier than Grinstead and Snell, with good everyday examples.

*Bayesian updating in Python: Think Bayes (Allen Downey).* Free online. The license is NonCommercial (sources disagree on which version), so link only. Its "solve it with a little code" approach fits a learner who just did the Python course.

*Bayesian networks: Poole and Mackworth, Artificial Intelligence (3rd edition), chapter 9.* CC BY-NC-SA 4.0, already a source for the AI course. Its AIPython code includes variable elimination and sampling for belief networks, also CC BY-NC-SA, so link only. Using it here means the AI course later builds on the same notation.

*Probabilistic logic programming: the ProbLog tutorial (KU Leuven).* The ProbLog code is Apache-2.0 (checked, LICENSE file). The tutorial pages have no stated license, so link only. Our exercises are written fresh.

*Probabilistic programming: Probabilistic Models of Cognition (probmods.org, Goodman and Tenenbaum).* Free online, uses WebPPL. No license found in the repo or on the site, so link only. It's the most beginner-friendly introduction to the idea that a model is a program and inference is running it backwards.

*The rigorous reference: Foundations of Probabilistic Programming (Barthe, Katoen, Silva, editors; Cambridge 2020).* CC BY 4.0, open access (Cambridge's copyright page). Too advanced for a first pass; good reading for the capstone and for Lojprob.

*Fuzzy and many-valued logic, for the contrast: Open Logic's many-valued logic part.* CC BY 4.0 (checked, LICENSE.md), same project and notation as metalogic. The Stanford Encyclopedia of Philosophy entries on fuzzy logic, many-valued logic and logic and probability are free to read but not openly licensed: link only.

*Not used:* Blitzstein and Hwang's Introduction to Probability (free PDF, not openly licensed; fine as optional reading). Seeing Theory (Brown): its code is Apache-2.0 but its visualizations are noncommercial and it's archived. Link only.

## WHAT RUNS AND GETS CHECKED IN THE APP (TESTED HERE)

*ProbLog in Pyodide: works, with a catch.* ProbLog 2.3.0 is mostly Python, and it loads in Pyodide. Its default solvers don't work there: two call outside programs (`dsharp`, `maxsatz`), which a browser can't run, and two need compiled libraries (PySDD, PyEDA) that Pyodide doesn't include. Its alternate BDD backend uses `dd.autoref` from the `dd` package (BSD-3), which has a pure-Python mode, and that works. The test model was rain (0.3) and sprinkler (0.5) making the grass wet (0.9 and 0.8), with wet observed. It returned P(rain | wet) = 0.5018, the exact answer (worked by hand: 0.282 / 0.562), in 1.6 seconds including warm-up. That's plenty for course-sized models. *Corrected in M12:* that backend (`bdd_formula_alt`) gives wrong chances once a clause has several alternatives (annotated disjunctions), so the app only lets ProbLog read and ground the program and works the chances out itself (`src/prob/driver.py`), checked against the real ProbLog. Large ones will be slow, which doesn't matter here.

*WebPPL: works.* Version 0.9.15, MIT (checked, LICENSE.md). Last release 2022, so it's stable rather than actively developed. It runs in Node and has a browser build, 2.3 MB installed. The same rain model with exact enumeration gave 0.5018 in 0.3 seconds. Two independent engines agreeing gives the content tests a cross-check.

*Probability exercises in Python and JavaScript.* Pyodide includes NumPy and SciPy, and exact fractions come with Python itself. Answers can be checked exactly as fractions where the math allows it, otherwise within a stated tolerance.

*Bayesian networks.* A small exact-inference engine (enumeration and variable elimination) is a few hundred lines of TypeScript. Its tests would check it against ProbLog and WebPPL on every bundled network. It would also grade networks you build: structure, probability tables, and query answers.

*Calibration scoring.* Brier score, log score and calibration curves are simple formulas, built into the engine. Evidence that practice works: in the IARPA forecasting tournaments, under an hour of probability training improved accuracy (Brier scores) by 6 to 11 percent over controls (Chang et al., 2016, Judgment and Decision Making), and training plus feedback cut overconfidence from about 3 percent to 1 percent (Moore et al., 2017, Management Science). Question sources: facts from Wikidata (CC0) turned into true-or-false and range questions at build time, each with its Wikidata ID so it can be audited; how sure you are on your own review cards; and a personal forecast journal scored when each forecast resolves.

*Not tested:* cplint, the SWI-Prolog probabilistic package, which needs a compiled library that swipl-wasm doesn't include. Python probabilistic-programming libraries such as PyMC, Pyro and NumPyro aren't in Pyodide, so WebPPL plus a tiny Python one you write yourself covers that unit.

## LOJBAN WORDS FOR LIKELIHOOD AND EVIDENCE (CHECKED)

Checked in the lensisku dictionary, with example sentences run through camxes. `la'a` is a discursive meaning "probably" (its scale runs from probable to improbable, so `la'anai` is "improbably"). `ju'o` is the certainty scale: `ju'o` certainly, `ju'ocu'i` uncertain, `ju'onai` impossible. The evidentials mark how you know something: `ju'a` I state, `za'a` I observe, `pe'i` I opine, `ti'e` I hear (hearsay), `ka'u` cultural knowledge, `se'o` internal experience, `su'a` I generalize, `ru'a` I postulate, `ja'o` I conclude, `ca'e` I define. The predicates are `lakne` (x1, an event, is probable under conditions x2), `cumki` (possible), `birti` (x1 is certain that x2 is true) and `jetnu` (true by a standard).

All of these parsed in sample sentences (for example `la'a carvi`, `ti'e carvi`, `lo nu carvi cu lakne`, `mi birti lo du'u carvi`). `la'a cu carvi` fails, as it should. One gap is worth noting for Lojprob: standard Lojban has no built-in way to say "70 percent likely." `la'a` is a scale without numbers, and `lakne` has no place for a probability value.

## A FORMAT FOR ADDING LANGUAGES (FOR LOJPROB)

camxes is generated from a grammar file: ilmentufa keeps the grammar as a PEG file (`camxes.peg`) and builds the JavaScript parser from it with a parser generator (`build-camxes.js`, using PEG.js). So a new language can arrive as a grammar file in the same format. The build turns it into a parser, and every check the Lojban course uses (every shipped sentence parses, a known-good and known-bad suite, a gloss for every word) runs on it unchanged. The dictionary format is the lensisku export's: word, word type, selma'o, definition, notes.

*SQL in the app (for the databases course).* SQLite is public domain, and its official WebAssembly build (`@sqlite.org/sqlite-wasm`) and the older sql.js (MIT) both run it entirely in the browser. Not yet tested here; to test in that course's milestone.

# SECURITY (2026-12-30)

This is the source list for every hard number Course 18 states to a learner. The rule (CLAUDE.md) is that a number in the course carries its source here; anything not here doesn't get quoted. The guessing speeds live in `src/ui/sec/Worth.tsx` (the password tool) and in the `guessing` lesson; the rest are in `content/security/course.json`.

## HOW FAST A PASSWORD FALLS (the Worth tool, TESTED HERE)

*The three guessing speeds.* `Worth.tsx` uses three rates, each an order-of-magnitude figure, not a precise benchmark. *Ten guesses a second* at a live sign-in page: this is generous to the attacker (a real server rate-limits, locks out, or adds a second factor long before this), and being generous is the safe direction for a defender's estimate. *A hundred thousand a second (1e5)* against a stolen file protected by a deliberately slow hash (bcrypt, scrypt, Argon2): this matches high-end bcrypt cracking on a multi-GPU rig; it somewhat overstates how fast memory-hard Argon2id at recommended parameters can be cracked (typically ten to a hundred times slower), but again that errs toward the attacker being faster, which is safe. *A hundred billion a second (1e11)* against a stolen file under a plain fast hash (SHA-256, unsalted): a single modern GPU does roughly 2e10 SHA-256 guesses a second (an RTX 4090 is in that range), so a small eight-GPU rig reaches about 1.6e11. Sources: the ordering and the slow-vs-fast gap follow OWASP's Password Storage Cheat Sheet and the hashcat project's published benchmark tables; the "slow on purpose" design of bcrypt/scrypt/Argon2 is Provos and Mazières (1999, bcrypt), Percival (2009, scrypt) and the Password Hashing Competition (2015, Argon2).

*A deliberate inconsistency, documented.* The `guessing` lesson's worked Python uses 1e4 (slow) and 1e10 (fast) — a single-GPU picture — while the Worth tool uses 1e5 and 1e11 — a small rig. Both pairs are within an order of magnitude of real hardware and both are labelled as rough, so neither is wrong; they are left as two honest snapshots of different hardware rather than forced to match. Flagged by the M26 correctness review.

*The alphabet sizes.* `Worth.tsx` SIGNS: 10 digits, 26 small letters, 52 with capitals, 62 letters-and-digits, 94 for every printable key on a US keyboard (95 printable ASCII minus the space). All correct by counting.

*Diceware, 7,776 words.* A passphrase built from a word list draws from 7,776 words, which is 6^5 — the size of the EFF/Arnold Reinhold Diceware list (five dice, six faces). Source: the EFF Dice-Generated Passphrases list (2016) and Reinhold's original Diceware (1995). The tool's bits-of-entropy sum is `length × log2(alphabet)` and its time is `(alphabet^length)/2/speed` (average is half the space) — both standard.

## FLOODS AND AMPLIFICATION

*The amplification example (~50×).* The `floods` unit's worked number sends 1,000 requests of 60 bytes (60,000 bytes of the attacker's own traffic) to servers that each reply with 3,000 bytes aimed at the forged victim, for 3,000,000 bytes at the victim — about a fiftyfold amplification. That factor is representative of a DNS `ANY` reflection. Real published factors (US-CERT alert TA14-017A, "UDP-Based Amplification Attacks"): DNS roughly 28–54×, NTP `monlist` about 557×, and memcached as high as ~51,000× (observed in the 2018 GitHub attack, Akamai/Cloudflare write-ups). The course uses a modest DNS-scale figure on purpose so the arithmetic stays simple; the lesson says real factors run much higher. The number card's answer is checked by the tests.

## THE BASE-RATE TRAP (the false-alarm arithmetic)

*Why a 99%-accurate detector still cries wolf.* The `base-rates` unit's numbers: in 10,000 events, 1 is a real attack and 9,999 are harmless; a detector that flags 1% of harmless events raises about 100 false alarms, against at most 1 true one, so a flag is right about 1 time in 101 — under 1%. This is Bayes' theorem / the base-rate fallacy applied to intrusion detection, and the point (that a rare event plus an imperfect test drowns the true positives) is Stuart Axelsson's "The Base-Rate Fallacy and the Difficulty of Intrusion Detection" (ACM TISSEC, 2000). The sums themselves are the course's own and are checked by the `number` cards' `check` expressions in the content tests.

## FACTS THAT AREN'T NUMBERS (dates and names, CHECKED in the M26 review)

Kerckhoffs's principle 1883; Saltzer and Schroeder's design principles 1975; the US Computer Fraud and Abuse Act 1986 and the UK Computer Misuse Act 1990; `security.txt` is RFC 9116; Needham–Schroeder 1978 and Lowe's attack on it 1995 (the seventeen-year gap the lesson names); TOTP is RFC 6238, HOTP RFC 4226. All confirmed by the correctness review.
