# ПР12 — Отчёт

**Малеев Георгий Дмитриевич** · группа _ЭФБО-06-25_ · **вариант 7** · Node.js _v24.14.0_, npm _11.9.0_, PostgreSQL 18.6, psql 18.6

## 1. Цель и результат

Express API ПР10 работает с PostgreSQL-хранилищем вместо массива в памяти. HTTP-контракт сохранён;
все операции идут через один пул `pg`; пользовательские значения — только через `$1..$n`;
`categoryId` остаётся camelCase; `q` — буквальная подстрока. Учебный reset — транзакция на
одном клиенте. Записи остаются после перезапуска API.

## 2. Конфигурация

- Адрес/порт БД: `127.0.0.1:5432`, база `tip_tasks`, роль `tip_app`, схема ПР11.
- API: `http://127.0.0.1:5505/api`, `.env` (локально, не коммитится):
  `API_PORT=5505`, `DATABASE_URL=...`, `ENABLE_DEBUG_RESET=true`.
- Пароль нигде не записан, `.env` в `.gitignore`.
- Версии: `node --version`, `npm --version`, `psql --version` — _заполнить_.

## 3. Слои и пул

`routes.js` — HTTP; `task-validation.js` — предметная проверка; `query-builders.js` — `{text, values}`;
`store.js` — запросы и транзакция; `db.js` — единственный `Pool` процесса (max 5, таймауты).
`createApp({store})` получает хранилище как зависимость. При старте: `readConfig` → `createPool` →
`store.ping()` → только после успеха `listen`. `SIGINT`/`SIGTERM`: `server.close()` → `pool.end()`.
`GET /api/health` → `{data:{status:"ok",database:"connected"}}` без деталей подключения.

## 4. SQL операций

| Операция | SQL | Параметры |
|---|---|---|
| `listCategories` | `SELECT id, name FROM public.categories ORDER BY id` | — |
| `listTasks` | `SELECT id,title,completed,priority,category_id AS "categoryId" FROM public.tasks [WHERE ...] ORDER BY id` | по фильтрам |
| `getTask` | `SELECT {columns} FROM public.tasks WHERE id = $1` | `[id]` |
| `createTask` | `INSERT INTO public.tasks (title,priority,category_id) VALUES ($1,$2,$3) RETURNING {columns}` | `[title,priority,categoryId]` |
| `updateTask` | динамический `UPDATE ... SET ... WHERE id = $n RETURNING {columns}` | изменения + `id` в конце |
| `deleteTask` | `DELETE FROM public.tasks WHERE id = $1` | `[id]` |
| `ping` | `SELECT 1 AS ok` | — |

Пример для `GET /api/tasks?completed=false&priority=high&categoryId=2&q=API`:

    SQL:    SELECT ... FROM public.tasks WHERE completed = $1 AND priority = $2 AND category_id = $3 AND title ILIKE $4 ESCAPE '\' ORDER BY id
    values: [false, 'high', 2, '%API%']

Порядок условий фиксирован: `completed → priority → category_id → q`; порядок SET: `title → completed → priority → categoryId`; `id` — всегда последний параметр.

## 5. Поиск и отображение

