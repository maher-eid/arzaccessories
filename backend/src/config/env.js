import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod/v3';
import { getProductionEnvironmentErrors, getR2ConfigurationErrors } from './envValidation.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..');

const hostEnvironment = { ...process.env };
if (hostEnvironment.NODE_ENV !== 'production') {
  dotenv.config({ path: path.join(backendRoot, '.env') });
}

const portSchema = z.coerce.number().int().min(1).max(65535);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  PORT: process.env.NODE_ENV === 'production' ? portSchema : portSchema.default(5000),
  HOST: z.string().trim().min(1).default('0.0.0.0'),

  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),

  DB_HOST: z.string().trim().min(1).default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_NAME: z.string().trim().min(1).default('u536544745_arzaccessories'),
  DB_USER: z.string().trim().min(1).default('root'),
  DB_PASSWORD: z.string().default(''),
  DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(100).default(10),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev-only-change-me-access-secret-minimum-32-chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-only-change-me-refresh-secret-minimum-32-chars'),
  COOKIE_SECRET: z
    .string()
    .min(16)
    .default('dev-only-change-me-cookie-secret-minimum-32-chars'),
  CSRF_SECRET: z
    .string()
    .min(16)
    .default('dev-only-change-me-csrf-secret-minimum-32-chars'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),

  JWT_ACCESS_EXPIRES_IN: z.string().trim().min(2).default('1h'),
  ADMIN_SESSION_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(10).default(300),

  MAX_UPLOAD_SIZE_MB: z.coerce.number().min(1).max(25).default(5),
  UPLOAD_DIR: z.string().trim().min(1).default('src/uploads'),

  R2_ACCOUNT_ID: z.string().trim().default(''),
  R2_ACCESS_KEY_ID: z.string().trim().default(''),
  R2_SECRET_ACCESS_KEY: z.string().trim().default(''),
  R2_BUCKET_NAME: z.string().trim().default(''),
  R2_ENDPOINT: z.string().trim().default(''),
  R2_PUBLIC_URL: z.string().trim().default(''),

  SMTP_HOST: z.string().trim().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  SMTP_USER: z.string().default(''),
  SMTP_PASSWORD: z.string().default(''),
  SMTP_FROM: z.string().trim().default(''),

  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const productionErrors = getProductionEnvironmentErrors(process.env, hostEnvironment);
if (productionErrors.length > 0) {
  console.error(
    `FATAL: Invalid production environment configuration (${productionErrors.join(', ')}).`
  );
  process.exit(1);
}

const r2ConfigurationErrors = getR2ConfigurationErrors(process.env);
if (r2ConfigurationErrors.length > 0) {
  console.error(`Invalid R2 configuration (${r2ConfigurationErrors.join(', ')}).`);
  process.exit(1);
}

const data = parsed.data;
const corsOrigins = data.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env = Object.freeze({
  ...data,
  isProduction: data.NODE_ENV === 'production',
  isDevelopment: data.NODE_ENV === 'development',
  isTest: data.NODE_ENV === 'test',
  backendRoot,
  uploadPath: path.resolve(backendRoot, data.UPLOAD_DIR),
  r2: Object.freeze({
    accountId: data.R2_ACCOUNT_ID,
    accessKeyId: data.R2_ACCESS_KEY_ID,
    secretAccessKey: data.R2_SECRET_ACCESS_KEY,
    bucketName: data.R2_BUCKET_NAME,
    endpoint: data.R2_ENDPOINT,
    publicUrl: data.R2_PUBLIC_URL,
  }),
  corsOrigins,
});
