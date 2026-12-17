import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { createFakeStore } from '../support/fake-store.js';
import { request, startServer } from '../support/http.js';

async function withApi(options, run) {
  const running = await startServer(createApp(options));
  try {
    await run(running.origin);
  } finally {
    await running.close();
  }
}

function json(value, method = 'POST') {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  };
}

test('health подтверждает БД и не раскрывает Express', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const { response, body } = await request(origin, '/api/health');
    assert.equal(response.status, 200);
    assert.deepEqual(body, { data: { status: 'ok', database: 'connected' } });
    assert.equal(response.headers.get('x-powered-by'), null);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  });
});

test('GET списка применяет четыре фильтра', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const answer = await request(
      origin,
      '/api/tasks?completed=false&priority=high&categoryId=2&q=%D0%BC%D0%BE%D0%B4%D0%B5%D0%BB%D1%8C',
    );
    assert.equal(answer.response.status, 200);
    assert.deepEqual(
      answer.body.data.map((task) => task.id),
      [4],
    );
    assert.equal(answer.body.meta.total, 1);
  });
});

test('GET по id различает неверный, отсутствующий и существующий id', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    assert.equal((await request(origin, '/api/tasks/0')).response.status, 400);
    assert.equal((await request(origin, '/api/tasks/999')).response.status, 404);
    const found = await request(origin, '/api/tasks/4');
    assert.equal(found.response.status, 200);
    assert.equal(found.body.data.title, 'Подготовить модель задач');
  });
});

test('POST → PATCH → DELETE сохраняет контракт', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const created = await request(
      origin,
      '/api/tasks',
      json({ title: '  Проверить тесты  ', priority: 'high', categoryId: 2 }),
    );
    assert.equal(created.response.status, 201);
    assert.equal(created.body.data.title, 'Проверить тесты');
    assert.equal(created.response.headers.get('location'), `/api/tasks/${created.body.data.id}`);

    const updated = await request(
      origin,
      `/api/tasks/${created.body.data.id}`,
      json({ completed: true }, 'PATCH'),
    );
    assert.equal(updated.response.status, 200);
    assert.equal(updated.body.data.completed, true);
    assert.equal(updated.body.data.title, 'Проверить тесты');

    const deleted = await request(origin, `/api/tasks/${created.body.data.id}`, {
      method: 'DELETE',
    });
    assert.equal(deleted.response.status, 204);
    assert.equal(deleted.body, null);
  });
});

test('debug reset доступен только при явном включении', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    assert.equal(
      (await request(origin, '/api/debug/reset', { method: 'POST' })).response.status,
      404,
    );
  });
  await withApi({ store: createFakeStore(), enableDebugReset: true }, async (origin) => {
    const answer = await request(origin, '/api/debug/reset', { method: 'POST' });
    assert.equal(answer.response.status, 200);
    assert.deepEqual(answer.body, { data: { reset: true, total: 3 } });
  });
});

test('POST отклоняет неверный media type, пустой и сломанный JSON', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    // неверный media type
    let { response, body } = await request(origin, '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: '{"title":"x"}',
    });
    assert.equal(response.status, 415);
    assert.equal(body.error.code, 'UNSUPPORTED_MEDIA_TYPE');

    // пустое тело
    ({ response, body } = await request(origin, '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '',
    }));
    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_JSON');

    // сломанный JSON
    ({ response, body } = await request(origin, '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"title":',
    }));
    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_JSON');
  });
});

test('валидация отклоняет неизвестное поле и несуществующую категорию без изменения данных', async () => {
  const store = createFakeStore();
  const before = await store.listTasks();

  await withApi({ store }, async (origin) => {
    let { response, body } = await request(
      origin,
      '/api/tasks',
      json({ title: 'X', priority: 'low', categoryId: 1, extra: 1 }),
    );
    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.ok(body.error.details.extra);

    ({ response, body } = await request(
      origin,
      '/api/tasks',
      json({ title: 'Y', priority: 'low', categoryId: 999 }),
    ));
    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.equal(body.error.details.categoryId, 'Категория не найдена.');
  });

  assert.deepEqual(await store.listTasks(), before, 'данные не должны меняться при отказе');
});

