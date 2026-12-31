import path from 'node:path';
import { z } from 'zod/v3';

export const portSchema = z
  .string({
    required_error: 'PORT is required',
    invalid_type_error: 'PORT must be a decimal integer',
  })
  .trim()
  .min(1, 'PORT must not be empty')
  .regex(/^\d+$/, 'PORT must contain only decimal digits')
  .transform(Number)
  .refine(
    (port) => Number.isSafeInteger(port) && port >= 1 && port <= 65535,
    'PORT must be an integer between 1 and 65535'
  );

export function getPortSchema(nodeEnv) {
  return portSchema.default(nodeEnv === 'production' ? '3000' : '5000');
}

const PRODUCTION_SECRET_KEYS = [
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'COOKIE_SECRET',
  'CSRF_SECRET',
];

const REQUIRED_PRODUCTION_KEYS = [
  'HOST',
  'COOKIE_SECURE',
  'DB_HOST',
  'DB_PORT',
  'DB_NAME',
  'DB_USER',
  'DB_PASSWORD',
  'CORS_ORIGINS',
  ...PRODUCTION_SECRET_KEYS,
];

const R2_CONFIGURATION_KEYS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
  'R2_ENDPOINT',
  'R2_PUBLIC_URL',
];

function hasValue(source, key) {
  return typeof source[key] === 'string' && source[key].trim().length > 0;
}

function isStrongSecret(value) {
  const normalized = value.toLowerCase();
  const hasPlaceholder = [
    'dev-only-change-me',
    'change-me',
    'changeme',
    'placeholder',
    'example',
    'your-',
    'password',
  ].some((marker) => normalized.includes(marker));

  return Buffer.byteLength(value, 'utf8') >= 32 && new Set(value).size >= 16 && !hasPlaceholder;
}

function isLocalDatabaseHost(host) {
  const normalized = host.toLowerCase().replace(/^\[|\]$/g, '');
  return (
    normalized === 'localhost' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.test') ||
    normalized.endsWith('.example') ||
    normalized.endsWith('.invalid') ||
    normalized === '::1' ||
    normalized === '0.0.0.0' ||
    normalized === '127.0.0.1' ||
    normalized.startsWith('127.')
  );
}

function getProductionCorsOrigins(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    return null;
  }

  const origins = value.split(',').map((origin) => origin.trim());
  if (origins.some((origin) => !origin || origin === '*')) {
    return null;
  }

  const parsedOrigins = [];
  for (const origin of origins) {
    try {
      const parsed = new URL(origin);
      if (
        parsed.protocol !== 'https:' ||
        parsed.origin !== origin ||
        isLocalDatabaseHost(parsed.hostname)
      ) {
        return null;
      }
      parsedOrigins.push(parsed.origin);
    } catch {
      return null;
    }
  }

  return new Set(parsedOrigins).size === parsedOrigins.length ? parsedOrigins : null;
}

export function getR2ConfigurationErrors(source) {
  const configuredKeys = R2_CONFIGURATION_KEYS.filter((key) => hasValue(source, key));
  if (configuredKeys.length === 0) {
    return [];
  }
  if (configuredKeys.length !== R2_CONFIGURATION_KEYS.length) {
    return ['R2_CONFIGURATION_INCOMPLETE'];
  }

  const errors = [];
  const urls = {};
  for (const key of ['R2_ENDPOINT', 'R2_PUBLIC_URL']) {
    try {
      const url = new URL(source[key]);
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      ) {
        errors.push(key);
      } else {
        urls[key] = url;
      }
    } catch {
      errors.push(key);
    }
  }
  const accountEndpoint = `${source.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`.toLowerCase();
  if (
    urls.R2_ENDPOINT?.hostname.toLowerCase().endsWith('.r2.cloudflarestorage.com') &&
    urls.R2_ENDPOINT.hostname.toLowerCase() !== accountEndpoint
  ) {
    errors.push('R2_ENDPOINT');
  }
  return errors;
}

export function getProductionEnvironmentErrors(source, hostSource = source) {
  if (source.NODE_ENV !== 'production') {
    return [];
  }

  const r2Enabled = R2_CONFIGURATION_KEYS.every((key) => hasValue(source, key));
  const errors = [];
  for (const key of REQUIRED_PRODUCTION_KEYS) {
    if (!hasValue(hostSource, key)) {
      errors.push(key);
    }
  }
  if (!r2Enabled && !hasValue(hostSource, 'UPLOAD_DIR')) {
    errors.push('UPLOAD_DIR');
  }

  if (source.HOST !== '0.0.0.0') {
    errors.push('HOST');
  }
  if (source.COOKIE_SECURE !== 'true') {
    errors.push('COOKIE_SECURE');
  }

  for (const key of PRODUCTION_SECRET_KEYS) {
    if (hasValue(source, key) && !isStrongSecret(source[key])) {
      errors.push(key);
    }
  }

  const suppliedSecrets = PRODUCTION_SECRET_KEYS
    .map((key) => source[key])
    .filter((secret) => typeof secret === 'string' && secret.length > 0);
  if (new Set(suppliedSecrets).size !== suppliedSecrets.length) {
    errors.push('PRODUCTION_SECRETS_MUST_BE_DISTINCT');
  }

  if (
    hasValue(source, 'DB_HOST') &&
    source.DB_HOST.trim() !== '127.0.0.1' &&
    isLocalDatabaseHost(source.DB_HOST.trim())
  ) {
    errors.push('DB_HOST');
  }
  if (hasValue(source, 'DB_USER') && source.DB_USER.trim().toLowerCase() === 'root') {
    errors.push('DB_USER');
  }
  if (hasValue(source, 'DB_PASSWORD') && source.DB_PASSWORD.trim().length === 0) {
    errors.push('DB_PASSWORD');
  }
  if (
    hasValue(source, 'DB_PASSWORD') &&
    (Buffer.byteLength(source.DB_PASSWORD.trim(), 'utf8') < 16 ||
      ['password', 'change-me', 'changeme', 'your-password', 'example'].includes(
        source.DB_PASSWORD.trim().toLowerCase()
      ))
  ) {
    errors.push('DB_PASSWORD');
  }
  if (hasValue(source, 'DB_NAME') && /(?:^|_)test$/i.test(source.DB_NAME.trim())) {
    errors.push('DB_NAME');
  }

  if (hasValue(source, 'CORS_ORIGINS') && !getProductionCorsOrigins(source.CORS_ORIGINS)) {
    errors.push('CORS_ORIGINS');
  }

  if (
    !r2Enabled &&
    hasValue(source, 'UPLOAD_DIR') &&
    (!path.isAbsolute(source.UPLOAD_DIR.trim()) ||
      source.UPLOAD_DIR.trim().replace(/\\/g, '/') === 'src/uploads')
  ) {
    errors.push('UPLOAD_DIR');
  }

  return [...new Set(errors)];
}
