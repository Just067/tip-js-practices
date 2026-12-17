export function createShutdown({ server, pool, logger, timeoutMs = 10000 } = {}) {
  let promise = null;

  return function shutdown(signal) {
    if (promise) {
      return promise;
    }
    promise = (async () => {
      logger?.info?.({ event: 'shutdown_started', signal });
      let timer;
      try {
        await Promise.race([
          (async () => {
            if (server) {
              await new Promise((resolve) => server.close(() => resolve()));
            }
            if (pool) {
              await pool.end();
            }
          })(),
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(new Error(`shutdown timeout после ${timeoutMs}ms`)),
              timeoutMs,
            );
          }),
        ]);
        logger?.info?.({ event: 'shutdown_complete', signal });
      } catch (error) {
        logger?.error?.({ event: 'shutdown_error', signal, message: error.message });
        throw error;
      } finally {
        if (timer) {
          clearTimeout(timer);
        }
      }
    })();
    return promise;
  };
}
