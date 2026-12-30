import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createMinimalJpegBuffer,
  createMinimalPngBuffer,
  createTestAdmin,
  ensureTestDatabase,
  TEST_DB_NAME,
} from './helpers/testDb.js';

let app;
let pool;
let closePool;
let envRef;
let superToken;
const runTag = crypto.randomBytes(4).toString('hex');

describe('Category image upload, replace, remove, and storefront visibility', () => {
  let categoryId;
  let categorySlug;
  let firstImagePath;
  let replacedImagePath;

  beforeAll(async () => {
    await ensureTestDatabase();
    const { env } = await import('../src/config/env.js');
    envRef = env;
    if (env.DB_NAME !== TEST_DB_NAME || TEST_DB_NAME !== 'arz_accessories_v2_test') {
      throw new Error('Category image integration tests require arz_accessories_v2_test');
    }
    const db = await import('../src/config/database.js');
    pool = db.getPool();
    closePool = db.closePool;
    app = (await import('../src/app.js')).createApp();
    const superAdmin = await createTestAdmin(pool, {
      roleKey: 'super_admin',
      prefix: `cat_img_${runTag}`,
    });

    const loginRes = await request(app).post('/api/admin/auth/login').send({
      email: superAdmin.email,
      password: superAdmin.password,
    });
    expect(loginRes.status).toBe(200);
    superToken = loginRes.body.data.accessToken;
  });

  afterAll(async () => {
    if (envRef && replacedImagePath) {
      const target = path.resolve(envRef.uploadPath, 'categories', path.basename(replacedImagePath));
      await fs.unlink(target).catch(() => {});
    }
    if (closePool) await closePool();
  });

  it('creates a category and uploads a verified image securely', async () => {
    const createRes = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        slug: `cat-img-test-${runTag}`,
        isActive: true,
        translations: {
          en: { name: `Cases ${runTag}` },
          ar: { name: `كفرات ${runTag}` },
        },
      });

    expect(createRes.status).toBe(201);
    categoryId = createRes.body.data.category.id;
    categorySlug = createRes.body.data.category.slug;

    const uploadRes = await request(app)
      .post(`/api/admin/categories/${categoryId}/image`)
      .set('Authorization', `Bearer ${superToken}`)
      .attach('image', createMinimalPngBuffer(), {
        filename: 'cases.png',
        contentType: 'image/png',
      });

    expect(uploadRes.status).toBe(201);
    firstImagePath = uploadRes.body.data.category.imagePath;
    expect(firstImagePath).toMatch(/^\/uploads\/categories\/.+\.png$/);

    // Public category API returns the uploaded image
    const publicRes = await request(app).get(`/api/categories/${categorySlug}`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.data.category.imagePath).toBe(firstImagePath);

    const listRes = await request(app).get('/api/categories');
    expect(listRes.status).toBe(200);
    const listed = listRes.body.data.categories.find((c) => c.id === categoryId);
    expect(listed.imagePath).toBe(firstImagePath);
  });

  it('rejects spoofed/invalid files for category images', async () => {
    const fakePng = Buffer.from('not-a-real-image-payload-123456');
    const res = await request(app)
      .post(`/api/admin/categories/${categoryId}/image`)
      .set('Authorization', `Bearer ${superToken}`)
      .attach('image', fakePng, {
        filename: 'fake.png',
        contentType: 'image/png',
      });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('replaces a category image and removes the previous file from disk', async () => {
    const replaceRes = await request(app)
      .post(`/api/admin/categories/${categoryId}/image`)
      .set('Authorization', `Bearer ${superToken}`)
      .attach('image', createMinimalJpegBuffer(), {
        filename: 'cases-updated.jpg',
        contentType: 'image/jpeg',
      });

    expect(replaceRes.status).toBe(201);
    replacedImagePath = replaceRes.body.data.category.imagePath;
    expect(replacedImagePath).toMatch(/^\/uploads\/categories\/.+\.jpg$/);
    expect(replacedImagePath).not.toBe(firstImagePath);

    // Verify previous file was cleaned up
    const oldFile = path.resolve(envRef.uploadPath, 'categories', path.basename(firstImagePath));
    await expect(fs.access(oldFile)).rejects.toThrow();

    // Verify category record still preserved with new image
    const publicRes = await request(app).get(`/api/categories/${categorySlug}`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.data.category.name).toBe(`Cases ${runTag}`);
    expect(publicRes.body.data.category.imagePath).toBe(replacedImagePath);
  });

  it('removes a category image while preserving the category record', async () => {
    const deleteRes = await request(app)
      .delete(`/api/admin/categories/${categoryId}/image`)
      .set('Authorization', `Bearer ${superToken}`);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data.category.imagePath).toBeNull();

    const oldFile = path.resolve(envRef.uploadPath, 'categories', path.basename(replacedImagePath));
    await expect(fs.access(oldFile)).rejects.toThrow();

    const publicRes = await request(app).get(`/api/categories/${categorySlug}`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.data.category.imagePath).toBeNull();
    expect(publicRes.body.data.category.name).toBe(`Cases ${runTag}`);
  });
});
