# ПР10 — Отчёт

**Малеев Георгий Дмитриевич** · группа _ЭФБО-06-25_ · **вариант 7** · клиент `practice-08` · сервер `practice-10`

## 1. Результат

POST создаёт задачу (201 + `Location`, серверные `id`/`completed:false`), PATCH частично обновляет (200), DELETE удаляет (204 без тела). Валидация атомарна, `nextId` не уменьшается, клиент ПР8 работает с API ПР10. Хранение — в памяти процесса.

## 2. Запуск

| Терминал | Папка | Команда |
|---|---|---|
| 1 | `practice-10` | `npm start` → `127.0.0.1:5505/api` |
| 2 | `practice-08` | `npm run dev` → `127.0.0.1:5173/` |

Node _версия_, npm _версия_, Express 5.1.0. В `practice-08/.env`: `VITE_API_URL=http://127.0.0.1:5505/api` (Vite перезапущен). Изменения клиента: _нет / перечислить_.

## 3. Контракт

- `POST /api/tasks` → 201, `Location: /api/tasks/35`, `{data:{id,title,completed:false,priority,categoryId}}`
- `PATCH /api/tasks/:id` → 200, `{data:updatedTask}`, только переданные поля
- `DELETE /api/tasks/:id` → 204 без тела; повторно → 404

| Ошибка | Статус | Код |
|---|---:|---|
| Поля / типы | 400 | `VALIDATION_ERROR` |
| Битый/пустой JSON | 400 | `INVALID_JSON` |
| Неверный `id` | 400 | `INVALID_ID` |
| Нет записи | 404 | `TASK_NOT_FOUND` |
| Тело >16 КиБ | 413 | `PAYLOAD_TOO_LARGE` |
| Нет `application/json` | 415 | `UNSUPPORTED_MEDIA_TYPE` |

Порядок PATCH: `id` → `requireTask` → `jsonBody` → валидация → `updateTask` (повторная проверка `null` — гонка с DELETE).

## 4. Реализация

**`validateTaskInput`** — тело-объект; один проход по ключам (`id`/`completed` в POST → запрет, остальные неизвестные → `details`); все ошибки в `Object.create(null)` (защита от `__proto__`), затем `ApiError(400,'VALIDATION_ERROR')`. `completed` через `typeof === 'boolean'` (не truthy — не терять `false`). Пустой PATCH → `details.body`. Возвращает новый объект только из разрешённых полей.

**`store`** — `nextId = max(ids)+1 = 35`. `createTask`: `id = nextId`, `nextId += 1`, `completed:false`. `updateTask`: только поля с `Object.hasOwn`, `id` сохраняется, копия или `null`. `deleteTask`: `splice`, `nextId` не уменьшается.

**`write-routes`** — POST: `categoryIds` из `listCategories()`, 201+`Location`+`{data}`. PATCH: `partial:true`, `null` → 404. DELETE: 204 `.end()` без JSON.

## 5. F5 vs перезапуск

- **F5** — данные в памяти процесса живы, клиент делает `GET /api/tasks` заново.
- **Перезапуск API** — `reset()` возвращает 12 seed-задач, `nextId = 35`.
- **`POST /api/debug/reset`** — то же без остановки процесса.

## 6. Вариант 7

Фильтр `q=провер` → 2 задачи (id 7, 16).

| Шаг | Ожидание | Факт |
|---|---|---|
| Reset + `q=провер` | 2 карточки | _заполнить_ |
| Создать «ПРОВЕРИТЬ собственный API» (`high`, cat 2) | 201, `Location: /api/tasks/35`, 3 карточки | _заполнить_ |
| PATCH `{"title":"Готово"}` | 200; `?q=провер` → 2; `GET /api/tasks/35` = «Готово» | _заполнить_ |

**Негатив** (`bad.json` = `{"title":"  ","priority":"urgent","categoryId":999,"id":99,"completed":true}`):

    curl.exe -i -X POST "http://127.0.0.1:5505/api/tasks" ^
      -H "Content-Type: application/json" --data-binary "@bad.json"

Ожид.: 400 `VALIDATION_ERROR`, `details` — `title/priority/categoryId/id/completed`; число задач не изменилось, `nextId` не израсходован. **Факт:** _заполнить_.

Доп.: пустой PATCH → 400; `/tasks/4abc` → 400 `INVALID_ID` (id раньше тела); `DELETE /999` → 404; без `Content-Type` → 415; битый JSON → 400; PATCH `{"completed":false}` возвращает задачу в работу.

## 7. Проверки

| Команда | Факт |
|---|---|
| `npm run check:read` | _запуск_ |
| `npm run check:write` | _запуск_ |
| `npm run check:integration` | _запуск_ |
| `npm test` (ожид. `pass 174, fail 0`) | _запуск_ |

Сборка `practice-08`: `npm run build` + `npm run preview` → _результат_; CRUD в preview на `4173/` — _результат_. Ручной протокол §8.3 — _все 15 OK / отклонения_.

## 8. Дефект, вывод

**Дефект:** _заполнить (например, пустой PATCH и тело-примитив проходили в хранилище; теперь → 400, хранилище не меняется)_.

**Вывод.** CRUD по контракту §4, валидация атомарна, `id` не уменьшается, PATCH частичный. Память процесса: F5 сохраняет, перезапуск сбрасывает. _Дополнить итогом `npm test` и ручного протокола_.

## 9. Контрольные вопросы (кратко)

1. Форма не защищает сервер — запрос может прийти из curl/DevTools.
2. PATCH — только переданные поля; PUT заменил бы запись целиком.
3. `Object.hasOwn(value,'completed')` — `if (value.completed)` пропустит `false`.
4. В query всё строка; в JSON тип значим — `"2"` ≠ `2`.
5. После вставки; длина массива ломается при удалении (id повторится).
6. F5 — данные живы; перезапуск API → seed, `nextId=35`.
7. 201 = «создан»; `Location` — URI ресурса без парсинга тела.
8. 204 = «нет содержимого»; тело ломает парсеры.
9. `INVALID_JSON` — сбой парсера; `VALIDATION_ERROR` — поля нет.
10. Собрать все ошибки до применения; хранилище трогаем после успеха.
11. `{...task, ...req.body}` даст клиенту перезаписать `id`/чужие поля.
12. CORS — политика браузера, curl её игнорирует, авторизации нет.
13. Между `requireTask` и `updateTask` запись могли удалить → `null` → 404.
14. POST уже выполнен; ошибка GET — лишь список не обновился; повтор = дубликат.
15. Тесты — контракт HTTP; браузер — форма, черновик, `details`, CORS, гонки UI.

## 10. Файлы

| Файл | Что сделано |
|---|---|
| `src/task-validation.js` | `validateTaskInput` |
| `src/store.js` | `createTask/updateTask/deleteTask` |
| `src/write-routes.js` | POST/PATCH/DELETE |
| `practice-08/.env` | `VITE_API_URL` |

Коммиты: сервер `_хеш_`, клиент `_хеш_`. Не коммитятся: `node_modules`, `.env`, `dist`.