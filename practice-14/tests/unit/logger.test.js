import assert from 'node:assert/strict';
import test from 'node:test';
import { createLogger, requestLogger } from '../../src/logger.js';

test('logger пишет одну JSON-запись с обязательными полями', () => {
  const lines = [];
  const logger = createLogger({
    level: 'debug',
    output: (line) => lines.push(line),
    clock: () => '2025-01-01T00:00:00.000Z',
  });
  logger.info({ event: 'x', value: 1 });

  assert.equal(lines.length, 1);
  assert.equal(lines[0].endsWith('\n'), false);
  const parsed = JSON.parse(lines[0]);
  assert.equal(parsed.timestamp, '2025-01-01T00:00:00.000Z');
  assert.equal(parsed.level, 'info');
  assert.equal(parsed.event, 'x');
  assert.equal(parsed.value, 1);
});

test('logger отбрасывает события ниже настроенного уровня', () => {
  const lines = [];
  const logger = createLogger({
    level: 'warn',
    output: (line) => lines.push(line),
    clock: () => 'T',
  });
  logger.debug({ event: 'a' });
  logger.info({ event: 'b' });
  logger.warn({ event: 'c' });
  logger.error({ event: 'd' });

  assert.equal(lines.length, 2);
  assert.equal(JSON.parse(lines[0]).level, 'warn');
  assert.equal(JSON.parse(lines[1]).level, 'error');
});

test('logger скрывает password, authorization, cookie и connectionString', () => {
  const lines = [];
  const logger = createLogger({
    level: 'debug',
    output: (line) => lines.push(line),
    clock: () => 'T',
  });
  logger.info({
    event: 'login',
    password: 'secret-password',
    Authorization: 'Bearer xyz',
    cookie: 'session=abc',
    connectionString: 'postgresql://u:p@h/db',
    nested: {
      password: 'inner-secret',
      deep: { authorization: 'Bearer deeper' },
      normal: 'ok',
    },
    list: [{ cookie: 'c=1' }, { normal: 2 }],
  });
  const parsed = JSON.parse(lines[0]);
  assert.equal(parsed.password, '[REDACTED]');
  assert.equal(parsed.Authorization, '[REDACTED]');
  assert.equal(parsed.cookie, '[REDACTED]');
  assert.equal(parsed.connectionString, '[REDACTED]');
  assert.equal(parsed.nested.password, '[REDACTED]');
  assert.equal(parsed.nested.deep.authorization, '[REDACTED]');
  assert.equal(parsed.nested.normal, 'ok');
  assert.equal(parsed.list[0].cookie, '[REDACTED]');
  assert.equal(parsed.list[1].normal, 2);

  const serialized = JSON.stringify(parsed);
  assert.equal(serialized.includes('secret-password'), false);
  assert.equal(serialized.includes('Bearer xyz'), false);
  assert.equal(serialized.includes('inner-secret'), false);
  assert.equal(serialized.includes('Bearer deeper'), false);
});

test('requestLogger возвращает X-Request-Id и фиксирует метод, путь, статус и durationMs', () => {
  const lines = [];
  const logger = createLogger({
    level: 'debug',
    output: (line) => lines.push(line),
    clock: () => 'T',
  });
  const handler = requestLogger({
    logger,
    createRequestId: () => 'req-123',
    clock: () => 100,
  });

  const responseHeaders = {};
  const listeners = {};
  const req = { method: 'GET', path: '/api/tasks' };
  const res = {
    statusCode: 200,
    setHeader: (name, value) => {
      responseHeaders[name] = value;
    },
    on: (event, fn) => {
      listeners[event] = fn;
    },
  };
  let calledNext = false;
  handler(req, res, () => {
    calledNext = true;
  });

  assert.equal(calledNext, true);
  assert.equal(req.requestId, 'req-123');
  assert.equal(responseHeaders['X-Request-Id'], 'req-123');

  listeners.finish();

  assert.equal(lines.length, 1);
  const parsed = JSON.parse(lines[0]);
  assert.equal(parsed.event, 'http_request');
  assert.equal(parsed.requestId, 'req-123');
  assert.equal(parsed.method, 'GET');
  assert.equal(parsed.path, '/api/tasks');
  assert.equal(parsed.status, 200);
  assert.equal(parsed.durationMs, 0);
  assert.equal(JSON.stringify(parsed).includes('?'), false);
});