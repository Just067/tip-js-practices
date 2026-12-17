import assert from 'node:assert/strict';
import test from 'node:test';
import { createShutdown } from '../../src/lifecycle.js';

function mockServer(delay = 0) {
  const s = {
    closedCount: 0,
    close(cb) {
      s.closedCount += 1;
      setTimeout(cb, delay);
    },
  };
  return s;
}

function mockPool() {
  return {
    endedCount: 0,
    async end() {
      this.endedCount += 1;
    },
  };
}

function mockLogger() {
  const events = [];
  return {
    events,
    info: (fields) => events.push({ level: 'info', ...fields }),
    error: (fields) => events.push({ level: 'error', ...fields }),
    debug: () => {},
    warn: () => {},
  };
}

test('shutdown прекращает приём запросов, закрывает pool и пишет итоговый лог', async () => {
  const server = mockServer();
  const pool = mockPool();
  const logger = mockLogger();
  const shutdown = createShutdown({ server, pool, logger, timeoutMs: 1000 });

  await shutdown('SIGTERM');

  assert.equal(server.closedCount, 1);
  assert.equal(pool.endedCount, 1);
  assert.ok(
    logger.events.some((e) => e.event === 'shutdown_started' && e.signal === 'SIGTERM'),
  );
  assert.ok(
    logger.events.some((e) => e.event === 'shutdown_complete' && e.signal === 'SIGTERM'),
  );
});

test('повторный shutdown возвращает тот же promise и не закрывает ресурсы дважды', async () => {
  const server = mockServer();
  const pool = mockPool();
  const shutdown = createShutdown({ server, pool, timeoutMs: 1000 });

  const p1 = shutdown('SIGINT');
  const p2 = shutdown('SIGINT');
  assert.equal(p1, p2, 'должен вернуться тот же promise');

  await p1;

  assert.equal(server.closedCount, 1);
  assert.equal(pool.endedCount, 1);
});

test('shutdown завершается ошибкой после ограниченного таймаута', async () => {
  const slowServer = {
    close() {
      // никогда не вызывает callback → таймаут
    },
  };
  const shutdown = createShutdown({
    server: slowServer,
    pool: { end: async () => {} },
    timeoutMs: 50,
  });

  await assert.rejects(() => shutdown('SIGTERM'), /timeout/i);
});
