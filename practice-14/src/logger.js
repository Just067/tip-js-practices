import { randomUUID } from 'node:crypto';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const SENSITIVE = new Set(['password', 'authorization', 'cookie', 'connectionstring']);

function redact(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(redact);
  }
  const out = {};
  for (const [key, inner] of Object.entries(value)) {
    out[key] = SENSITIVE.has(key.toLowerCase()) ? '[REDACTED]' : redact(inner);
  }
  return out;
}

export function createLogger({
  level = 'info',
  output = (line) => process.stdout.write(`${line}\n`),
  clock = () => new Date().toISOString(),
} = {}) {
  const threshold = LEVELS[level];
  if (threshold === undefined) {
    throw new Error(`Неизвестный уровень логов: ${level}`);
  }
  const write = (eventLevel, fields) => {
    if (LEVELS[eventLevel] < threshold) {
      return;
    }
    output(JSON.stringify({ timestamp: clock(), level: eventLevel, ...redact(fields) }));
  };
  return {
    debug: (fields) => write('debug', fields),
    info: (fields) => write('info', fields),
    warn: (fields) => write('warn', fields),
    error: (fields) => write('error', fields),
  };
}

export function requestLogger({
  logger,
  createRequestId = () => randomUUID(),
  clock = () => performance.now(),
} = {}) {
  if (!logger) {
    throw new TypeError('Требуется logger.');
  }
  return (req, res, next) => {
    const requestId = createRequestId();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    const startedAt = clock();
    res.on('finish', () => {
      logger.info({
        event: 'http_request',
        requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: clock() - startedAt,
      });
    });
    next();
  };
}
