import { env } from '../config/env.js';

const LEVEL_PRIORITY = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|cookie|authorization|jwt|csrf|api[-_]?key/i;

/**
 * Recursively redact sensitive values before writing log metadata.
 */
function sanitizeMeta(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) {
    return value;
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      code: value.code,
      ...(env.isDevelopment ? { stack: value.stack } : {}),
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeMeta(item, depth + 1));
  }

  if (typeof value === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        clean[key] = '[REDACTED]';
      } else {
        clean[key] = sanitizeMeta(val, depth + 1);
      }
    }
    return clean;
  }

  return value;
}

function writeLog(level, message, meta = {}) {
  const configuredLevel = env.isDevelopment && env.LOG_LEVEL === 'info' ? 'debug' : env.LOG_LEVEL;
  if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[configuredLevel]) {
    return;
  }

  const timestamp = new Date().toISOString();
  const safeMeta = sanitizeMeta(meta);

  if (env.isProduction) {
    const line = JSON.stringify({
      timestamp,
      level,
      message,
      ...(Object.keys(safeMeta || {}).length ? { meta: safeMeta } : {}),
    });
    if (level === 'error') {
      console.error(line);
    } else {
      console.log(line);
    }
    return;
  }

  const metaString =
    safeMeta && Object.keys(safeMeta).length > 0 ? ` ${JSON.stringify(safeMeta)}` : '';
  const formatted = `[${timestamp}] ${level.toUpperCase()}: ${message}${metaString}`;

  if (level === 'error') {
    console.error(formatted);
  } else if (level === 'warn') {
    console.warn(formatted);
  } else {
    console.log(formatted);
  }
}

export const logger = {
  debug: (message, meta) => writeLog('debug', message, meta),
  info: (message, meta) => writeLog('info', message, meta),
  warn: (message, meta) => writeLog('warn', message, meta),
  error: (message, meta) => writeLog('error', message, meta),
};
