#!/bin/sh
set -eu

cd /app/src/apps/server

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "Применение миграций Prisma..."
  ./node_modules/.bin/prisma migrate deploy
fi

exec node dist/index.js
