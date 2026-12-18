#!/bin/bash
# Stop hook: in cloud sessions, Claude can't finish while scripts/check.sh fails.
# Exit 0 lets Claude stop; exit 2 sends the failures back to Claude to fix.
# Runs only in the cloud: hooks run outside any sandbox, and locally you're there to check.

[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 2
[ -f scripts/check.sh ] || exit 0

name=$(basename "$CLAUDE_PROJECT_DIR")
tries_file="/tmp/check.tries.$name"
pass_file="/tmp/check.passed.$name"

# Skip the check when nothing has changed since it last passed (a turn that only answered a question).
state=$( { git rev-parse HEAD; git diff HEAD; git ls-files -z --others --exclude-standard | xargs -0 -r sha1sum; } 2>/dev/null | sha1sum)
[ -f "$pass_file" ] && [ "$(cat "$pass_file")" = "$state" ] && exit 0

# Three failed tries in a row: let Claude stop rather than loop. CI still checks the result.
tries=$(cat "$tries_file" 2>/dev/null || echo 0)
if [ "$tries" -ge 3 ]; then
  rm -f "$tries_file"
  exit 0
fi

out=$(mktemp)
# Hooks are cancelled at ten minutes. A check that slow can't be fixed by retrying, so let
# Claude stop and leave it to CI.
CLAUDE_STOP_HOOK=1 timeout 540 bash scripts/check.sh >"$out" 2>&1
status=$?

if [ "$status" -eq 0 ] || [ "$status" -eq 124 ]; then
  rm -f "$tries_file" "$out"
  [ "$status" -eq 0 ] && echo "$state" >"$pass_file"
  exit 0
fi

echo $((tries + 1)) >"$tries_file"
tail -n 40 "$out" >&2
rm -f "$out"
echo "scripts/check.sh failed (try $((tries + 1)) of 3). Fix the failures above, then finish." >&2
exit 2
