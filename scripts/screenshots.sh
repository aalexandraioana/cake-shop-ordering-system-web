#!/usr/bin/env bash
# App screenshots (Q-012): runs Playwright in a container that shares the frontend container's
# network, so the app is at http://localhost:5173 exactly as in a browser on this machine.
# All screens, or only some: scripts/screenshots.sh courier shell
# Needs: docker compose up -d, migrated and seeded (test accounts). Output: docs/design/screens/.
set -euo pipefail
cd "$(dirname "$0")/.."

frontend=$(docker compose ps -q frontend)
[ -n "$frontend" ] || { echo "start the stack first: docker compose up -d" >&2; exit 1; }

# The test accounts' passwords stay in the environment, never in a file or the output.
pw() { grep -E "^TEST_PASSWORD_$1=" .env | cut -d= -f2- || true; }
export SHOT_PASSWORD_CUSTOMER="$(pw CUSTOMER)" SHOT_PASSWORD_CONFECTIONER="$(pw CONFECTIONER)" SHOT_PASSWORD_OWNER="$(pw OWNER)" SHOT_PASSWORD_COURIER="$(pw COURIER)"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp scripts/screenshots.js "$work/"
mkdir -p docs/design/screens

docker run --rm --ipc=host --network "container:$frontend" --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e SHOT_PASSWORD_CUSTOMER -e SHOT_PASSWORD_CONFECTIONER -e SHOT_PASSWORD_OWNER -e SHOT_PASSWORD_COURIER \
  -v "$work:/work" -v "$PWD/docs/design/screens:/out" -w /work \
  mcr.microsoft.com/playwright:v1.65.2-noble \
  sh -c 'npm i --silent --no-save playwright-core@1.65.2 >/dev/null 2>&1 && node screenshots.js http://localhost:5173 /out "$@"' sh "$@"
