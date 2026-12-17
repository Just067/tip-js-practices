import { createApp } from './app.js';
import { readConfig } from './config.js';
import { createPool } from './db.js';
import { createLogger } from './logger.js';
import { createShutdown } from './lifecycle.js';
import { createPostgresStore } from './store.js';

let pool;
let server;
let logger;

async function main() {
  const config = readConfig();
  logger = createLogger({ level: config.logLevel });
  pool = createPool(config.connectionString);
  const store = createPostgresStore(pool);
  await store.ping();

  const app = createApp({
    store,
    enableDebugReset: config.enableDebugReset,
    releaseVersion: config.releaseVersion,
    logger,
    corsOrigin: config.corsOrigin,
  });

  server = app.listen(config.port, config.host, () => {
    logger.info({
      event: 'server_started',
      host: config.host,
      port: config.port,
      releaseVersion: config.releaseVersion,
      environment: config.environment,
    });
  });

  const shutdownHandler = createShutdown({ server, pool, logger, timeoutMs: 10000 });

  server.on('error', (error) => {
    logger.error({
      event: 'server_error',
      message: error.code === 'EADDRINUSE' ? `Порт ${config.port} занят` : error.message,
    });
    process.exitCode = 1;
  });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      shutdownHandler(signal)
        .then(() => {
          process.exitCode = 0;
        })
        .catch(() => {
          process.exitCode = 1;
        });
    });
  }
}

main().catch((error) => {
  console.error(`API не запущен: ${error.message}`);
  if (pool) {
    pool.end().catch(() => {});
  }
  process.exitCode = 1;
});
