#!/usr/bin/env bash
# Product photos on the production stack (D-039): the owner uploads one, Caddy serves it, and it is still
# there after the app container is replaced, as on every deploy. Adds a product: for a throwaway stack only.
#
#   scripts/test-photo-storage.sh https://localhost docker compose -f docker-compose.prod.yml
#
# Needs TEST_PASSWORD_OWNER in the environment and a migrated, seeded database.
set -euo pipefail

URL="${1:?usage: scripts/test-photo-storage.sh https://localhost[:port] <compose command...>}"
shift
[[ "$URL" =~ ^https://localhost(:[0-9]+)?$ ]] || { echo "only for a throwaway stack on https://localhost"; exit 2; }
: "${TEST_PASSWORD_OWNER:?set TEST_PASSWORD_OWNER}"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
jar="$TMP/jar"

# call <path> [curl args...]: as the SPA does it, with the session and CSRF cookies; prints the body, fails on an HTTP error
call() {
  local path="$1" token; shift
  token=$(python3 -c "import sys,urllib.parse;t=[l.split('\t')[6] for l in open(sys.argv[1]) if '\tXSRF-TOKEN\t' in l];print(urllib.parse.unquote(t[-1].strip()) if t else '')" "$jar" 2>/dev/null || true)
  curl -sSk --fail-with-body --max-time 15 -c "$jar" -b "$jar" -H "Origin: $URL" -H "Referer: $URL/" -H 'Accept: application/json' -H "X-XSRF-TOKEN: $token" "$@" "$URL$path"
}
field() { python3 -c 'import json,sys;print(json.load(sys.stdin)[sys.argv[1]])' "$1"; }

call /sanctum/csrf-cookie
python3 -c 'import json,os;print(json.dumps({"email":"owner@cake.test","password":os.environ["TEST_PASSWORD_OWNER"]}))' > "$TMP/login.json"
call /api/login -H 'Content-Type: application/json' --data "@$TMP/login.json" > /dev/null
id=$(call /api/menu -H 'Content-Type: application/json' \
  --data '{"category":"cake","name":"Test photo storage","price_per_100g":"1.00","active":false}' | field id)

# A 1x1 PNG.
base64 -d > "$TMP/photo.png" <<< 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
photo_url=$(call "/api/menu/$id/photo" -F "photo=@$TMP/photo.png" | field photo_url)

served() {
  local type
  type=$(curl -sSk --max-time 15 -o "$TMP/served" -w '%{http_code} %{content_type}' "$photo_url")
  [[ "$type" == "200 image/png" ]] && cmp -s "$TMP/photo.png" "$TMP/served" || { echo "FAIL  $1 — got $type from $photo_url"; exit 1; }
  echo "PASS  $1"
}

served "the uploaded photo is served"
"$@" up -d --force-recreate --no-deps app
served "the photo is still served after the app container is replaced"
