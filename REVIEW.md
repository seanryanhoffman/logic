# Review guide

For Claude's code review (`/code-review`, Code Review on GitHub). Keep it short.

## What failure means here
Sean loses review history, the app teaches wrong Lojban, or it stops working offline or on his phone.

## Always Important
- Anything that can lose or corrupt review history or progress, including storage and backup format changes without a migration.
- Lojban content or AI output that reaches Sean without passing the parser.
- Anything that loosens the guardrails: `.claude/`, `scripts/check.sh`, `.github/workflows/`, or tests removed from `npm run check`.
- New costs: paid APIs, paid hosting, or keys committed to the repo.

## How to report
- Back every claim about behavior with a file and line.
- When a bug is a pattern, say so and list every place it occurs, so all of them get fixed.
- Skip lockfiles, and anything `scripts/check.sh` already checks.
- At most five nits.
