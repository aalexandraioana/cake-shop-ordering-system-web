#!/usr/bin/env bash
# Photos on the production stack. Product photos (D-039): the owner uploads one, Caddy serves it, and it is still
# there after the app container is replaced, as on every deploy. Customers' photos (D-037): an order placed with
# one keeps it through the same replacement, no URL serves it, and the scheduler deletes it after 30 days (D-028). Adds products and an order: for a throwaway stack only.
#
#   scripts/test-photo-storage.sh https://localhost docker compose -f docker-compose.prod.yml
#
# Needs TEST_PASSWORD_OWNER and TEST_PASSWORD_CUSTOMER in the environment and a migrated, seeded database.
set -euo pipefail

URL="${1:?usage: scripts/test-photo-storage.sh https://localhost[:port] <compose command...>}"
shift
[[ "$URL" =~ ^https://localhost(:[0-9]+)?$ ]] || { echo "only for a throwaway stack on https://localhost"; exit 2; }
: "${TEST_PASSWORD_OWNER:?set TEST_PASSWORD_OWNER}" "${TEST_PASSWORD_CUSTOMER:?set TEST_PASSWORD_CUSTOMER}"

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

login() {
  rm -f "$jar"
  call /sanctum/csrf-cookie
  python3 -c 'import json,os,sys;r=sys.argv[1];print(json.dumps({"email":r+"@cake.test","password":os.environ["TEST_PASSWORD_"+r.upper()]}))' "$1" > "$TMP/login.json"
  call /api/login -H 'Content-Type: application/json' --data "@$TMP/login.json" > /dev/null
}

login owner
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

cake=$(call /api/menu -H 'Content-Type: application/json' \
  --data '{"category":"cake","name":"Test order photo","price_per_100g":"1.00","active":true}' | field id)
login customer
items="[{\"product_id\":$cake,\"weight_g\":1500}]"
date=$(call /api/orders/preview -H 'Content-Type: application/json' --data "{\"fulfilment\":\"pickup\",\"items\":$items}" \
  | python3 -c 'import json,sys;print(next(d["date"] for d in json.load(sys.stdin)["days"] if d["reason"] is None))')
request_id=$(python3 -c 'import uuid;print(uuid.uuid4())')
call /api/orders -F "photos[0]=@$TMP/photo.png" \
  --form-string "order={\"request_id\":\"$request_id\",\"fulfilment\":\"pickup\",\"fulfilment_date\":\"$date\",\"phone\":\"0700000000\",\"items\":$items}" > /dev/null
echo "PASS  an order with a reference photo is placed"
"$@" up -d --force-recreate --no-deps app
served "the photo is still served after the app container is replaced"

private=$("$@" exec -T app sh -c 'ls storage/app/private/reference-photos/*.png' | tr -d '\r')
[[ $(wc -l <<< "$private") == 1 ]] && "$@" exec -T app cat "$private" | cmp -s "$TMP/photo.png" - \
  || { echo "FAIL  the customer's photo is still there after the app container is replaced — got: $private"; exit 1; }
echo "PASS  the customer's photo is still there after the app container is replaced"
name=$(basename "$private")
for path in "storage/reference-photos/$name" "storage/app/private/reference-photos/$name" "storage/private/reference-photos/$name"; do
  code=$(curl -sSk --max-time 15 -o "$TMP/leak" -w '%{http_code}' "$URL/$path")
  [[ "$code" == 404 ]] || { echo "FAIL  no URL serves the customer's photo — /$path answered $code"; exit 1; }
done
echo "PASS  no URL serves the customer's photo"

# D-028: the scheduler's container deletes it once 30 days have passed. This throwaway stack's order is moved into the past.
days_ago() {
  "$@" exec -T db sh -c 'psql -qv ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
    <<< "update orders set fulfilment_date = current_date - $days, production_date = current_date - $days - 1;"
  "$@" exec -T scheduler php artisan photos:delete-old
}
days=20 days_ago "$@"
"$@" exec -T app test -f "$private" || { echo "FAIL  the customer's photo is kept for 30 days"; exit 1; }
echo "PASS  the customer's photo is kept for 30 days"
days=40 days_ago "$@"
if "$@" exec -T app test -f "$private"; then echo "FAIL  the scheduler deletes the customer's photo after 30 days"; exit 1; fi
echo "PASS  the scheduler deletes the customer's photo after 30 days"
