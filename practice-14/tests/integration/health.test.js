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

test('GET /health/live отвечает 200 без обращения к PostgreSQL', async () => {
  const store = {
    ping() {
      throw new Error('liveness не должен вызывать ping');
    },
  };
  await withApi({ store, releaseVersion: '1.0.0' }, async (origin) => {
    const { response, body } = await request(origin, '/health/live');
    assert.equal(response.status, 200);
    assert.deepEqual(body, { status: 'ok' });
  });
});

test('GET /health/ready отвечает 200 и сообщает версию при доступной базе', async () => {
  await withApi(
    { store: createFakeStore(), releaseVersion: '1.0.0' },
    async (origin) => {
      const { response, body } = await request(origin, '/health/ready');
      assert.equal(response.status, 200);
      assert.deepEqual(body, { status: 'ready', version: '1.0.0' });
    },
  );
});

test('GET /health/ready отвечает 503 без внутренних деталей при отказе базы', async () => {
  const store = createFakeStore();
  store.ping = async () => {
    throw Object.assign(new Error('password=secret host=db.internal'), { code: '08006' });
  };
  await withApi({ store, releaseVersion: '1.0.0' }, async (origin) => {
    const { response, body } = await request(origin, '/health/ready');
    assert.equal(response.status, 503);
    assert.deepEqual(body, { status: 'not_ready', version: '1.0.0' });
    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes('secret'), false);
    assert.equal(serialized.includes('08006'), false);
    assert.equal(serialized.includes('db.internal'), false);
  });
});
