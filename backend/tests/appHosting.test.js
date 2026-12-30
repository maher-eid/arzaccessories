import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const testConfig = vi.hoisted(() => ({
  backendRoot: process.cwd(),
}));

vi.mock('../src/config/env.js', () => ({
  env: {
    backendRoot: testConfig.backendRoot,
    uploadPath: `${testConfig.backendRoot}/src/uploads`,
    COOKIE_SECRET: 'test-only-cookie-secret',
    CORS_ORIGINS: '',
    corsOrigins: [],
    isProduction: false,
    isDevelopment: false,
    isTest: true,
    LOG_LEVEL: 'error',
    MAX_UPLOAD_SIZE_MB: 5,
    RATE_LIMIT_WINDOW_MS: 900000,
    RATE_LIMIT_MAX: 300,
  },
}));

let app;

beforeAll(async () => {
  const { createApp } = await import('../src/app.js');
  app = createApp();
});

describe('single-origin frontend hosting', () => {
  it('serves the generated frontend assets', async () => {
    const page = await request(app).get('/');
    const scriptPath = page.text.match(/src="([^"]+\.js)"/)?.[1];

    expect(page.status).toBe(200);
    expect(scriptPath).toBeTruthy();

    const script = await request(app).get(scriptPath);
    expect(script.status).toBe(200);
    expect(script.headers['content-type']).toMatch(/javascript/);
  });

  it('serves the SPA entry point for client-side routes', async () => {
    const response = await request(app).get('/admin/products');

    expect(response.status).toBe(200);
    expect(response.text).toContain('<div id="root">');
  });

  it('keeps existing API routes under /api', async () => {
    const response = await request(app).get('/api/');

    expect(response.status).toBe(200);
    expect(response.body.data.endpoints.health).toBe('/api/health');
  });

  it('keeps unknown API routes as JSON 404 responses', async () => {
    const response = await request(app).get('/api/not-a-real-endpoint');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('applies CSRF origin checks to unsafe admin routes', async () => {
    const response = await request(app).post('/api/admin/auth/login');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CSRF_ORIGIN_FORBIDDEN');
  });

  it('does not send the SPA for missing upload paths', async () => {
    const response = await request(app).get('/uploads/missing-test-image.png');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
  });
});
