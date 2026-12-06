#!/usr/bin/env bash
# Runs on the VM (D-006). The GitHub deploy key can run only this script (forced
# command in ~/.ssh/authorized_keys); the commit SHA arrives in SSH_ORIGINAL_COMMAND.
# By hand (rollback): SSH_ORIGINAL_COMMAND=<sha> /opt/cake/deploy.sh
set -euo pipefail

SHA="${SSH_ORIGINAL_COMMAND:-}"
if [[ ! "$SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "deploy.sh: expected a 40-character commit SHA" >&2
  exit 2
fi

REPO="aalexandraioana/cake-shop-ordering-system-web"
cd "${DEPLOY_DIR:-/opt/cake}"

echo "deploy $SHA"
curl -fsSL "https://raw.githubusercontent.com/$REPO/$SHA/docker-compose.prod.yml" -o docker-compose.prod.yml

export IMAGE_TAG="$SHA"
compose() { docker compose -f docker-compose.prod.yml "$@"; }

compose pull --quiet
compose up -d --remove-orphans
compose exec -T app php artisan migrate --force
compose exec -T app php artisan db:seed --force

# Keep IMAGE_TAG for manual compose commands. umask: the rewritten .env stays private.
(umask 077 && { grep -v '^IMAGE_TAG=' .env || true; echo "IMAGE_TAG=$SHA"; } > .env.new && mv .env.new .env)
docker image prune -f >/dev/null
echo "deployed $SHA"
