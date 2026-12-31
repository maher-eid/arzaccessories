import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getProductionEnvironmentErrors,
  getPortSchema,
  getR2ConfigurationErrors,
  portSchema,
} from '../src/config/envValidation.js';

function validProductionEnvironment() {
  return {
    NODE_ENV: 'production',
    PORT: '31234',
    HOST: '0.0.0.0',
    COOKIE_SECURE: 'true',
    DB_HOST: 'db.hosting-provider.net',
    DB_PORT: '3306',
    DB_NAME: 'store_database',
    DB_USER: 'store_service',
    DB_PASSWORD: 'Db-key_2026_test-only_value-E5',
    CORS_ORIGINS: 'https://arz-accessories.shop',
    UPLOAD_DIR: path.resolve('hostinger', 'persistent', 'uploads'),
    JWT_ACCESS_SECRET: 'Access-key_2026_test-only_value-A1',
    JWT_REFRESH_SECRET: 'Refresh-key_2026_test-only_value-B2',
    COOKIE_SECRET: 'Cookie-key_2026_test-only_value-C3',
    CSRF_SECRET: 'Csrf-key_2026_test-only_value-D4',
  };
}

describe('production environment validation', () => {
  it('uses the production default when PORT is absent and honors explicit ports', () => {
    expect(getPortSchema('production').parse(undefined)).toBe(3000);
    expect(getPortSchema('production').parse('43127')).toBe(43127);
  });

  it('preserves the development default and honors explicit ports', () => {
    expect(getPortSchema('development').parse(undefined)).toBe(5000);
    expect(getPortSchema('development').parse('43127')).toBe(43127);
  });

  it('rejects invalid explicitly configured ports', () => {
    expect(portSchema.safeParse(undefined).error.issues[0].message).toContain('PORT is required');
    expect(portSchema.safeParse('').error.issues[0].message).toBe('PORT must not be empty');
    expect(portSchema.parse('43127')).toBe(43127);

    for (const value of ['abc', '0', '-1', '65536', '3.5']) {
      const result = getPortSchema('production').safeParse(value);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].message).toMatch(/^PORT/);
      }
    }
  });

  it('accepts explicit secure production configuration', () => {
    expect(getProductionEnvironmentErrors(validProductionEnvironment())).toEqual([]);
  });

  it('accepts Hostinger loopback MySQL configuration', () => {
    const source = validProductionEnvironment();
    source.DB_HOST = '127.0.0.1';

    expect(getProductionEnvironmentErrors(source)).not.toContain('DB_HOST');
  });

  it('continues to reject other local production database hosts', () => {
    for (const DB_HOST of ['localhost', '::1', '127.0.0.2']) {
      expect(getProductionEnvironmentErrors({
        ...validProductionEnvironment(),
        DB_HOST,
      })).toContain('DB_HOST');
    }
  });

  it('does not apply production requirements to development and test modes', () => {
    expect(getProductionEnvironmentErrors({ NODE_ENV: 'development' })).toEqual([]);
    expect(getProductionEnvironmentErrors({ NODE_ENV: 'test' })).toEqual([]);
  });

  it('requires explicit database, origin, upload and secret settings', () => {
    const source = validProductionEnvironment();
    delete source.PORT;
    delete source.DB_PASSWORD;
    delete source.CORS_ORIGINS;
    delete source.UPLOAD_DIR;
    delete source.CSRF_SECRET;

    expect(getProductionEnvironmentErrors(source)).toEqual(
      expect.arrayContaining(['DB_PASSWORD', 'CORS_ORIGINS', 'UPLOAD_DIR', 'CSRF_SECRET'])
    );
  });

  it('requires production configuration to come from the hosting process environment', () => {
    expect(
      getProductionEnvironmentErrors(validProductionEnvironment(), { NODE_ENV: 'production' })
    ).toEqual(expect.arrayContaining([
      'HOST',
      'COOKIE_SECURE',
      'DB_HOST',
      'DB_PORT',
      'DB_NAME',
      'DB_USER',
      'DB_PASSWORD',
      'CORS_ORIGINS',
      'UPLOAD_DIR',
      'JWT_ACCESS_SECRET',
      'JWT_REFRESH_SECRET',
      'COOKIE_SECRET',
      'CSRF_SECRET',
    ]));
  });

  it('rejects unsafe runtime and database defaults', () => {
    const source = validProductionEnvironment();
    source.HOST = '127.0.0.1';
    source.COOKIE_SECURE = 'false';
    source.DB_HOST = 'localhost';
    source.DB_USER = 'root';
    source.DB_NAME = 'store_test';
    source.UPLOAD_DIR = 'src/uploads';

    expect(getProductionEnvironmentErrors(source)).toEqual(
      expect.arrayContaining(['HOST', 'COOKIE_SECURE', 'DB_HOST', 'DB_USER', 'DB_NAME', 'UPLOAD_DIR'])
    );
  });

  it('rejects weak, placeholder, or duplicate secrets without returning their values', () => {
    const source = validProductionEnvironment();
    source.JWT_ACCESS_SECRET = 'dev-only-change-me-access-secret-minimum-32-chars';
    source.JWT_REFRESH_SECRET = source.COOKIE_SECRET;

    const errors = getProductionEnvironmentErrors(source);
    expect(errors).toEqual(
      expect.arrayContaining(['JWT_ACCESS_SECRET', 'PRODUCTION_SECRETS_MUST_BE_DISTINCT'])
    );
    expect(JSON.stringify(errors)).not.toContain(source.JWT_ACCESS_SECRET);
  });

  it('accepts only distinct, exact HTTPS production origins', () => {
    for (const corsOrigins of [
      'http://arz-accessories.shop',
      'https://arz-accessories.shop/',
      'https://localhost',
      'https://127.0.0.1',
      'https://arz-accessories.shop,https://arz-accessories.shop',
      '*',
    ]) {
      expect(getProductionEnvironmentErrors({
        ...validProductionEnvironment(),
        CORS_ORIGINS: corsOrigins,
      })).toContain('CORS_ORIGINS');
    }
  });

  it('rejects empty and placeholder database passwords', () => {
    for (const password of ['', 'password', 'change-me']) {
      expect(getProductionEnvironmentErrors({
        ...validProductionEnvironment(),
        DB_PASSWORD: password,
      })).toContain('DB_PASSWORD');
    }
  });

  it('requires an absolute upload directory instead of the app-local default', () => {
    expect(getProductionEnvironmentErrors({
      ...validProductionEnvironment(),
      UPLOAD_DIR: 'uploads',
    })).toContain('UPLOAD_DIR');
  });

  it('does not require a local upload directory when complete R2 storage is configured', () => {
    const source = validProductionEnvironment();
    delete source.UPLOAD_DIR;
    Object.assign(source, {
      R2_ACCOUNT_ID: 'account-id',
      R2_ACCESS_KEY_ID: 'access-key',
      R2_SECRET_ACCESS_KEY: 'secret-key',
      R2_BUCKET_NAME: 'bucket',
      R2_ENDPOINT: 'https://account-id.r2.cloudflarestorage.com',
      R2_PUBLIC_URL: 'https://images.example.com',
    });

    expect(getProductionEnvironmentErrors(source)).not.toContain('UPLOAD_DIR');
  });
});

