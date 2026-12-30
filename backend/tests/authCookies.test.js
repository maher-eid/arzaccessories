import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const authMocks = vi.hoisted(() => ({
  admin: {
    id: 17,
    fullName: 'Test Admin',
    email: 'admin@example.test',
    isActive: true,
    roles: ['super_admin'],
    permissions: [],
  },
  loginAdmin: vi.fn(),
  refreshAdminSession: vi.fn(),
  logoutAdminSession: vi.fn(),
  verifyAdminAccessToken: vi.fn(),
  loadAdminProfileWithPermissions: vi.fn(),
  pool: {
    execute: vi.fn(),
  },
}));

vi.mock('../src/config/env.js', () => ({
  env: {
    COOKIE_SECRET: 'test-cookie-parser-secret',
    COOKIE_SECURE: true,
    COOKIE_SAME_SITE: 'lax',
    CSRF_SECRET: 'test-csrf-secret-with-enough-entropy',
    ADMIN_SESSION_DAYS: 7,
    RATE_LIMIT_WINDOW_MS: 900000,
    RATE_LIMIT_MAX: 300,
    MAX_UPLOAD_SIZE_MB: 5,
    corsOrigins: ['https://arz-accessories.shop'],
    isDevelopment: false,
    isProduction: false,
    isTest: true,
    LOG_LEVEL: 'error',
  },
}));

vi.mock('../src/config/database.js', () => ({
  getPool: () => authMocks.pool,
}));

vi.mock('../src/services/auth.service.js', () => ({
  ADMIN_ACCESS_COOKIE: 'arz_admin_access',
  ADMIN_REFRESH_COOKIE: 'arz_admin_refresh',
  loginAdmin: authMocks.loginAdmin,
  refreshAdminSession: authMocks.refreshAdminSession,
  logoutAdminSession: authMocks.logoutAdminSession,
  verifyAdminAccessToken: authMocks.verifyAdminAccessToken,
  loadAdminProfileWithPermissions: authMocks.loadAdminProfileWithPermissions,
}));

let app;

function cookiePair(response, name) {
  return (response.headers['set-cookie'] || [])
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.split(';', 1)[0];
}

async function issueCsrf(cookies = []) {
  let call = request(app)
    .get('/api/admin/auth/csrf')
    .set('Origin', 'https://arz-accessories.shop');
  if (cookies.length > 0) {
    call = call.set('Cookie', cookies.join('; '));
  }
  const response = await call;
  return {
    token: response.body.data.csrfToken,
    cookie: cookiePair(response, 'arz_accessories_csrf'),
  };
}

function adminCookies(response) {
  return [
    cookiePair(response, 'arz_admin_access'),
    cookiePair(response, 'arz_admin_refresh'),
  ].filter(Boolean);
}

beforeAll(async () => {
  const [{ default: adminAuthRoutes }, { csrfProtection }, { errorHandler }] = await Promise.all([
    import('../src/routes/adminAuth.routes.js'),
    import('../src/middleware/csrf.js'),
    import('../src/middleware/errorHandler.js'),
  ]);

  app = express();
  app.use(express.json());
  app.use(cookieParser('test-cookie-parser-secret'));
  app.use('/api/admin', csrfProtection);
  app.use('/api/admin/auth', adminAuthRoutes);
  app.use(errorHandler);
});

beforeEach(() => {
  vi.clearAllMocks();
  authMocks.loginAdmin.mockResolvedValue({
    accessToken: 'login-access-cookie-value',
    refreshToken: 'login-refresh-cookie-value',
    expiresAt: '2026-12-30T00:00:00.000Z',
    admin: authMocks.admin,
  });
  authMocks.refreshAdminSession.mockResolvedValue({
    accessToken: 'refreshed-access-cookie-value',
    refreshToken: 'refreshed-refresh-cookie-value',
    expiresAt: '2027-01-06T00:00:00.000Z',
    admin: authMocks.admin,
  });
  authMocks.verifyAdminAccessToken.mockReturnValue({ adminUserId: 17, sessionId: 23 });
  authMocks.loadAdminProfileWithPermissions.mockResolvedValue(authMocks.admin);
  authMocks.pool.execute.mockResolvedValue([[
    { id: 23, revoked_at: null, expires_at: new Date(Date.now() + 60_000) },
  ]]);
});

