import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const testConfig = vi.hoisted(() => ({
  trustedOrigin: 'https://arz-accessories.shop',
}));

vi.mock('../src/config/env.js', () => ({
  env: {
    CSRF_SECRET: 'test-only-csrf-secret-with-enough-entropy',
    COOKIE_SECURE: true,
    ADMIN_SESSION_DAYS: 7,
    corsOrigins: [testConfig.trustedOrigin],
    MAX_UPLOAD_SIZE_MB: 5,
    isProduction: false,
    isDevelopment: false,
    LOG_LEVEL: 'error',
  },
}));

let app;
let csrfCookieName;

beforeAll(async () => {
  const [{ csrfProtection, issueCsrfToken, CSRF_COOKIE_NAME }, { errorHandler }] = await Promise.all([
    import('../src/middleware/csrf.js'),
    import('../src/middleware/errorHandler.js'),
  ]);
  csrfCookieName = CSRF_COOKIE_NAME;

  app = express();
  app.use(cookieParser());
  app.use('/api/admin', csrfProtection);
  app.get('/api/admin/auth/csrf', issueCsrfToken);
  app.post('/api/admin/test-mutation', (_req, res) => res.sendStatus(204));
  app.use(errorHandler);
});

async function getCsrfCredentials(origin = testConfig.trustedOrigin) {
  const response = await request(app)
    .get('/api/admin/auth/csrf')
    .set('Origin', origin);
  const setCookieHeaders = response.headers['set-cookie'] || [];
  const cookieHeader = setCookieHeaders
    .find((cookie) => cookie.startsWith(`${csrfCookieName}=`))
    ?.split(';', 1)[0];

  return {
    response,
    token: response.body?.data?.csrfToken,
    cookieHeader,
  };
}

describe('admin CSRF protection', () => {
  it('issues a signed, HttpOnly, secure, same-site token cookie', async () => {
    const { response, token, cookieHeader } = await getCsrfCredentials();

    expect(response.status).toBe(200);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/);
    expect(cookieHeader).toBe(`${csrfCookieName}=${token}`);
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    expect(response.headers['set-cookie'][0]).toMatch(/Secure/i);
    expect(response.headers['set-cookie'][0]).toMatch(/SameSite=Strict/i);
    expect(response.headers['set-cookie'][0]).toMatch(/Path=\/api\/admin/i);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('accepts a matching signed cookie/header from an allowed origin', async () => {
    const { token, cookieHeader } = await getCsrfCredentials();
    const response = await request(app)
      .post('/api/admin/test-mutation')
      .set('Origin', testConfig.trustedOrigin)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', token);

    expect(response.status).toBe(204);
  });

  it('binds signed tokens to the current admin access cookie', async () => {
    const tokenResponse = await request(app)
      .get('/api/admin/auth/csrf')
      .set('Origin', testConfig.trustedOrigin)
      .set('Cookie', 'arz_admin_access=admin-session-one');
    const token = tokenResponse.body.data.csrfToken;
    const csrfCookie = tokenResponse.headers['set-cookie'][0].split(';', 1)[0];

    const otherSessionResponse = await request(app)
      .post('/api/admin/test-mutation')
      .set('Origin', testConfig.trustedOrigin)
      .set('Cookie', `${csrfCookie}; arz_admin_access=admin-session-two`)
      .set('X-CSRF-Token', token);

    expect(otherSessionResponse.status).toBe(403);
    expect(otherSessionResponse.body.error.code).toBe('CSRF_TOKEN_INVALID');
  });

  it('rejects a missing CSRF token', async () => {
    const response = await request(app)
      .post('/api/admin/test-mutation')
      .set('Origin', testConfig.trustedOrigin);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CSRF_TOKEN_MISSING');
  });

  it('rejects an invalid signed token and a cookie/header mismatch', async () => {
    const invalidToken = `${'A'.repeat(43)}.${'B'.repeat(43)}`;
    const invalidSignatureResponse = await request(app)
      .post('/api/admin/test-mutation')
      .set('Origin', testConfig.trustedOrigin)
      .set('Cookie', `${csrfCookieName}=${invalidToken}`)
      .set('X-CSRF-Token', invalidToken);

    expect(invalidSignatureResponse.status).toBe(403);
    expect(invalidSignatureResponse.body.error.code).toBe('CSRF_TOKEN_INVALID');

    const { token, cookieHeader } = await getCsrfCredentials();
    const mismatchResponse = await request(app)
      .post('/api/admin/test-mutation')
      .set('Origin', testConfig.trustedOrigin)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', `${token}wrong`);

    expect(mismatchResponse.status).toBe(403);
    expect(mismatchResponse.body.error.code).toBe('CSRF_TOKEN_INVALID');
  });

  it('rejects valid tokens submitted from an untrusted or unspecified origin', async () => {
    const { token, cookieHeader } = await getCsrfCredentials();
    const crossOriginResponse = await request(app)
      .post('/api/admin/test-mutation')
      .set('Origin', 'https://attacker.example')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', token);

    expect(crossOriginResponse.status).toBe(403);
    expect(crossOriginResponse.body.error.code).toBe('CSRF_ORIGIN_FORBIDDEN');

    const noOriginResponse = await request(app)
      .post('/api/admin/test-mutation')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', token);

    expect(noOriginResponse.status).toBe(403);
    expect(noOriginResponse.body.error.code).toBe('CSRF_ORIGIN_FORBIDDEN');
  });

  it('does not issue tokens to an untrusted origin', async () => {
    const { response } = await getCsrfCredentials('https://attacker.example');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CSRF_ORIGIN_FORBIDDEN');
  });
});
