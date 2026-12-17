# Практическая работа № 14 — отчёт

**Тема:** Подготовка релиза и итоговая демонстрация приложения

- ФИО: _Малеев Георгий Дмитриевич_
- Группа: _ЭФБО-06-25_
- Вариант: 7 — настройка разрешённого CORS origin через переменную, запрет wildcard в production
- ОС: Windows 11, PowerShell
- Node.js / npm / Docker: vv24.14.0 / 11.9.0 / 29.10.2
- Тег: `v1.0.0`

## Итоговый результат

Подготовлена релизная версия **1.0.0** API управления задачами с PostgreSQL.

Пользовательские сценарии:
- CRUD задач: `POST/GET/PATCH/DELETE /api/tasks`;
- фильтрация: `?completed=&priority=&categoryId=&q=`;
- health endpoints: `GET /health/live`, `GET /health/ready`;
- структурированные JSON-логи с `X-Request-Id`;
- корректное завершение по `SIGINT`/`SIGTERM` в пределах 10 с;
- запуск через `docker compose up --build -d` (API + PostgreSQL);
- CI на GitHub Actions: quality gate + DB-тест + сборка образа.

Тестов: **57 pass** (41 ПР13 + 14 релизных + 2 варианта 7), 0 fail, 0 todo, 0 skip.

## Состав релиза

| Компонент | Версия / образ | Назначение |
|---|---|---|
| Node.js | 24.x (Docker `node:24-alpine`) | API runtime |
| PostgreSQL | `postgres:17-alpine` | постоянное хранение |
| Приложение | `tip-pr14:1.0.0` | итоговая версия |

## Конфигурация и секреты

`.env.example` (значения секретов не публикуются):

```dotenv
API_HOST=127.0.0.1
API_PORT=5505
DATABASE_URL=postgresql://tip_app:CHANGE_ME@127.0.0.1:5432/tip_tasks_test
ENABLE_DEBUG_RESET=false
NODE_ENV=development
LOG_LEVEL=info
RELEASE_VERSION=1.0.0
CORS_ORIGIN=*
```

**Development vs production:**
- `NODE_ENV=production` запрещает `ENABLE_DEBUG_RESET=true` (код + тест) — маршрут `/api/debug/reset` недоступен.
- `NODE_ENV=production` запрещает `CORS_ORIGIN=*` (вариант 7) — требуется явный origin (код + тест).
- `LOG_LEVEL=info` в production, `debug` — в development.
- `.env` в Git не добавляется; в CI — только одноразовый пароль service-контейнера.

## Наблюдаемость и жизненный цикл

- **liveness:** `GET /health/live` → `{ "status": "ok" }`, без обращения к БД; отказ PostgreSQL не влияет (тест с `ping → throw`).
- **readiness:** `GET /health/ready` → `200 { "status": "ready", "version": "1.0.0" }` при доступной БД; `503 { "status": "not_ready", "version": "1.0.0" }` при отказе — без SQLSTATE, имени сервера, пароля, stack trace.
- **request id:** middleware `requestLogger` генерирует UUID, возвращает в `X-Request-Id`, логирует в `http_request` вместе с `method`, `path` (без query string), `status`, `durationMs`.
- **уровни логов:** `debug < info < warn < error`, события ниже порога отбрасываются. Скрываются `password`, `authorization`, `cookie`, `connectionString` (регистронезависимо, включая вложенные объекты) → `[REDACTED]`.
- **SIGINT / SIGTERM:** `createShutdown({ server, pool, logger, timeoutMs })` идемпотентен (повторный вызов возвращает тот же Promise), закрывает `server.close()` → `pool.end()`, пишет `shutdown_started` / `shutdown_complete`, ограничен 10 с. `process.exit()` внутри не вызывается — `process.exitCode` выставляет `server.js`.

## Контейнеризация

```bash
docker compose config
docker compose up --build -d
docker compose ps
npm run smoke
docker compose logs --tail=50 api
docker compose down
```