describe('admin cookie authentication', () => {
  it('sets HttpOnly auth cookies and omits tokens from login JSON', async () => {
    const csrf = await issueCsrf();
    const response = await request(app)
      .post('/api/admin/auth/login')
      .set('Origin', 'https://arz-accessories.shop')
      .set('Cookie', csrf.cookie)
      .set('X-CSRF-Token', csrf.token)
      .send({ email: 'admin@example.test', password: 'valid-test-password' });

    expect(response.status).toBe(200);
    expect(response.body.data.admin).toEqual(authMocks.admin);
    expect(response.body.data).not.toHaveProperty('accessToken');
    expect(response.body.data).not.toHaveProperty('refreshToken');
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^arz_admin_access=.*HttpOnly; Secure; SameSite=Lax/i),
        expect.stringMatching(/^arz_admin_refresh=.*HttpOnly; Secure; SameSite=Lax/i),
      ])
    );
  });

  it('restores the admin from the access cookie after a page reload', async () => {
    const response = await request(app)
      .get('/api/admin/auth/me')
      .set('Cookie', 'arz_admin_access=valid-access-cookie');

    expect(response.status).toBe(200);
    expect(response.body.data.admin).toEqual({
      ...authMocks.admin,
      sessionId: 23,
    });
    expect(authMocks.verifyAdminAccessToken).toHaveBeenCalledWith('valid-access-cookie');
  });

  it('refreshes from the HttpOnly refresh cookie and rotates both cookies', async () => {
    const cookies = [
      'arz_admin_access=old-access-cookie',
      'arz_admin_refresh=old-refresh-cookie',
    ];
    const csrf = await issueCsrf(cookies);
    const response = await request(app)
      .post('/api/admin/auth/refresh')
      .set('Origin', 'https://arz-accessories.shop')
      .set('Cookie', [...cookies, csrf.cookie].join('; '))
      .set('X-CSRF-Token', csrf.token)
      .send({});

    expect(response.status).toBe(200);
    expect(authMocks.refreshAdminSession).toHaveBeenCalledWith(
      expect.objectContaining({ refreshToken: 'old-refresh-cookie' })
    );
    expect(response.body.data).not.toHaveProperty('accessToken');
    expect(response.body.data).not.toHaveProperty('refreshToken');
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^arz_admin_access=refreshed-access-cookie-value;/),
        expect.stringMatching(/^arz_admin_refresh=refreshed-refresh-cookie-value;/),
      ])
    );
  });

  it('revokes and clears cookie sessions on logout', async () => {
    const cookies = [
      'arz_admin_access=current-access-cookie',
      'arz_admin_refresh=current-refresh-cookie',
    ];
    const csrf = await issueCsrf(cookies);
    const response = await request(app)
      .post('/api/admin/auth/logout')
      .set('Origin', 'https://arz-accessories.shop')
      .set('Cookie', [...cookies, csrf.cookie].join('; '))
      .set('X-CSRF-Token', csrf.token)
      .send({});

    expect(response.status).toBe(200);
    expect(authMocks.logoutAdminSession).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 23, adminUserId: 17 })
    );
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^arz_admin_access=;.*Expires=/i),
        expect.stringMatching(/^arz_admin_refresh=;.*Expires=/i),
      ])
    );
  });

  it('rejects unauthenticated admin session restoration', async () => {
    const response = await request(app).get('/api/admin/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('ADMIN_AUTH_REQUIRED');
  });
});
