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

*Metalogic, set theory, computability: Open Logic Project, "Sets, Logic, Computation."* CC BY 4.0 (stated across the project; the build page loaded, the license file path didn't, so recheck before bundling). It covers naive set theory, induction, soundness and completeness of first-order logic, Turing machines, undecidability, and incompleteness, all in forall x's notation. It's the only fully open textbook I know that does all of that.

*Python: Think Python, 3rd edition (Downey).* CC BY-NC-SA 4.0 (checked). Written for people who have never programmed, with exercises in every chapter. The official Python tutorial (PSF) works as a link-out reference.

*JavaScript: Eloquent JavaScript, 4th edition (Haverbeke).* Text CC BY-NC, code MIT (checked on the site). Good as a second language after Python, and it covers the browser, which is where the app runs. javascript.info (CC BY-NC-SA, checked) is the reference.

*Rust: The Rust Book plus Rustlings.* The book is MIT/Apache-2.0 (checked). Brown University's interactive version adds quizzes and is MIT (checked). Rustlings provides small exercises with tests, MIT (checked). It's the official path and already test-driven.

*Prolog: Learn Prolog Now! as the spine, The Power of Prolog (Triska) for modern style.* LPN is free online, but I found no open license (lpn.swi-prolog.org checked), and The Power of Prolog has none stated either. So link to both and write our own exercises. LPN is short and starts from zero, and its chapters on definite clause grammars are exactly the tool for parsing Lojban. Simply Logical (Flach) is a possible open alternative; license not confirmed.

*Higher-order logic and type theory.* Open Logic's lambda calculus material (CC BY 4.0); Theorem Proving in Lean 4 (Apache-2.0, checked); Logic and Proof (Avigad et al., Lean, Apache-2.0, checked); Programming Language Foundations in Agda (CC BY 4.0, checked) as reference; the Natural Number Game (Apache-2.0, checked) as a gentle start to Lean.

*Artificial intelligence: Poole & Mackworth, Artificial Intelligence: Foundations of Computational Agents, 3rd edition (2023).* The text is CC BY-NC-ND 4.0 (checked), so link only. Its companion Python code, AIPython, is CC BY-NC-SA 4.0 (checked), so it can be adapted. It's the free textbook that covers symbolic AI (search, logic, knowledge representation, planning) and machine learning in one course, with runnable Python. Russell & Norvig is the standard but isn't free.

*NLP: Jurafsky & Martin, Speech and Language Processing, 3rd edition draft.* Free online and current through transformers and large language models, but not openly licensed (the site didn't load from here; known free draft). Link only. NLTK book: CC BY-NC-ND (site checked), link only. For neural language models: Karpathy's Neural Networks: Zero to Hero (code MIT, checked), which builds a language model from scratch on a laptop.

*Machine learning: Dive into Deep Learning (d2l.ai).* Text CC BY-SA 4.0, code MIT (checked). Runnable notebooks.

*Candidates for the optional fields.* Formal semantics: Coppock & Champollion, Invitation to Formal Semantics (free online; license not confirmed). Linear algebra: Axler, Linear Algebra Done Right, 4th edition (open access, Creative Commons, checked). Algorithms: Erickson, Algorithms (CC BY 4.0, checked). Statistics: OpenIntro Statistics (CC BY-SA; page didn't load, not confirmed). Linguistics: Essentials of Linguistics, 2nd edition (eCampusOntario; not confirmed). Philosophy of language: the Stanford Encyclopedia of Philosophy (free, not openly licensed, link only).

## RUNNING CODE AND CHECKING PROOFS

*Python: Pyodide.* Checked: version 314.0.8 (December 2026), MPL-2.0. Ran `sum(x*x for x in range(10))` in Node: it returned 285, with 1.8 s startup. About 14 MB, cached for offline use. Includes numpy and scikit-learn.

*JavaScript: the browser.* Run in a Web Worker with a time limit, so an infinite loop can't freeze the app.

*Prolog: SWI-Prolog WebAssembly (`swipl-wasm`).* Checked: version 8.3.1 (November 2026), BSD-2-Clause. Ran a grandparent query in Node; it returned `W = ann` in 171 ms. About 14 MB. Full SWI-Prolog, including DCGs and constraint libraries. Tau Prolog is smaller but last released in 2022 and less complete. Trealla (MIT, 9.5 MB) is the backup choice.

*First-order logic proofs: write our own checker.* A Fitch-style checker for forall x's rules is a few hundred lines of TypeScript, runs offline, and can be tested exhaustively. Checking whether your translation of a sentence into logic means the same as the answer can't be fully decided in general. The practical method is to evaluate both formulas on many small models: any difference proves you wrong, and no difference across thousands of models is strong evidence you're right. The app should say which of the two it is.

*Higher-order logic and Lean.* No offline Lean 4 in the browser exists yet. xeus-lean claims a WebAssembly build, but discussion as recently as February 2026 calls it a roadmap item. Options: (1) our own small checker for higher-order logic, built in the style of HOL Light's kernel, which is a few hundred lines. It runs offline and its rules can be shown to you. (2) Lean 4 for the dependent-types unit, run online through the public Lean web editor or installed on your laptop. The app can't confirm a Lean proof by itself, so those exercises would be self-reported.

*Rust: the Rust Playground, online.* Checked: the Playground's execute endpoint compiled and ran a test program and returned its output in under a second. No usable in-browser Rust compiler exists. Rubrc is a work-in-progress port that its authors say isn't ready, and needs special server headers. The trade-off: Rust exercises need an internet connection. Offline, the app can save your answer and run it once you're back online. For projects, install Rust on your laptop (rustup works on Windows) and run real `cargo test`. CI and these build sessions have `cargo`, so bundled Rust solutions get tested in `npm run check`.

## MACHINE LEARNING ON YOUR OWN DEVICES

In the browser on any device: scikit-learn and numpy through Pyodide (classic machine learning on small datasets); TensorFlow.js (4.22.0, Apache-2.0) to train small neural networks; Transformers.js (4.3.2, Apache-2.0) and ONNX Runtime Web (1.31.1, MIT) to run pre-trained models, such as small language models, without training them.

On a Windows laptop with Python and PyTorch on the CPU: everything in Zero to Hero, including a character-level transformer of a few million parameters trained on the Lojban corpus in minutes to an hour. That covers the full "tiny language model" project.

Needs more: training models with tens of millions of parameters or more, or fine-tuning a real pre-trained language model. Cheapest options: Kaggle Notebooks, free GPU time commonly reported at about 30 hours a week (Kaggle doesn't publish a fixed number), and Google Colab's free tier (sessions up to 12 hours, no published GPU quota). Both need a free account. Nothing on the syllabus I'd propose needs paid compute.

## USING YOUR CLAUDE SUBSCRIPTION IN THE APP

A Claude subscription (Pro or Max) covers claude.ai, the Claude apps and Claude Code. It doesn't include API access for your own apps. The API is a separate, pay-as-you-go Claude Console account. Upgrading the subscription doesn't change that. Two free ways to use the subscription anyway:

(1) A copy-and-paste bridge. The app writes a prompt that sets your level and vocabulary. You chat in the Claude iPhone app and paste Claude's Lojban back into the app, which runs it through the parser and glosses it.

(2) Build-time content. These Claude Code sessions can draft example sentences and exercises. The content tests reject any that fail the parser or their tests, and the drafts stay labeled as generated.

