---
name: verify
description: Run the Lojban app from a fresh clone and use the part a change touches, to prove it works beyond scripts/check.sh. Use before calling a change done.
---
1. `bash scripts/check.sh`.
2. Build and serve the app the way the README says, then open it in the browser.
3. Use what the change touches, the way Sean would: do a short review session, write a few sentences (one deliberately wrong), and play audio. Watch the console: a new error means it isn't done.
4. Check it at phone size, and reload with the network off to prove offline still works.
5. If the change touches storage, export a backup, clear the site's data, import it, and confirm the review history came back.
6. Take screenshots of what you checked for Sean.