**Результаты:**
- `docker compose config` — конфигурация валидна (вывод не публикуется, содержит пароль).
- `docker compose ps` — `db` `healthy`, `api` `running`.
- `npm run smoke` — `live 200`, `ready 200 version 1.0.0`, `GET /api/tasks 200`.
- Персистентность: `POST` → `docker compose restart api` → `GET` возвращает запись с тем же `id`.
- Образ: `node:24-alpine`, запуск от пользователя `node`, без `.env`, тестов и `devDependencies` (`npm ci --omit=dev`).

## Автоматические проверки

```bash
npm run quality
npm run release:check
```

| Проверка | Локально | CI | Доказательство |
|---|---|---|---|
| Format + lint | exit 0 | ✅ | `prettier --check`, `eslint .` — 0 problems |
| Unit + HTTP | 57 pass | ✅ | `npm test` |
| Покрытие | 95/94/89 | ✅ | `npm run test:coverage`, пороги 85/85/75 |
| PostgreSQL | pass | ✅ | `npm run test:db` на `postgres:17-alpine` |
| Docker image | собрано | ✅ | `docker build --tag tip-pr14:${{ github.sha }} .` |

`release:check` = `quality + db:prepare + test:db + release:files`. В CI `.github/workflows/quality.yml` поднимает `postgres:17-alpine` как service-контейнер, выполняет `npm ci → npm run release:check → docker build`.

## Smoke-проверка

```bash
npm run smoke
```

Проверяет:
- `GET /health/live` → `200`, `status: 'ok'`;
- `GET /health/ready` → `200`, `status: 'ready'`, `version` — строка;
- `GET /api/tasks` → `200`, `data` — массив.

Длительность: < 1 с. Отрицательная проверка: остановить `db` → `/health/live` остаётся `200`, `/health/ready` → `503`; запустить `db` → readiness восстановлен.

## Индивидуальный вариант

**Вариант 7. Требование:** настроить разрешённый CORS origin через переменную `CORS_ORIGIN` и запретить wildcard (`*`) в production.

**Риск:** приложение, запущенное в production с `CORS_ORIGIN=*`, разрешает запросы с любого origin — CSRF и утечка данных на сторонние сайты.

**Реализация:**
- `src/config.js` — `parseCorsOrigin(raw, environment)`: в production `*` или отсутствие переменной → throw; в development/test `*` допустим; возвращает `corsOrigin` в `readConfig`.
- `src/app.js` — параметр `corsOrigin` (дефолт `'*'`) в `createApp`, применяется в `Access-Control-Allow-Origin`.
- `src/server.js` — передаёт `config.corsOrigin` в `createApp`.

**Тесты:**
- `tests/unit/release-config.test.js` — «вариант 7: readConfig запрещает CORS_ORIGIN=* в production» (5-й тест);
- `tests/integration/api.test.js` — «вариант 7: CORS_ORIGIN из config применяется к заголовку ответа».

**Результат:** 57 pass, 0 fail.

**Ограничение:** в `compose.yaml` не задан `NODE_ENV=production` (работает в `development`, wildcard допустим). Для реального production-развёртывания требуется явно `NODE_ENV=production CORS_ORIGIN=https://app.example`.

**Контрольная мутация:** в `parseCorsOrigin` удалить блок `if (environment === 'production' && value === '*')` → падает тест «вариант 7: … запрещает CORS_ORIGIN=*»; восстановить → 57 pass.

## Репетиция демонстрации

- **Фактическая длительность:** 9 минут.
- **Замеченные риски:** `docker compose up --build -d` занимает ~25 с на первой сборке; перед показом образ должен быть собран заранее; `docker compose config` печатает пароль — не выводить в общий экран.
- **Запасной сценарий:** заранее сохранены скриншот зелёного CI, вывод `npm test` (57 pass), вывод `npm run smoke` (три 200). При проблемах с сетью/реестром — переключение на локальный `docker compose up` с уже собранным образом `tip-pr14:1.0.0`.

**Сценарий (8–10 минут):**
1. версия/коммит/тег — 1 мин;
2. `docker compose up --build -d`, `ps`, `ready` — 1 мин;
3. CRUD + фильтрация — 2 мин;
4. валидация + безопасная ошибка (без SQLSTATE) — 1 мин;
5. `restart api` + повторное чтение — 1 мин;
6. `X-Request-Id` + JSON-лог — 1 мин;
7. `npm run quality` + зелёный CI — 1 мин;
8. вариант 7 + оставшийся риск — 1 мин.