describe('R2 environment validation', () => {
  const completeR2Configuration = {
    R2_ACCOUNT_ID: 'account-id',
    R2_ACCESS_KEY_ID: 'access-key',
    R2_SECRET_ACCESS_KEY: 'secret-key',
    R2_BUCKET_NAME: 'bucket',
    R2_ENDPOINT: 'https://account-id.r2.cloudflarestorage.com',
    R2_PUBLIC_URL: 'https://images.example.com',
  };

  it('allows local filesystem fallback when no R2 settings are provided', () => {
    expect(getR2ConfigurationErrors({})).toEqual([]);
  });

  it('requires all R2 settings together and validates their URLs', () => {
    expect(getR2ConfigurationErrors({ R2_BUCKET_NAME: 'bucket' })).toEqual([
      'R2_CONFIGURATION_INCOMPLETE',
    ]);
    expect(getR2ConfigurationErrors(completeR2Configuration)).toEqual([]);
    expect(getR2ConfigurationErrors({
      ...completeR2Configuration,
      R2_ENDPOINT: 'http://account-id.r2.cloudflarestorage.com',
    })).toContain('R2_ENDPOINT');
    expect(getR2ConfigurationErrors({
      ...completeR2Configuration,
      R2_ENDPOINT: 'https://another-account.r2.cloudflarestorage.com',
    })).toContain('R2_ENDPOINT');
  });
});
