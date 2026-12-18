# Build brief: a Lojban fluency app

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