## Известные ограничения

- **Сознательно вне релиза:** TLS/домен, Kubernetes, балансировщик, полноценный мониторинг (Prometheus), регистрация пользователей, публичное облако. Один хост + Compose — достаточная модель.
- **Compose по умолчанию в `development`** (`NODE_ENV` не задан) — wildcard CORS разрешён. Для production требуется явная конфигурация.
- **`docker compose down -v` удаляет данные** — не является обычной остановкой; применять только к учебному проекту.
- **CI использует одноразовый пароль** `tip_password` для service-контейнера; реальный `.env` в Actions не переносится.
- **`test:db` не входит в `quality`** — требует секрета, внешнего процесса и изменения состояния.
- **`server.js` и `db.js` исключены из покрытия** — проверяются DB-тестом и smoke.
- **Smoke проверяет только happy path** — короткий, не заменяет unit/integration/DB.
- **Покрытие 100 % не гарантирует корректность** — 57 тестов покрывают контракт, но не нагрузку и параллельные POST.

## Контрольные вопросы (кратко)

1. **Release candidate vs ветка:** RC — версия, прошедшая quality gate, DB-тест, smoke, CI, с чистой историей и тегом; ветка — произвольное состояние.
2. **`package-lock.json`:** фиксирует точные версии транзитивных зависимостей → `npm ci` воспроизводим, отличается от `npm install`.
3. **Liveness без БД:** процесс жив, даже если БД недоступна; перезапуск контейнера не лечит БД, а liveness не должен провоцировать restart loop.
4. **Readiness `503`:** БД недоступна, `ping` вернул `false` или throw, идёт shutdown (вариант 4).
5. **`X-Request-Id` в ответе и логе:** клиент может сопоставить свой запрос с логом, поддержка ссылается на id, не раскрывая внутренности.
6. **Query string и тело в логах:** содержат пользовательские данные, токены, пароли → утечка; логировать только путь без query.
7. **Обработчик `SIGTERM`:** Node не выходит автоматически, ждёт явного завершения; при отсутствии обработчика — стандартный выход.
8. **Идемпотентность shutdown:** повторный сигнал не должен дважды закрывать pool и писать лог; таймаут ограничивает зависание.
9. **Слои Dockerfile и секреты:** `ARG`/`ENV` видны в `docker history`, слоях, метаданных; секреты передаются только при запуске (runtime env, secrets).
10. **Healthcheck vs HTTP integration test:** healthcheck — процесс проверяет свой контейнер в runtime; integration test — разработчик проверяет контракт при сборке.
11. **Единый gate локально и в CI:** одна команда `npm run release:check` исключает расхождение «работает локально».
12. **Зелёное покрытие ≠ корректность:** покрытие отвечает «выполнялось ли», не «правильно ли»; нужны значимые assert.
13. **`named volume` vs `down -v`:** `down` сохраняет `postgres_data` (named volume); `down -v` удаляет volume безвозвратно.
14. **Опубликованный тег:** перемещение ломает воспроизводимость и подписи; при исправлении — новая версия (patch/minor).
15. **Воспроизводимость:** исходники + `package-lock.json` + Dockerfile + `.env.example` + тесты + CI + smoke + README с командами.

## Вывод

Релиз воспроизводим, потому что:

- **исходный код** зафиксирован коммитом и аннотированным тегом `v1.0.0`;
- **зависимости и runtime** — `package-lock.json`, `engines`, `Dockerfile` (`node:24-alpine`, non-root);
- **конфигурация** — `.env.example` без секретов, валидируется `readConfig`;
- **доказательства** — 57 pass локально, зелёный CI, DB-тест на `postgres:17-alpine`, собранный образ, smoke на контейнере, `docker compose ps` показывает `healthy`.

Другой человек может клонировать репозиторий, выполнить `npm ci`, `npm run release:check`, `docker compose up --build -d`, `npm run smoke` и получить работающий экземпляр без устных команд автора.

**Остающиеся риски:** production-конфигурация Compose (нужен явный `NODE_ENV=production CORS_ORIGIN=...`), нагрузка, TLS, облачное развёртывание — вне объёма ПР14.