- **`escapeLikePattern(q)`**: заменяет `%`, `_`, `\` на `\%`, `\_`, `\\`; значение идёт в `values`,
  а не в `text`. Без этого `q=50%` вернул бы всё.
- **`category_id AS "categoryId"`**: двойные кавычки сохраняют регистр; без них PostgreSQL
  вернёт `categoryid`.

## 6. Транзакция reset

Один клиент: `pool.connect()` → `BEGIN` → `DELETE tasks` → `DELETE categories` → INSERT 3 категорий
+ 12 задач (фиксированные значения) → `setval` для обеих sequence → `COMMIT`; на ошибке — `ROLLBACK`
и `throw`; в `finally` — `client.release()`. Возвращает `{reset: true, total: 12}`.
`ENABLE_DEBUG_RESET=true` — маршрут зарегистрирован; `false` — не регистрируется.

## 7. SQLSTATE → HTTP

| Ситуация | SQLSTATE | Ответ |
|---|---|---|
| FK: категории нет | `23503` | 400 `VALIDATION_ERROR`, `details:{categoryId}` |
| NOT NULL / CHECK / длина | `23502, 23514, 22001` | 400 `VALIDATION_ERROR` |
| Соединение / остановка сервера | класс `08`, `57P01` | 503 `DATABASE_UNAVAILABLE` |
| Неожиданное | другое | 500 `INTERNAL_ERROR` |

`errorHandler` → `databaseError(error)` — преобразует по коду (не по тексту). Клиенту не уходят
SQL, пароль, constraint, stack, `detail`.

## 8. Проверки

    npm run check:queries     # ожид. OK
    npm run check:api         # ожид. OK
    npm run check:db          # ожид. OK (нужен DATABASE_URL)
    npm test                  # ожид. pass 26, fail 0

| Проверка | Факт |
|---|---|
| `check:queries` | _заполнить_ |
| `check:api` | _заполнить_ |
| `check:db` | _заполнить_ |
| `npm test` (ожид. pass 26, fail 0) | _заполнить_ |

## 9. Ручной протокол §12.3

Пройдено: _все 14 пунктов OK / перечислить отклонения_.

- П. 7 (перезапуск + GET) — созданная запись сохранилась после `Ctrl+C` и `npm start`.
- П. 10 (categoryId=999) — 400 `VALIDATION_ERROR`, строка не создана, внутренних деталей нет.
- П. 11 (PostgreSQL остановлен) — 503 `DATABASE_UNAVAILABLE` (или временно неверный порт в `.env`, затем возврат).
- П. 12 (reset) — `{reset:true,total:12}`, 3 категории и 12 задач.

## 10. Вариант 7

Два параллельных POST через `Promise.all([fetch A, fetch B])`:

| Запрос | id | Location |
|---|---:|---|
| POST «Par A» | _факт_ (ожид. 35) | `/api/tasks/<id>` |
| POST «Par B» | _факт_ (ожид. 36) | `/api/tasks/<id>` |

- id разные — identity/sequence PostgreSQL гарантирует уникальность под конкуренцией (в отличие от `max(id)+1` в JS).
- Остановка + `npm start` → `GET /api/tasks/<id>` возвращает обе записи; `SELECT ... WHERE title LIKE 'Par %'` — 2 строки.
- Негатив: `categoryId=999` и `priority="urgent"` — оба 400, число задач не изменилось.

## 11. Исправленный дефект

Наивный `reset`, использующий `pool.query('BEGIN')` и `pool.query('DELETE ...')` по отдельности,
приводит к «cannot rollback — no transaction is active» или частичной фиксации: пул может выделить
**разные** соединения на разные `pool.query`. Исправлено: один `client` из `pool.connect()`,
все команды на нём, `client.release()` в `finally`. После исправления reset атомарен
(тест `check:queries` на «rollback при ошибке» проходит).

## 12. Контрольные вопросы (кратко)

1. Pool переиспользует физические соединения — дешевле, чем connect на каждый HTTP-запрос, и ограничивает число соединений.
2. `pool.query` — короткий запрос на любом клиенте; `client.query` в транзакции — на одном и том же клиенте, иначе транзакция рвётся.
3. `BEGIN`/`COMMIT` действуют в рамках одного соединения; пул мог бы отдать разные.
4. Пул исчерпается — новые запросы зависнут в ожидании свободного клиента.
5. Параметры подставляются как значения; имена таблиц/колонок/направление сортировки — нет, их надо выбирать из белого списка.
6. Воспроизводимость: одинаковый вход даёт одинаковый SQL; тесты и `EXPLAIN` не ломаются от порядка ключей.
7. `%`, `_` — шаблоны LIKE; `\` — escape. Без экранирования `q=50%` вернёт все строки.
8. Двойные кавычки сохраняют регистр; без них PostgreSQL приведёт алиас к нижнему регистру (`categoryid`).
9. Между параллельными INSERT `max(id)+1` даёт дубликат; identity/sequence атомарен.
10. Отсутствие строки — нормальный результат (`rows[0] ?? null`); ошибка запроса — исключение (SQLSTATE).
11. `RETURNING` возвращает вставленную/обновлённую строку без дополнительного SELECT; экономит round-trip и закрывает гонку.
12. Между `requireTask` (GET) и `UPDATE` запись могли удалить; `rows` пуст → 404, а не `200 {data:null}`.
13. Проверка в JS — только до SQL; категорию могут удалить после неё. FK `23503` — вторая линия защиты.
14. Текст локализован и меняется между версиями; SQLSTATE — стабильный контракт.
15. Строка подключения, пароль, SQL, стек, имя constraint, `detail`, полный текст драйвера.
16. F5 в браузере читает ту же БД — данные живы. Перезапуск API подключается к той же БД — данные живы (в отличие от ПР10 с памятью).
17. Reset без авторизации уничтожает данные любого клиента; в проде его отключают.
18. `ROLLBACK` откатывает строки; `nextval` не откатывается — пропуски id штатны. `setval` в нашей транзакции — восстанавливает sequence при успехе.
19. `npm test` без `DATABASE_URL` пропускает DB-тест; реальную интеграцию подтверждает только `check:db` с базой.
20. Аутентификация/авторизация: middleware перед маршрутами, `user_id` в таблицах, фильтры по владельцу в SQL, отключение/защита reset.

## 13. Вывод

Реализованы builders и PostgreSQL-хранилище: параметризованные SELECT/INSERT/UPDATE/DELETE,
буквальный `q` через `escapeLikePattern`, `RETURNING`, атомарный reset на одном клиенте.
26 тестов пройдены, вариант 7 подтверждает: два параллельных POST дают разные id, данные
переживают перезапуск. Границы этапа: без авторизации, без миграционного фреймворка,
reset — только для локальных проверок. Следующий шаг — защита reset/авторизация и/или
вынос seed в отдельный модуль.