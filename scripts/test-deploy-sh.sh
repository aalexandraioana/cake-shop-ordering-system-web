#!/usr/bin/env bash
# deploy/deploy.sh must refuse anything but a 40-character lowercase commit SHA
# (exit 2), before it touches anything. Run in CI (prod-check).
set -uo pipefail

SCRIPT="$(dirname "$0")/../deploy/deploy.sh"
DIR="$(mktemp -d)"
trap 'rm -rf "$DIR"' EXIT
FAILED=0
SHA=0123456789abcdef0123456789abcdef01234567

run() { SSH_ORIGINAL_COMMAND="$1" DEPLOY_DIR="$DIR" bash "$SCRIPT" >/dev/null 2>&1; echo $?; }

for input in "" "latest" "abc123" "$SHA; rm -rf /" "${SHA}0" "${SHA^^}" '$(id)' "$SHA
id"; do
  code=$(run "$input")
  if [[ $code == 2 && -z "$(ls -A "$DIR")" ]]; then
    echo "PASS  refuses $(printf '%q' "$input")"
  else
    echo "FAIL  refuses $(printf '%q' "$input") — exit $code, dir: $(ls -A "$DIR" | tr '\n' ' ')"; FAILED=1
  fi
done

# A valid SHA gets past the check (it then fails later here: there is no compose stack).
code=$(SSH_ORIGINAL_COMMAND="$SHA" DEPLOY_DIR=/nonexistent bash "$SCRIPT" >/dev/null 2>&1; echo $?)
if [[ $code != 2 && $code != 127 ]]; then echo "PASS  accepts a commit SHA"; else echo "FAIL  accepts a commit SHA — exit $code"; FAILED=1; fi

exit $FAILED
