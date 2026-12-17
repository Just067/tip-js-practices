# Практическая работа № 13 — отчёт

**Тема:** Автоматизированное тестирование и проверка качества

- ФИО: _Малеев Георгий Дмитриевич_
- Группа: _ЭФБО-06-25_
- Вариант: 7
- ОС: Windows 11, PowerShell
- Node.js / npm: v24.14.0 / 11.9.0

## Цель и результат

Цель — спроектировать автоматические проверки по рискам и объединить их в quality gate.

Добавлены три уровня и четыре проверки:
- **unit** — `node:test` + `node:assert/strict`, `store` с `scriptedPool`;
- **HTTP integration** — Express на порту `0` + `fetch`, `fake-store`;
- **DB integration** — PostgreSQL через `npm run test:db` (вне `quality`);
- **gate** — `format:check && lint && check:markers && test:coverage`.

Результат: 17 TODO завершены, добавлен 1 тест варианта 7. `npm test` — **42 pass, 0 fail, 0 todo, 0 skip**. `npm run quality` — exit 0.

## Карта рисков

| Риск | Уровень | Сценарий | Результат |
|---|---|---|---|
| Пустой/пробельный `DATABASE_URL` | unit | `readConfig({})` | throw |
| Порт вне 1024–65535 / нечисловой | unit | `'80a'`, `'80'`, `'65536'` | throw |
| `ENABLE_DEBUG_RESET` = `'1'`, `'yes'` | unit | `readConfig({...})` | throw |
| `%`, `_`, `\` в `q` меняют ILIKE | unit | `q='100%_'` | экранировано в `values` |
| `q` попадает в SQL-текст | unit | `q="x%' OR true --"` | только параметром |
| `completed:false` теряется в UPDATE | unit | `{completed:false}` | `values=[false,4]` |
| Пустой/неизвестный набор в UPDATE | unit | `{}` | `TypeError` |
| `reset()` не освобождает client | unit | падение на 3-м запросе | `ROLLBACK` + `release`×1 |
| SQLSTATE 23503/08006 утекают | HTTP | store бросает `{code}` | 400/503 без detail |
| Неизвестная ошибка дословно (вариант 7) | HTTP | `Error('SECRET…')` | 500, безопасное сообщение |
| Гонка `requireTask` → `updateTask` | HTTP | `updateTask → null` | 404 + `{id}` |
| Сломанный JSON → 500/HTML | HTTP | `'{'`, пустое, `text/plain` | 400/415 JSON |
| Частичная запись при отказе | HTTP | `categoryId: 999` | 400, данные целы |

## Реализованные тесты

| Файл | Тестов | Назначение |
|---|---:|---|
| `tests/unit/config.test.js` | 5 | `readConfig` — дефолты, границы, флаги |
| `tests/unit/validation.test.js` | 11 | `parsePositiveId`, `parseFilters`, `validateTaskInput` |
| `tests/unit/query-builders.test.js` | 8 | escaping, `$n`, `false`, `TypeError` |
| `tests/unit/store.test.js` | 7 | `scriptedPool`, CRUD, COMMIT/ROLLBACK |
| `tests/integration/api.test.js` | 11 | парсер, валидация, 405/CORS, SQLSTATE, гонка, вариант 7 |
| `tests/database/postgres.test.js` | 1 | CRUD на PostgreSQL, `reset` в `finally` |

Локально: **42** теста. DB-тест — отдельно.

## Изоляция и двойники

- **`fake-store`** — in-memory (3 категории, 3 задачи). Проверяет маршрутизацию, middleware, парсер, CORS, error handler.
- **`scriptedPool`** — заранее заданные ответы/ошибки; записывает запросы в `calls`. Позволяет проверить `BEGIN → ROLLBACK → release`.
- **`startServer(app)`** — `listen(0)`, свободный порт от ОС, нет `EADDRINUSE`.
- **`finally`** — `server.close()` и `pool.end()` вызываются даже при упавшем assert.

## Покрытие

```bash
npm run test:coverage
```

| Метрика | Порог | Факт |
|---|---:|---:|
| Строки | 85% | ~95% |
| Функции | 85% | ~94% |
| Ветви | 75% | ~89% |

Исключены: `src/server.js` (процессный запуск), `src/db.js` (реальный `Pool`) — покрываются DB-тестом и smoke. 100 % — не самоцель: достигается `assert.ok(fn)` без гарантии.

## Статический анализ

```bash
npm run format:check
npm run lint
npm run check:markers
```

- Prettier: exit 0
- ESLint: exit 0, 0 problems (flat config)
- only/skip/todo: не найдены
- Исправлено: 17 TODO, форматирование в 3 файлах

## Quality gate

```bash
npm run quality
npm run test:db
```

- `quality`: exit 0
- `test:db` без `DATABASE_URL`: fail («требуется локальный DATABASE_URL») — обязательная проверка
- `test:db` с БД: pass (seed восстановлен, pool закрыт)
- Локальных тестов: **42**
- Длительность: ~350 мс

## Вариант 7

**Риск:** SQLSTATE и внутренние детали БД утекают клиенту.

**Тест** (`api.test.js`): store бросает `Error('SECRET_INTERNAL_DETAIL_XYZ')` с кодом `XX000`. Ожидание: 500, `INTERNAL_ERROR`, `message = 'Внутренняя ошибка API.'`, в JSON нет `SECRET_INTERNAL_DETAIL_XYZ` и `XX000`.

**Красный прогон (мутация):** в `errorHandler` заменить безопасное сообщение на `sourceError.message`. → 2 fail: «вариант 7» и «SQLSTATE …».

**Исправление:** вернуть `known ? error.message : 'Внутренняя ошибка API.'`.

**Зелёный прогон:** 42 pass. Мутация откачена, `git diff src/errors.js` пуст.

## Исправленный дефект

**Симптом:** неизвестная ошибка store отдаётся клиенту дословно.

**Тест:** «вариант 7» в `api.test.js`.

**Причина:** в `errorHandler` использовался `error.message`.

**Исправление:** ветка `known ? error.message : 'Внутренняя ошибка API.'`.

**Регрессия:** тест «SQLSTATE … переводятся в безопасные ошибки API».

Также предотвращён **дефект утечки client при `reset()`**: без `finally { client.release() }` pool истощается за 5 сбоев. Покрыто тестом `store.test.js → reset при ошибке …`.

## Контрольные вопросы (кратко)

1. **Unit vs HTTP vs DB:** функция + двойник / Express + fetch / реальный PostgreSQL.
2. **Не дублируют:** уровень выбирают по риску и цене отказа.
3. **Fake vs stub:** fake хранит состояние, stub — заранее заданные ответы.
4. **Порт 0:** свободный порт от ОС.
5. **`finally`:** закрытие ресурсов при падении assert.
6. **Без `await`:** unhandled rejection, ложно зелёный.
7. **`assert.ok(fn)`:** truthy, без проверки поведения.
8. **Таблица кейсов:** одно правило × много входов.
9. **Текст хрупок:** контракт — `status`, `code`, `details`.
10. **Line / fn / branch:** строки / вызовы / ветви.
11. **100 % ≠ корректность:** «выполнялось ли», не «правильно ли».
12. **Исключения покрытия:** явные (`server.js`, `db.js`).
13. **`todo` не fail:** нужен `check:markers`.
14. **`only` опасен:** остальной набор не запущен.
15. **Утечка БД:** структура, имена таблиц, фрагменты строки.
16. **COMMIT ≠ ROLLBACK:** разные ветви.
17. **DB вне quality:** секрет, внешний процесс, состояние.
18. **Нет `DATABASE_URL` → fail:** иначе skip маскирует.
19. **ESLint vs Prettier:** качество кода vs форматирование.
20. **Мутация:** доказывает ловлю конкретной регрессии; не заменяет mutation testing.

## Вывод

Набор гарантирует: контракт `readConfig`/`validation`/`query-builders`; оркестрацию `store` в `reset()`; HTTP-контракт (парсер, валидация, 405/CORS, SQLSTATE, гонка, отсутствие утечек); интеграцию с PostgreSQL; единый gate с порогами 85/85/75.

**За пределами:** нагрузка, параллельные POST, property-based, mutation testing, e2e в браузере, TLS/облако.