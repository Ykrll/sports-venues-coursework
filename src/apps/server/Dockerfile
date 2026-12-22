# syntax=docker/dockerfile:1

# ---------- Базовый образ с pnpm ----------
FROM node:20-alpine AS base
RUN apk add --no-cache openssl && corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /app

# ---------- Установка зависимостей сервера ----------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY src/apps/server/package.json src/apps/server/
COPY src/apps/web/package.json src/apps/web/
RUN pnpm install --frozen-lockfile --filter @sports-venues/server...

# ---------- Сборка TypeScript и генерация Prisma Client ----------
FROM deps AS build
COPY src/apps/server ./src/apps/server
RUN pnpm --filter @sports-venues/server prisma:generate \
    && pnpm --filter @sports-venues/server build

# ---------- Продакшен-образ ----------
FROM node:20-alpine AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0
WORKDIR /app
RUN apk add --no-cache dumb-init openssl

COPY --chown=node:node --from=build /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/src/apps/server/node_modules ./src/apps/server/node_modules
COPY --chown=node:node --from=build /app/src/apps/server/package.json ./src/apps/server/package.json
COPY --chown=node:node --from=build /app/src/apps/server/dist ./src/apps/server/dist
COPY --chown=node:node src/apps/server/prisma ./src/apps/server/prisma
COPY src/apps/server/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY --chown=node:node docs ./docs
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

USER node
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then((r) => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1));"

ENTRYPOINT ["dumb-init", "--", "/usr/local/bin/docker-entrypoint.sh"]
