import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../../src/config.js';

const base = { DATABASE_URL: 'postgresql://example' };

test('readConfig читает API_HOST и отклоняет пробельное значение', () => {
  assert.equal(readConfig(base).host, '127.0.0.1');
  assert.equal(readConfig({ ...base, API_HOST: '0.0.0.0' }).host, '0.0.0.0');
  assert.equal(readConfig({ ...base, API_HOST: '  api.local  ' }).host, 'api.local');

  for (const bad of ['', '   ', 'bad host', 'x'.repeat(256)]) {
    assert.throws(
      () => readConfig({ ...base, API_HOST: bad }),
      /API_HOST/,
      `API_HOST="${bad}"`,
    );
  }
});

test('readConfig применяет безопасные значения NODE_ENV, LOG_LEVEL и RELEASE_VERSION', () => {
  const defaults = readConfig(base);
  assert.equal(defaults.environment, 'development');
  assert.equal(defaults.logLevel, 'info');
  assert.equal(defaults.releaseVersion, '0.0.0-local');

  const custom = readConfig({
    ...base,
    NODE_ENV: 'test',
    LOG_LEVEL: 'debug',
    RELEASE_VERSION: '1.2.3',
  });
  assert.equal(custom.environment, 'test');
  assert.equal(custom.logLevel, 'debug');
  assert.equal(custom.releaseVersion, '1.2.3');
});

test('readConfig отклоняет неизвестные environment, log level и release version', () => {
  for (const bad of ['staging', 'PROD', '']) {
    assert.throws(() => readConfig({ ...base, NODE_ENV: bad }), /NODE_ENV/, `NODE_ENV="${bad}"`);
  }
  for (const bad of ['trace', 'verbose', '']) {
    assert.throws(() => readConfig({ ...base, LOG_LEVEL: bad }), /LOG_LEVEL/, `LOG_LEVEL="${bad}"`);
  }
  for (const bad of ['', 'x'.repeat(65), 'v1.0/foo', 'релиз']) {
    assert.throws(
      () => readConfig({ ...base, RELEASE_VERSION: bad }),
      /RELEASE_VERSION/,
      `RELEASE_VERSION="${bad}"`,
    );
  }
});

test('readConfig запрещает ENABLE_DEBUG_RESET=true в production', () => {
  // Production требует явный CORS_ORIGIN, иначе упадёт на CORS-проверке
  const prod = {
    DATABASE_URL: 'postgresql://example',
    NODE_ENV: 'production',
    CORS_ORIGIN: 'https://app.example',
  };
  assert.throws(
    () => readConfig({ ...prod, ENABLE_DEBUG_RESET: 'true' }),
    /ENABLE_DEBUG_RESET/,
  );
  const ok = readConfig({ ...prod, ENABLE_DEBUG_RESET: 'false' });
  assert.equal(ok.enableDebugReset, false);
  assert.equal(ok.environment, 'production');

  // В development true допустимо
  assert.equal(
    readConfig({ ...base, ENABLE_DEBUG_RESET: 'true' }).enableDebugReset,
    true,
  );
});

test('вариант 7: readConfig запрещает CORS_ORIGIN=* в production', () => {
  const prod = { DATABASE_URL: 'postgresql://example', NODE_ENV: 'production' };
  // Отсутствие CORS_ORIGIN → дефолт '*' → отказ
  assert.throws(() => readConfig(prod), /CORS_ORIGIN/);
  // Явный '*' → отказ
  assert.throws(() => readConfig({ ...prod, CORS_ORIGIN: '*' }), /CORS_ORIGIN/);
  // Явный origin → ok
  assert.equal(
    readConfig({ ...prod, CORS_ORIGIN: 'https://app.example' }).corsOrigin,
    'https://app.example',
  );
  // В development '*' разрешён
  assert.equal(readConfig(base).corsOrigin, '*');
});
