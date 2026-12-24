Репозиторий проекта: <https://github.com/Ykrll/sports-venues-coursework>

# Спортплощадки «Играем?»

[![CI](https://github.com/Ykrll/sports-venues-coursework/actions/workflows/ci.yml/badge.svg)](https://github.com/Ykrll/sports-venues-coursework/actions/workflows/ci.yml)

Учебный курсовой проект по варианту 23 — платформа бронирования спортивных площадок и управления расписанием. Пользователи находят площадки, выбирают свободные слоты, бронируют и оплачивают их (тестовый платёжный шлюз), отменяют с возвратом по правилам, оформляют абонементы со скидкой и оставляют отзывы. Администраторы управляют площадками, расписанием, бронированиями, отзывами и абонементами.

**Автор:** Ярмак К. А., группа АС-65.

## Содержание

- [Возможности](#возможности)
- [Архитектура и стек](#архитектура-и-стек)
- [Структура репозитория](#структура-репозитория)
- [Быстрый старт](#быстрый-старт)
- [Тестовые учётные записи](#тестовые-учётные-записи)
- [Бизнес-правила](#бизнес-правила)
- [REST API и документация](#rest-api-и-документация)
- [Тестирование](#тестирование)
- [Запуск в Docker Compose](#запуск-в-docker-compose)
- [Развёртывание в Kubernetes](#развёртывание-в-kubernetes)
- [Наблюдаемость и оптимизации](#наблюдаемость-и-оптимизации)
- [CI/CD](#cicd)
- [PWA](#pwa)

## Возможности

**Пользователь**

- каталог площадок с поиском, фильтрами по виду спорта и цене, сортировкой и пагинацией;
- карточка площадки: описание, удобства, рейтинг, отзывы, расписание по дням;
- бронирование свободного слота с комментарием и автоматическим расчётом скидки по активному абонементу;
- оплата брони через тестовый платёжный шлюз, отмена с расчётом возврата (100 % / 50 % / 0 %);
- абонементы «Месячный» (−10 %) и «Годовой» (−20 %) с подтверждением оплаты в демо-режиме;
- отзывы с оценкой 1–5 только по завершённым бронированиям, редактирование и удаление своего отзыва;
- личный кабинет: профиль, смена пароля, история бронирований и абонементов;
- live-обновления расписания и статусов через WebSocket;
- установка как PWA (манифест, service worker, офлайн-кэш).

**Администратор**

- CRUD площадок на отдельных маршрутах `/admin/venues/new` и `/admin/venues/:id/edit` (включая скрытие неактивных);
- создание, изменение даты/времени, блокировка и удаление слотов, массовая генерация, постраничный просмотр расписания;
- просмотр всех бронирований (включая прошедшие слоты), завершение после окончания слота и отмена с возвратом 100 %;
- модерация отзывов с пагинацией;
- просмотр абонементов пользователей с пагинацией;
- доступ к метрикам, логам и Swagger UI.

## Архитектура и стек

Монорепозиторий на `pnpm`:

| Слой | Технологии |
| --- | --- |
| Backend | Node.js 20, TypeScript, Express, Prisma ORM, PostgreSQL 16, Redis (ioredis), Zod, JWT, bcryptjs, Swagger UI, pino, prom-client, ws |
| Frontend | React 18, Vite, TypeScript, React Router, Axios, Zod, date-fns / date-fns-tz, vite-plugin-pwa |
| Тесты | Vitest, Supertest, Playwright |
| Инфраструктура | Docker, Docker Compose, nginx, Kubernetes (Deployment, Service, Ingress, ConfigMap, Secret, PVC, HPA), GitHub Actions |

```
          ┌─────────────────────────────┐
 Браузер ─│  web: nginx + React PWA     │
          │  /        → статика SPA     │
          │  /api/*   → server:3000     │
          │  /ws      → WebSocket       │
          │  /api-docs, /metrics        │
          └──────────────┬──────────────┘
                         │
          ┌──────────────▼──────────────┐
          │  server: Express + Prisma   │
          │  JWT, Zod, pino, prom-client │
          └───────┬─────────────┬───────┘
                  │             │
        ┌─────────▼───┐   ┌─────▼─────┐
        │ PostgreSQL  │   │   Redis   │
        │  (данные)   │   │  (кэш)    │
        └─────────────┘   └───────────┘
```

Ключевые архитектурные решения:

- единый формат ответа API: успех `{ "success": true, "data": ... }`, ошибка `{ "success": false, "error": { "code", "message", "details?" } }`;
- списки возвращаются в виде `{ "items": [...], "pagination": { "page", "limit", "total", "totalPages" } }`;
- валидация всех входных данных схемами Zod на границе HTTP-слоя;
- слоты хранятся в `timestamptz(3)` как «настенное» время площадки (часовой пояс `VENUE_TIMEZONE`, по умолчанию `Europe/Minsk`); сервер и клиент используют единое «сейчас во времени площадки» (`getVenueNow`), а форматирование выполняется через `date-fns-tz` без пересчёта в локальный пояс; даты абонементов (`validFrom`/`validUntil`) — реальные моменты времени;
- бронирование выполняется в транзакции: условное обновление слота `AVAILABLE → BOOKED` (`updateMany`) защищает от двойного бронирования, дополнительно в PostgreSQL действует partial unique index на активные брони слота;
- кэширование каталога и расписаний в Redis с автоматическим fallback в память при недоступности Redis;
- JWT-аутентификация с ролями `USER` / `ADMIN`, пароли хранятся как bcrypt-хеши;
- rate limiting на аутентификацию, `helmet`, `compression`, CORS с белым списком источников;
- корректное завершение работы по `SIGINT`/`SIGTERM`.

## Структура репозитория

```
.
├── .github/workflows/ci.yml        # CI: lint, typecheck, тесты, E2E, Docker
├── docs/
│   ├── openapi.yaml                # спецификация OpenAPI 3.0.3
│   └── api-examples.http           # примеры запросов (REST Client)
├── e2e/                            # E2E-тесты Playwright
├── k8s/                            # манифесты Kubernetes + kustomization
├── src/apps/
│   ├── server/
│   │   ├── prisma/                 # schema.prisma, миграции, seed.mjs
│   │   ├── src/                    # config, lib, middleware, schemas, services, controllers, routes
│   │   ├── tests/                  # unit- и интеграционные тесты Vitest
│   │   ├── Dockerfile
│   │   └── docker-entrypoint.sh
│   └── web/
│       ├── public/                 # PWA-иконки и SVG-обложки площадок
│       ├── src/                    # pages, components, api, context, hooks, utils
│       ├── Dockerfile
│       └── nginx.conf
├── docker-compose.yml
├── playwright.config.ts
├── package.json
└── pnpm-workspace.yaml
```

## Быстрый старт

Требования: Node.js ≥ 20, pnpm ≥ 9, Docker (для PostgreSQL или полного стека).

Если `pnpm` ещё не установлен, включите его через Corepack: `corepack enable` (версия зафиксирована в `packageManager`).

> **Важно:** порт `5432` на хосте должен быть свободен. Если локальный PostgreSQL уже занимает порт, остановите его или измените проброс порта в `docker run`/`docker-compose.yml` и строку `DATABASE_URL` в `.env`.

### Вариант 1. Локальный запуск

```bash
# 1. Зависимости
corepack enable
pnpm install

# 2. Конфигурация
cp .env.example .env

# 3. PostgreSQL в Docker (если нет локального)
docker run -d --name sports-venues-pg \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=sports_venues \
  -p 5432:5432 postgres:16-alpine

# 4. Prisma Client, миграции и демо-данные
pnpm db:generate
pnpm db:migrate
pnpm db:seed

# 5. Запуск сервера (http://localhost:3000) и клиента (http://localhost:5173)
pnpm dev
```

`pnpm db:seed` создаёт демо-слоты на 14 дней вперёд (с 08:00 до 22:00 по времени площадки), прошедшие брони для отзывов, подтверждённую бронь на прошедший слот (для проверки завершения) и демо-брони на завтра. Повторный запуск без изменений пропускается; для перезаписи демо-данных выполните `FORCE_SEED=true pnpm db:seed`.

Полезные команды:

```bash
pnpm dev:server      # только API
pnpm dev:web         # только клиент
pnpm build           # сборка сервера и клиента
pnpm lint            # ESLint
pnpm typecheck       # проверка TypeScript
pnpm test            # unit + интеграционные тесты
pnpm test:e2e        # E2E-тесты Playwright (нужны запущенные сервер и клиент)
FORCE_SEED=true pnpm db:seed   # перезаписать демо-данные
```

### Вариант 2. Docker Compose (полный стек)

```bash
pnpm docker:up       # или: docker compose up --build -d
pnpm docker:seed     # демо-данные (идемпотентно)
```

Приложение: <http://localhost:8080>, Swagger UI: <http://localhost:8080/api-docs>, метрики: <http://localhost:8080/metrics>.

## Тестовые учётные записи

| Роль | Email | Пароль |
| --- | --- | --- |
| Администратор | `admin@sports-venues.com` | `password123` |
| Пользователь | `user@sports-venues.com` | `password123` |
| Пользователь с абонементом −10 % | `user2@sports-venues.com` | `password123` |

## Бизнес-правила

- **Регистрация:** email уникален, пароль от 8 символов и содержит буквы и цифры; ответ содержит `{ user, token }`.
- **Время площадки:** слоты хранятся как «настенное» время площадки (`VENUE_TIMEZONE`, по умолчанию `Europe/Minsk`); проверки «прошёл/не начался», создание и перенос слотов, отмена, завершение броней и расчёт возврата используют единое «сейчас во времени площадки».
- **Слоты:** статусы `AVAILABLE`, `BOOKED`, `BLOCKED`; бронировать можно только свободный слот будущего времени на активной площадке. В `GET /api/slots` рядовым пользователям и гостям показываются только будущие слоты активных площадок; администратор видит все слоты. Слот скрытой площадки в `GET /api/slots/:id` доступен только администратору, остальным возвращается 404. При изменении слота можно менять дату/время и статус (только для незабронированных слотов).
- **Бронирование:** создаётся в статусе `PENDING` с `paymentStatus = PENDING`; цена фиксируется на момент создания с учётом активного абонемента. Бронирование скрытой (неактивной) площадки отклоняется с ошибкой `VENUE_INACTIVE`.
- **Оплата:** `POST /api/bookings/:id/pay` — тестовый платёжный шлюз (`PAYMENT_PROVIDER=mock`), доступен владельцу или администратору; переводит бронь в `CONFIRMED`, оплату в `PAID`.
- **Отмена:** пользователю возврат 100 % при отмене более чем за 24 часа, 50 % — за 12–24 часа, 0 % — менее чем за 12 часов до начала; отмена администратором (через `POST /api/bookings/:id/cancel` или `PATCH /api/bookings/:id/status`) всегда даёт возврат 100 % для оплаченной брони. Слот освобождается (`BOOKED → AVAILABLE`).
- **Завершение:** администратор переводит подтверждённую бронь в `COMPLETED` только после окончания слота (иначе 409 `SLOT_NOT_FINISHED`); после этого пользователь может оставить отзыв.
- **Отзывы:** оценка 1–5, один отзыв на площадку от пользователя; доступны только после завершённой брони; автор может изменить или удалить свой отзыв, администратор — удалить любой.
- **Абонементы:** «Месячный» — 29 BYN, скидка 10 % на 30 дней; «Годовой» — 199 BYN, скидка 20 % на 365 дней. Цены, скидки и сроки задаются на сервере и возвращаются в `GET /api/subscriptions/my` (`plans`, `price`); оформление подтверждается в модальном окне оплаты (заглушка). Активен только последний оформленный абонемент, скидка применяется к новым бронированиям.
- **Права:** пользователь видит и изменяет только свои брони, отзывы и профиль; администратор управляет справочниками и видит все брони; администратор может оплатить любую бронь.

## REST API и документация

- Интерактивная документация Swagger UI: `GET /api-docs` (локально <http://localhost:3000/api-docs>).
- Машиночитаемая спецификация: [`docs/openapi.yaml`](docs/openapi.yaml) и `GET /openapi.json`.
- Примеры запросов: [`docs/api-examples.http`](docs/api-examples.http).

| Метод и путь | Доступ | Назначение |
| --- | --- | --- |
| `POST /api/auth/register` | все | Регистрация, возвращает `{ user, token }` |
| `POST /api/auth/login` | все | Вход |
| `GET /api/auth/me` | авторизованные | Текущий профиль |
| `PATCH /api/auth/me` | авторизованные | Изменение имени/телефона |
| `PATCH /api/auth/password` | авторизованные | Смена пароля |
| `GET /api/venues` | все | Каталог: `search`, `type`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`, `includeInactive` |
| `GET /api/venues/:id` | все | Карточка площадки |
| `POST /api/venues` | ADMIN | Создание площадки |
| `PATCH /api/venues/:id` | ADMIN | Изменение площадки |
| `DELETE /api/venues/:id` | ADMIN | Удаление площадки |
| `GET /api/slots` | все | Расписание: `venueId`, `date`, `dateFrom`, `dateTo`, `status`, `page`, `limit` (гостям — только будущие слоты активных площадок, ADMIN — все) |
| `GET /api/slots/:id` | все | Слот (скрытой площадки — только ADMIN, остальным 404) |
| `POST /api/slots` | ADMIN | Создание слота |
| `POST /api/slots/bulk` | ADMIN | Массовое создание слотов |
| `PATCH /api/slots/:id` | ADMIN | Изменение даты/времени/статуса слота |
| `DELETE /api/slots/:id` | ADMIN | Удаление слота |
| `GET /api/bookings` | авторизованные | Мои брони (`scope=all` — для ADMIN) |
| `POST /api/bookings` | авторизованные | Бронирование слота |
| `GET /api/bookings/:id` | владелец/ADMIN | Бронь по id |
| `POST /api/bookings/:id/pay` | владелец или ADMIN | Оплата (заглушка) |
| `POST /api/bookings/:id/cancel` | владелец/ADMIN | Отмена с возвратом (ADMIN — 100 %) |
| `PATCH /api/bookings/:id/status` | ADMIN | Завершение после окончания слота / отмена с возвратом 100 % |
| `GET /api/reviews` | все | Отзывы (фильтры `venueId`, `userId`, `rating`, сортировка) |
| `GET /api/reviews/stats` | все | Агрегированная статистика оценок |
| `POST /api/reviews` | авторизованные | Отзыв после завершённой брони |
| `PATCH /api/reviews/:id` | автор | Изменение отзыва |
| `DELETE /api/reviews/:id` | автор/ADMIN | Удаление отзыва |
| `GET /api/subscriptions/my` | авторизованные | Активный абонемент, история и тарифы `plans` |
| `POST /api/subscriptions` | авторизованные | Оформление абонемента (цена и срок с сервера) |
| `GET /api/subscriptions` | ADMIN | Абонементы пользователей |
| `GET /health`, `GET /ready` | все | Liveness- и readiness-проверки |
| `GET /metrics` | все | Метрики Prometheus |

Пагинация: `page` — целое число от 1 до 10 000, `limit` — от 1 до 100; значения вне диапазона отклоняются с 400 `VALIDATION_ERROR`.

## Тестирование

| Уровень | Инструменты | Команда | Кол-во |
| --- | --- | --- | --- |
| Сервер: unit (цены, даты, безопасность) | Vitest | `pnpm test:server` | 3 файла |
| Сервер: интеграционные (Supertest + PostgreSQL) | Vitest, Supertest | `pnpm test:server` | 7 файлов |
| Клиент: unit (даты, валидация, ошибки) | Vitest | `pnpm test:web` | 3 файла |
| E2E (UI + API в браузере Chromium) | Playwright | `pnpm test:e2e` | 5 файлов |

Всего: **87 серверных тестов**, **32 клиентских теста**, **15 E2E-сценариев**. Серверные интеграционные тесты работают с отдельной базой `sports_venues_test` (создаётся и мигрируется автоматически в `globalSetup`), данные очищаются перед каждым тестом.

E2E-сценарии покрывают: каталог и фильтры, регистрацию и вход, разграничение доступа, полный цикл бронирования (создание → оплата → отмена с возвратом), абонементы (с подтверждением оплаты), выход из аккаунта, CRUD площадки через отдельные страницы формы и завершение брони администратором (только после окончания слота). Для запуска E2E локально нужны установленный браузер (`pnpm exec playwright install chromium`) и запущенные сервер и клиент (Playwright может поднять их сам согласно `playwright.config.ts`).

## Запуск в Docker Compose

`docker-compose.yml` поднимает четыре сервиса:

- `postgres` — PostgreSQL 16 с томом `pgdata` и healthcheck;
- `redis` — Redis 7 с AOF и healthcheck;
- `server` — многоступенчатый образ API (`src/apps/server/Dockerfile`): Prisma migrate deploy при старте, затем Node.js; запуск от непривилегированного пользователя, `dumb-init`, healthcheck `/ready`;
- `web` — многоступенчатый образ клиента (`src/apps/web/Dockerfile`): сборка Vite + PWA и раздача через nginx с проксированием `/api`, `/ws`, `/api-docs`, `/metrics`.

```bash
docker compose up --build -d
docker compose --profile seed run --rm seed   # демо-данные
docker compose ps
docker compose logs -f server
docker compose down -v                        # остановка с удалением томов
```

Переменные окружения можно переопределить в `.env`: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `JWT_SECRET`, `SERVER_PORT`, `WEB_PORT`, `POSTGRES_PORT`, `FORCE_SEED`, `VENUE_TIMEZONE`, `VITE_VENUE_TIMEZONE`.

## Развёртывание в Kubernetes

Манифесты находятся в каталоге [`k8s/`](k8s/) и собираются через Kustomize:

| Ресурс | Назначение |
| --- | --- |
| `Namespace` `sports-venues` | Изолированное пространство имён |
| `ConfigMap` `sports-venues-config` | Несекретные переменные окружения |
| `Secret` `sports-venues-secret` | Пароли БД, `DATABASE_URL`, `JWT_SECRET` |
| `PVC` `postgres-data` | Хранилище PostgreSQL (1 Gi) |
| `Deployment`/`Service` `postgres` | PostgreSQL 16 с PVC и пробами `pg_isready` |
| `Deployment`/`Service` `redis` | Redis 7 |
| `Deployment`/`Service` `server` | 2 реплики API, rolling update, пробы `/health` и `/ready`, аннотации Prometheus |
| `Deployment`/`Service` `web` | 2 реплики nginx + SPA |
| `Ingress` `sports-venues` | Вход на `sports-venues.local` через nginx-ingress |
| `HPA` `server`, `web` | Автомасштабирование по CPU (2–6 и 2–4 реплики) |

```bash
# Сборка образов (те же Dockerfile, что и в Compose)
docker build -f src/apps/server/Dockerfile -t sports-venues-server:local .
docker build -f src/apps/web/Dockerfile -t sports-venues-web:local .

# Для kind/minikube — загрузить локальные образы в кластер
# kind load docker-image sports-venues-server:local sports-venues-web:local
# minikube image load sports-venues-server:local
# minikube image load sports-venues-web:local

# Проверка и применение манифестов
kubectl kustomize k8s/
kubectl apply -k k8s/
kubectl -n sports-venues rollout status deployment/server
kubectl -n sports-venues rollout status deployment/web

# Первичное заполнение демо-данными
kubectl -n sports-venues exec deploy/server -- sh -c "cd /app/src/apps/server && node prisma/seed.mjs"
```

Перед запуском сервера init-контейнеры ждут готовности PostgreSQL и Redis, поэтому миграции применяются без рестартов. Для доступа к интерфейсу добавьте в `hosts` запись `127.0.0.1 sports-venues.local` (при использовании ingress-контроллера) либо выполните `kubectl -n sports-venues port-forward svc/web 8080:80`. Перед реальным развёртыванием замените значения в `Secret`, укажите свой домен в `Ingress` и настройте `imagePullPolicy`/registry.

## Наблюдаемость и оптимизации

- **Структурированные логи** — `pino` + `pino-http`: уровень, сервис, request id, метод, путь, статус, длительность запроса.
- **Метрики Prometheus** (`GET /metrics`, `prom-client`):
  - `http_requests_total{method,route,status}` и `http_request_duration_seconds` (гистограмма);
  - `cache_operations_total{result}`, `bookings_created_total`, `bookings_cancelled_total`, `ws_connections`;
  - стандартные метрики процесса и Node.js с префиксом `sports_venues_` (`collectDefaultMetrics`).
- **Проверки состояния** — `GET /health` (liveness) и `GET /ready` (готовность БД, 503 при недоступности); они подключены к Docker healthcheck, пробам Kubernetes и аннотациям Prometheus.
- **Кэширование** — Redis для каталога площадок и расписаний, при недоступности Redis автоматически используется in-memory кэш; инвалидация при изменении данных.
- **WebSocket** — live-рассылка событий об изменении слотов/броней (`/ws`) через одно общее соединение на вкладку; при нескольких репликах сервера события транслируются между ними через Redis pub/sub (без Redis — локальная доставка), счётчик активных соединений.
- **HTTP-оптимизации** — `compression` (gzip), `helmet`, кэш-заголовки nginx для хешированных ассетов, `immutable` для `/assets/`, `no-cache` для `sw.js`.
- **Устойчивость** — транзакции Prisma, optimistic-блокировка слота, graceful shutdown, `dumb-init` и non-root пользователь в контейнере, ресурсные лимиты и пробы в Kubernetes, HPA.
- **PWA** — precache статики и `NetworkFirst`-кэш только публичных GET-запросов (`/api/venues`, `/api/slots`, `/api/reviews`); личные данные не кэшируются, кэш очищается при выходе из аккаунта; установка приложения и работа при слабой сети.

## CI/CD

Workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) запускается на push в `main`, pull request и вручную и содержит три задания:

1. **`quality`** — `pnpm install`, генерация Prisma Client, ESLint, TypeScript (`typecheck`), серверные и клиентские тесты с сервисным контейнером PostgreSQL, production-сборка сервера и клиента с проверкой артефактов PWA (`sw.js`, `manifest.webmanifest`).
2. **`e2e`** — миграции и seed тестовой БД, установка Chromium, запуск 15 Playwright-сценариев против реального приложения; отчёты сохраняются как артефакт при ошибке.
3. **`docker`** — сборка обоих Docker-образов с кэшированием GitHub Actions, дымовой тест `docker compose up`: ожидание готовности, заполнение демо-данными и проверка входа администратора через nginx.

Успешное выполнение всех трёх заданий подтверждается зелёным статусом workflow в репозитории.

## PWA

Клиент собирается с `vite-plugin-pwa` (режим `generateSW`): генерируются `manifest.webmanifest` и `sw.js`, иконки 192×192 и 512×512, `apple-touch-icon`, favicon. Стратегия кэширования — `NetworkFirst` с таймаутом 3 с и ограничением 50 записей / 5 минут только для публичных GET-запросов `/api/venues`, `/api/slots` и `/api/reviews`; ответы с личными данными не кэшируются, а при выходе из аккаунта кэш очищается. Service worker не перехватывает `/api`, `/api-docs`, `/openapi.json`, `/health`, `/ready` и `/metrics` (`navigateFallbackDenylist`), поэтому Swagger UI корректно открывается и в production-сборке. В production-сборке nginx отдаёт `sw.js` и манифест без долгого кэширования, а хешированные ассеты — с `Cache-Control: immutable`.
