#!/usr/bin/env bash
# Live checks for a deployed app (Lab 2). Prints PASS/FAIL per check; exits 1 on any FAIL.
#
#   scripts/smoke.sh https://<domain>
#   scripts/smoke.sh https://localhost --insecure    # local/CI only: accepts Caddy's local certificate
#
# Test-account passwords come from the environment (TEST_PASSWORD_OWNER, _CONFECTIONER,
# _COURIER, _CUSTOMER), never from arguments. A missing password skips that account's login.
set -uo pipefail

URL="${1:?usage: scripts/smoke.sh <url> [--insecure]}"
URL="${URL%/}"
CURL=(curl -sS --max-time 15)
if [[ "${2:-}" == "--insecure" ]]; then
  [[ "$URL" =~ ^https://localhost(:[0-9]+)?$ ]] || { echo "--insecure is only allowed for https://localhost"; exit 2; }
  CURL+=(-k)
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FAILED=0

pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1${2:+ — $2}"; FAILED=1; }
check() { if eval "$2"; then pass "$1"; else fail "$1" "${3:-}"; fi; }

# status <path> [curl args...] → prints the HTTP status, body in $TMP/body, headers in $TMP/headers
status() {
  local path="$1"; shift
  : > "$TMP/body"; : > "$TMP/headers"
  "${CURL[@]}" -o "$TMP/body" -D "$TMP/headers" -w '%{http_code}' "$@" "$URL$path" 2>"$TMP/curl-error" || true
}
header() { grep -i "^$1:" "$TMP/headers" | head -1 | cut -d: -f2- | tr -d '\r' | sed 's/^ //'; }

# 1. Health (C-001)
code=$(status /api/health)
check "GET /api/health → 200, db ok" '[[ $code == 200 ]] && grep -q "\"db\":\"ok\"" "$TMP/body"' "got $code: $(head -c 200 "$TMP/body")"
# Absence checks need a real response: no response proves nothing.
check "no X-Powered-By header on the API" '[[ $code != 000 && -z "$(header x-powered-by)" ]]' "got $code $(header x-powered-by)"

# 2. SPA served, also for client-side paths
code=$(status /)
check "GET / → 200, the SPA" '[[ $code == 200 ]] && grep -q "id=\"root\"" "$TMP/body"' "got $code"

# 3. Security headers (on the SPA response)
check "Strict-Transport-Security" '[[ "$(header strict-transport-security)" == *max-age=* ]]'
check "Content-Security-Policy with frame-ancestors none" '[[ "$(header content-security-policy)" == *"frame-ancestors '"'"'none'"'"'"* ]]' "$(header content-security-policy)"
check "X-Content-Type-Options: nosniff" '[[ "$(header x-content-type-options)" == nosniff ]]'
check "Referrer-Policy" '[[ -n "$(header referrer-policy)" ]]'
check "no Server header" '[[ $code != 000 && -z "$(header server)" ]]' "got $code $(header server)"

code=$(status /some/client/route)
check "GET /some/client/route → 200, the SPA" '[[ $code == 200 ]] && grep -q "id=\"root\"" "$TMP/body"' "got $code"

# 4. Product photos have their own folder (D-039): a missing one is a 404, never the SPA page
code=$(status /storage/products/does-not-exist.jpg)
check "GET a missing product photo → 404, not the SPA" '[[ $code == 404 ]] && ! grep -q "id=\"root\"" "$TMP/body"' "got $code"

# 5. Protected route without login
code=$(status /api/me -H 'Accept: application/json')
check "GET /api/me without login → 401" '[[ $code == 401 ]]' "got $code"

# 6. Debug off: errors carry no stack trace
code=$(status /api/does-not-exist -H 'Accept: application/json')
check "errors show no stack trace (APP_DEBUG off)" '[[ $code == 404 ]] && ! grep -q "\"trace\"" "$TMP/body"' "got $code, or the body contains a trace"

# 7. Each test account: csrf-cookie → login → me → logout (C-002), as the SPA does it
ORIGIN=(-H "Origin: $URL" -H "Referer: $URL/" -H 'Accept: application/json')
xsrf() { python3 -c "import sys,urllib.parse;t=[l.split('\t')[6] for l in open(sys.argv[1]) if '\tXSRF-TOKEN\t' in l];print(urllib.parse.unquote(t[-1].strip()) if t else '')" "$1" 2>/dev/null; }

for role in owner confectioner courier customer; do
  var="TEST_PASSWORD_${role^^}"
  password="${!var:-}"
  if [[ -z "$password" ]]; then
    fail "login $role@cake.test" "$var is not set"
    continue
  fi
  jar="$TMP/$role.jar"
  code=$(status /sanctum/csrf-cookie -c "$jar" -b "$jar" "${ORIGIN[@]}")
  if [[ $code != 204 || -z "$(xsrf "$jar")" ]]; then
    fail "login $role@cake.test" "csrf-cookie got $code, no XSRF-TOKEN"
    continue
  fi
  body=$(python3 -c 'import json,sys;print(json.dumps({"email":sys.argv[1],"password":sys.argv[2]}))' "$role@cake.test" "$password")
  code=$(status /api/login -c "$jar" -b "$jar" "${ORIGIN[@]}" -H 'Content-Type: application/json' -H "X-XSRF-TOKEN: $(xsrf "$jar")" --data "$body")
  if [[ $code != 200 ]] || ! grep -q "\"role\":\"$role\"" "$TMP/body"; then
    fail "login $role@cake.test" "got $code"
    continue
  fi
  # Only the attributes after the value: a session id must never reach a (public) log.
  cookie=$(grep -i '^set-cookie:' "$TMP/headers" | grep -iv 'XSRF-TOKEN' | head -1 | tr -d '\r')
  cookie="; ${cookie#*;}"
  check "login $role@cake.test → 200; session cookie Secure, HttpOnly, SameSite=Lax" \
    '[[ "${cookie,,}" == *"; secure"* && "${cookie,,}" == *"; httponly"* && "${cookie,,}" == *"samesite=lax"* ]]' "attributes:${cookie:1}"
  code=$(status /api/me -c "$jar" -b "$jar" "${ORIGIN[@]}")
  check "GET /api/me as $role → 200" '[[ $code == 200 ]]' "got $code"
  code=$(status /api/logout -X POST -c "$jar" -b "$jar" "${ORIGIN[@]}" -H "X-XSRF-TOKEN: $(xsrf "$jar")")
  check "POST /api/logout as $role → 204" '[[ $code == 204 ]]' "got $code"
done

exit $FAILED
