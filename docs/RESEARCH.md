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

*AI quality.* The Lojban news page (mw.lojban.org/papri/nuzba/en) lists, for July 2026, "Investigating the limits of free-form debate as a scalable oversight strategy" (Tan, Tsyplenkov, Nastase, Recchia; TMLR), which assessed LLMs on Lojban tasks. I could not read it: OpenReview blocks automated downloads, and there's no arXiv copy. Not knowing its numbers, I'm treating all model-written Lojban as untrusted: every sentence goes through the parser before you see it, and the parser can't catch wrong meaning, so AI content stays labeled.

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
