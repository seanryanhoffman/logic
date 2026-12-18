#!/bin/bash
# The whole check: the Stop hook runs it at the end of cloud sessions and CI runs it on every
# push and PR. This file is locked, so the project's real tests live in package.json's "check"
# script, which this runs once the app exists.
set -uo pipefail
cd "$(dirname "$0")/.."
fail=0

if [ -f package.json ]; then
  echo "==> package.json has a \"check\" script"
  node -e 'process.exit(require("./package.json").scripts?.check ? 0 : 1)' \
    || { echo "package.json needs a \"check\" script that runs every test and the build."; fail=1; }

  if [ "$fail" -eq 0 ]; then
    echo "==> install dependencies"
    if [ -f package-lock.json ]; then npm ci --no-audit --no-fund || fail=1
    else npm install --no-audit --no-fund || fail=1; fi
  fi

  if [ "$fail" -eq 0 ]; then
    echo "==> npm run check"
    npm run check || fail=1
  fi
else
  echo "==> no app yet: every .js file parses"
  for f in $(git ls-files '*.js' '*.mjs'); do node --check "$f" || fail=1; done
fi

[ "$fail" -eq 0 ] && echo "All checks passed." || echo "Some checks failed."
exit "$fail"
