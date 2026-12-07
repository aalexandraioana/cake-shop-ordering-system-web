#!/usr/bin/env bash
# App screenshots (Q-012): runs Playwright in a container that shares the frontend container's
# network, so the app is at http://localhost:5173 exactly as in a browser on this machine.
# Needs: docker compose up -d, migrated and seeded (test accounts). Output: docs/design/screens/.
set -euo pipefail
cd "$(dirname "$0")/.."

frontend=$(docker compose ps -q frontend)
[ -n "$frontend" ] || { echo "start the stack first: docker compose up -d" >&2; exit 1; }

# The owner's test password stays in the environment, never in a file or the output.
password=$(grep -E '^TEST_PASSWORD_OWNER=' .env | cut -d= -f2- || true)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp scripts/screenshots.js "$work/"
mkdir -p docs/design/screens

docker run --rm --ipc=host --network "container:$frontend" --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e SHOT_PASSWORD="$password" \
  -v "$work:/work" -v "$PWD/docs/design/screens:/out" -w /work \
  mcr.microsoft.com/playwright:v1.65.2-noble \
  sh -c 'npm i --silent --no-save playwright-core@1.65.2 >/dev/null 2>&1 && node screenshots.js http://localhost:5173 /out'
