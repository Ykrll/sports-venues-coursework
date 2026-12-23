# syntax=docker/dockerfile:1

# ---------- Базовый образ с pnpm ----------
FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /app

# ---------- Установка зависимостей фронтенда ----------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY src/apps/server/package.json src/apps/server/
COPY src/apps/web/package.json src/apps/web/
RUN pnpm install --frozen-lockfile --filter @sports-venues/web...

# ---------- Сборка Vite + PWA ----------
FROM deps AS build
COPY src/apps/web ./src/apps/web
ARG VITE_API_URL=/api
ARG VITE_VENUE_TIMEZONE=Europe/Minsk
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_VENUE_TIMEZONE=$VITE_VENUE_TIMEZONE
RUN pnpm --filter @sports-venues/web build

# ---------- Раздача статики через nginx ----------
FROM nginx:1.27-alpine AS runner
COPY src/apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/src/apps/web/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD wget -qO- http://127.0.0.1/ > /dev/null || exit 1