test('405 содержит Allow, а OPTIONS возвращает CORS-заголовки', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const put = await request(origin, '/api/tasks', { method: 'PUT' });
    assert.equal(put.response.status, 405);
    const allow = put.response.headers.get('allow') ?? '';
    for (const method of ['GET', 'HEAD', 'POST', 'OPTIONS']) {
      assert.ok(allow.includes(method), `Allow не содержит ${method}: "${allow}"`);
    }

    const options = await request(origin, '/api/tasks', { method: 'OPTIONS' });
    assert.equal(options.response.status, 204);
    assert.equal(options.response.headers.get('access-control-allow-origin'), '*');
    assert.match(options.response.headers.get('access-control-allow-methods') ?? '', /GET/);
    assert.match(
      options.response.headers.get('access-control-allow-headers') ?? '',
      /Content-Type/i,
    );
    assert.equal(options.response.headers.get('cache-control'), 'no-store');
    assert.equal(options.response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(options.body, null);
  });
});

test('SQLSTATE внешнего ключа и соединения переводятся в безопасные ошибки API', async () => {
  // 23503 → 400 VALIDATION_ERROR без утечки SQLSTATE и detail
  {
    const store = createFakeStore();
    // категория 1 валидна при валидации, но createTask бросает 23503
    store.listCategories = async () => [{ id: 1, name: 'X' }];
    store.createTask = async () => {
      throw Object.assign(new Error('database detail: fk violated'), { code: '23503' });
    };

    await withApi({ store }, async (origin) => {
      const { response, body } = await request(
        origin,
        '/api/tasks',
        json({ title: 'X', priority: 'low', categoryId: 1 }),
      );
      assert.equal(response.status, 400);
      assert.equal(body.error.code, 'VALIDATION_ERROR');
      const serialized = JSON.stringify(body);
      assert.equal(serialized.includes('database detail'), false);
      assert.equal(serialized.includes('23503'), false);
    });
  }

  // 08006 → 503 DATABASE_UNAVAILABLE без утечки деталей соединения
  {
    const store = createFakeStore();
    store.listTasks = async () => {
      throw Object.assign(new Error('password=secret host=db.internal'), { code: '08006' });
    };

    await withApi({ store }, async (origin) => {
      const { response, body } = await request(origin, '/api/tasks');
      assert.equal(response.status, 503);
      assert.equal(body.error.code, 'DATABASE_UNAVAILABLE');
      const serialized = JSON.stringify(body);
      assert.equal(serialized.includes('secret'), false);
      assert.equal(serialized.includes('08006'), false);
    });
  }
});

test('гонка удаления между requireTask и PATCH возвращает 404', async () => {
  const store = createFakeStore();
  // requireTask успешно читает задачу 4, но updateTask «не находит» её
  store.updateTask = async () => null;

  await withApi({ store }, async (origin) => {
    const { response, body } = await request(
      origin,
      '/api/tasks/4',
      json({ title: 'Обновление' }, 'PATCH'),
    );
    assert.equal(response.status, 404);
    assert.equal(body.error.code, 'TASK_NOT_FOUND');
    assert.equal(body.error.details.id, 4);
  });
});

test('вариант 7: внутренние детали неизвестной ошибки не утекают в 500-ответ', async () => {
  const store = createFakeStore();
  store.listTasks = async () => {
    const error = new Error('SECRET_INTERNAL_DETAIL_XYZ');
    error.code = 'XX000';
    throw error;
  };

  await withApi({ store }, async (origin) => {
    const { response, body } = await request(origin, '/api/tasks');
    assert.equal(response.status, 500);
    assert.equal(body.error.code, 'INTERNAL_ERROR');
    assert.equal(body.error.message, 'Внутренняя ошибка API.');
    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes('SECRET_INTERNAL_DETAIL_XYZ'), false);
    assert.equal(serialized.includes('XX000'), false);
  });
});
