#!/bin/sh
# Runs before every role (php-fpm, queue worker, scheduler): cache config and routes
# from the environment the container got. Migrations run at deploy, not here.
set -e
php artisan config:cache
php artisan route:cache
exec "$@"
