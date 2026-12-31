import fs from 'node:fs/promises';
import os from 'node:os';
import { existsSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const testConfig = vi.hoisted(() => ({
  backendRoot: process.cwd(),
  uploadPath: null,
  r2: {
    accountId: 'account-id',
    accessKeyId: 'access-key',
    secretAccessKey: 'secret-key',
    bucketName: 'arz-product-images',
    endpoint: 'https://account-id.r2.cloudflarestorage.com',
    publicUrl: 'https://images.example.com/',
  },
}));

vi.mock('../src/config/env.js', () => ({
  env: {
    backendRoot: testConfig.backendRoot,
    uploadPath: testConfig.uploadPath,
    r2: testConfig.r2,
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
  testConfig.uploadPath = await fs.mkdtemp(path.join(os.tmpdir(), 'arz-app-hosting-'));
  await fs.mkdir(path.join(testConfig.uploadPath, 'products'), { recursive: true });
  await fs.writeFile(
    path.join(testConfig.uploadPath, 'products', 'local.png'),
    Buffer.from('local image bytes')
  );

  const { createApp } = await import('../src/app.js');
  app = createApp();
});

afterAll(async () => {
  if (testConfig.uploadPath) {
    await fs.rm(testConfig.uploadPath, { recursive: true, force: true });
  }
});

describe('single-origin frontend hosting', () => {
  it('has the frontend build at the Express path and serves its assets', async () => {
    const frontendDistPath = path.resolve(testConfig.backendRoot, '..', 'frontend', 'dist');
    expect(existsSync(path.join(frontendDistPath, 'index.html'))).toBe(true);

    const page = await request(app).get('/');
    const scriptPath = page.text.match(/src="([^"]+\.js)"/)?.[1];
    const stylesheetPath = page.text.match(/href="([^"]+\.css)"/)?.[1];

    expect(page.status).toBe(200);
    expect(scriptPath).toBeTruthy();
    expect(stylesheetPath).toBeTruthy();

    const script = await request(app).get(scriptPath);
    const stylesheet = await request(app).get(stylesheetPath);
    expect(script.status).toBe(200);
    expect(script.headers['content-type']).toMatch(/javascript/);
    expect(stylesheet.status).toBe(200);
    expect(stylesheet.headers['content-type']).toMatch(/css/);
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

  it('continues serving local uploads before using the R2 fallback', async () => {
    const response = await request(app).get('/uploads/products/local.png');

    expect(response.status).toBe(200);
    expect(response.body.toString()).toBe('local image bytes');
  });

  it('redirects a missing local image to the matching R2 object URL', async () => {
    const response = await request(app).get('/uploads/products/legacy%20%231.png');

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(
      'https://images.example.com/products/legacy%20%231.png'
    );
  });

  it('does not redirect unsupported legacy upload paths', async () => {
    const response = await request(app).get('/uploads/unknown/image.png');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
  });
});
