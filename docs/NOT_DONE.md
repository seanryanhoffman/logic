# What isn't done, weak spots, and what I'd do next

Written at the end of M9 (2026-12-26), when everything on the brief's v1 list was built, and updated after M24. This is the honest list: what's missing, what could be wrong without a test noticing, and what I suggest for version 2.

## NOT BUILT YET

*The other courses.* Seventeen courses are complete, first-order logic, Lojban, Prolog, Python, probability, Lojprob, algorithms, databases, how computers work, JavaScript and the web, automata, metalogic, modal and non-classical logic, higher-order logic with types, operating systems, compilers and networking, plus the whole computer-skills lane. The design has 9 more, and each is its own milestone. Rattle, where programs come with proofs, is written but not in the app yet: no ready-made compiler exists, so one is being built from scratch, and the course waits until every result it shows has come out of the real thing. Security is next (`PLAN.md`).

*Sync.* The code is finished and tested against a stand-in server, but it's switched off, because switching it on means adding two tables to your Supabase project. Until then each device has its own history. Move it by hand with Settings, Export backup on one device and Import backup on the other.

*Undo.* A mis-tapped rating can't be taken back. The effect is small (the card comes back a bit early or late), but it's annoying.

*Automatic backups.* You have to press Export yourself. A browser app can't write a file on its own.

*Speech recognition.* The app doesn't judge your pronunciation. You record yourself and compare by ear. No free speech recognizer knows Lojban.

## WHERE IT COULD BE WRONG

*The Lojban itself.* This is the biggest weak spot. The example sentences and four of the eight readings were written by AI. Every one passes the official grammar, uses dictionary words, fills only places the word has, and was read by a second AI against the dictionary and the reference grammar. None of that catches a sentence that's correct but odd. No fluent speaker has read the course. The two sets marked "Real sentences" come from Lojban writers on Tatoeba, and two readings come from a published course, so weigh those more.

*Writing is graded by what the sentence says, not by whether it's good Lojban.* If your answer is grammatical but not one the app knows, it shows both and lets you judge. Early on you may judge wrong. When unsure, rate it Hard, not Good.

*The voice is a machine.* eSpeak NG gets every sound and stress right by the book, but the rhythm is flat. Listen to people too, once you can follow it.

*Claude's Lojban in the bridge.* The page marks lines the parser rejects. It can't mark a grammatical line that doesn't mean what its English says.

*The learning settings.* Twenty new cards a day and an hour a session are the design's best guess from the research, not measured on you. After a month, look at the Progress page: if "recalled" is well under 85%, lower the new cards in Settings.

*The Prolog, Python, probability, algorithms, SQL, computer, JavaScript, automata, metalogic, modal logic, type theory, operating systems, compilers and networking lessons.* Every program, every chip, every machine and grammar and every result in them has been run, in the real languages or in the app's simulator, and every chance was worked out by the tests, so those are right. The explanations around them were written by AI and checked by a second AI, not by a teacher. The Lojban translator at the end of Prolog covers a small piece of the language and says so.

*The place quiz in Python.* It gets each place's description by cutting the dictionary's definition at the place numbers. That works for most words. A few definitions are written in another order, and the quiz leaves out only the ones where a piece is empty.

*The facts in “How sure are you?”.* They come from Wikidata, which anyone can edit. I left out the ones where it contradicts itself and some I could see were off, but not every one was looked up elsewhere. Lengths of rivers and heights of some mountains differ between good sources too, so claims never hang on a small difference. If one is wrong, press “This is wrong”.

*Not tried on your devices.* Everything was tested in Chrome at phone size, with a stand-in microphone. The iPhone's Safari can differ, most likely in recording, sound that plays by itself, and the sandbox's speed. If something misbehaves there, tell me what you tapped and what you saw.

*The proof assistant on your phone.* AnTT, in the last units of Course 13, runs inside the app, but I could only try it in Chrome. It needs far more memory than anything else here. If it stops on the iPhone, do those cards on the laptop and tell me.

*C on the practice Linux.* It has one processor, a small compiler (Tiny C) and an emulated PC from the 1990s. So two threads never really run at the same instant there, and mistakes that show at once on your laptop can stay hidden. Where that matters, the lesson says so, and the thread cards don't rely on luck: the app tries every order.

*The practice internet.* It runs inside one emulated computer, with no way out. The commands, packets and mistakes in it are real, the speeds aren't. Encryption is explained and calculated with small numbers, not set up on a server.

*First-order logic search.* "No counter-model found" means none in small worlds. It's evidence, not proof, and the app says so.

## SMALL THINGS

The app downloads about 32 MB in the background on the first visit, mostly the Lojban voice, so it can work offline; do that first visit on Wi-Fi. Prolog (4 MB), Python (14 MB) and the practice Linux computer (9 MB) and the proof assistant AnTT (13 MB) are fetched the first time you use them, and work offline after that. ProbLog uses Python too; WebPPL is under 1 MB. The whole review history is replayed at every start, which will need a shortcut after some tens of thousands of reviews. The Lab doesn't keep what you typed between visits, and a half-written proof is lost if you leave the session.

## WHAT I'D DO FOR VERSION 2

*First, get the Lojban read by a person.* Post ten of the lessons to the Lojban community (their chat is linked from mw.lojban.org) and ask what sounds wrong. One evening of a fluent speaker's time would improve the course more than anything I can build. That needs you, because it's a post in your name; I can prepare the text.

*Then sync.* It's the one missing thing you'd notice every day if you use both devices.

*Then undo for a rating, and a monthly reminder to export a backup.* Both are small.

*Later, tune the schedule to you.* With about 1,000 reviews the scheduler can fit its settings to your own memory in place of the average person's.
