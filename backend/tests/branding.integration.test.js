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
let previousSettings = [];
const createdLogoPaths = [];
const previousLogoFiles = [];
const runTag = crypto.randomBytes(4).toString('hex');
const settingKeys = [
  'branding_logo_desktop_path',
  'branding_logo_mobile_path',
  'branding_logo_width',
  'branding_logo_height',
  'announcement_messages',
];

describe('Store branding and announcement settings', () => {
  beforeAll(async () => {
    await ensureTestDatabase();
    const { env } = await import('../src/config/env.js');
    envRef = env;
    if (env.DB_NAME !== TEST_DB_NAME || TEST_DB_NAME !== 'arz_accessories_v2_test') {
      throw new Error('Branding integration tests require arz_accessories_v2_test');
    }
    const db = await import('../src/config/database.js');
    pool = db.getPool();
    closePool = db.closePool;
    app = (await import('../src/app.js')).createApp();
    const admin = await createTestAdmin(pool, {
      roleKey: 'super_admin',
      prefix: `branding_${runTag}`,
    });
    const login = await request(app).post('/api/admin/auth/login').send({
      email: admin.email,
      password: admin.password,
    });
    expect(login.status).toBe(200);
    superToken = login.body.data.accessToken;
    const [rows] = await pool.query(
      `SELECT setting_key, setting_value FROM store_settings WHERE setting_key IN (${settingKeys.map(() => '?').join(',')})`,
      settingKeys
    );
    previousSettings = rows;
    for (const setting of rows.filter((entry) => entry.setting_key.endsWith('_path') && entry.setting_value)) {
      const target = path.resolve(env.uploadPath, 'branding', path.basename(setting.setting_value));
      try {
        previousLogoFiles.push({ target, buffer: await fs.readFile(target) });
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error;
      }
    }
  });

  afterAll(async () => {
    if (envRef) {
      for (const imagePath of createdLogoPaths) {
        const target = path.resolve(envRef.uploadPath, 'branding', path.basename(imagePath));
        await fs.unlink(target).catch(() => {});
      }
      for (const { target, buffer } of previousLogoFiles) {
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, buffer);
      }
    }
    if (pool && previousSettings.length) {
      for (const setting of previousSettings) {
        await pool.execute(
          'UPDATE store_settings SET setting_value = ? WHERE setting_key = ?',
          [setting.setting_value, setting.setting_key]
        );
      }
    }
    if (closePool) await closePool();
  });

  it('serves editable announcements and enforces logo dimension limits', async () => {
    const adminResponse = await request(app)
      .get('/api/admin/settings')
      .set('Authorization', `Bearer ${superToken}`);
    expect(adminResponse.status).toBe(200);
    expect(adminResponse.body.data.settings.map((setting) => setting.key)).toEqual(
      expect.arrayContaining(settingKeys)
    );

    const publicResponse = await request(app).get('/api/settings/public');
    expect(publicResponse.status).toBe(200);
    expect(publicResponse.body.data.settings.announcement_messages).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'quality', enabled: true })])
    );

    const updatedMessages = [
      { id: `test-${runTag}`, text: 'Test announcement', enabled: true, sortOrder: 0 },
      { id: `disabled-${runTag}`, text: 'Hidden announcement', enabled: false, sortOrder: 1 },
    ];
    const saveResponse = await request(app)
      .put('/api/admin/settings')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        settings: {
          branding_logo_width: 220,
          branding_logo_height: 56,
          announcement_messages: updatedMessages,
        },
      });
    expect(saveResponse.status).toBe(200);
    const refreshed = await request(app).get('/api/settings/public');
    expect(refreshed.body.data.settings.announcement_messages).toEqual(updatedMessages);
    expect(refreshed.body.data.settings.branding_logo_width).toBe(220);

    const invalidSize = await request(app)
      .put('/api/admin/settings')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ settings: { branding_logo_width: 999 } });
    expect(invalidSize.status).toBe(422);
  });

  it('uploads, replaces, rejects invalid logo content, and removes persisted logo files', async () => {
    const upload = (variant, buffer, filename, contentType) => request(app)
      .post(`/api/admin/settings/branding/logos/${variant}`)
      .set('Authorization', `Bearer ${superToken}`)
      .attach('image', buffer, { filename, contentType });

    const first = await upload('desktop', createMinimalPngBuffer(), 'logo.png', 'image/png');
    expect(first.status).toBe(201);
    const firstPath = first.body.data.branding.imagePath;
    createdLogoPaths.push(firstPath);
    expect(firstPath).toMatch(/^\/uploads\/branding\/.+\.png$/);

    const invalid = await upload('desktop', Buffer.from('not-an-image-payload'), 'bad.png', 'image/png');
    expect(invalid.status).toBe(422);
    const afterInvalid = await request(app).get('/api/settings/public');
    expect(afterInvalid.body.data.settings.branding_logo_desktop_path).toBe(firstPath);
    const firstFile = path.resolve(envRef.uploadPath, 'branding', path.basename(firstPath));
    await expect(fs.access(firstFile)).resolves.toBeUndefined();

    const second = await upload('desktop', createMinimalJpegBuffer(), 'logo-new.jpg', 'image/jpeg');
    expect(second.status).toBe(201);
    const secondPath = second.body.data.branding.imagePath;
    createdLogoPaths.push(secondPath);
    expect(secondPath).toMatch(/^\/uploads\/branding\/.+\.jpg$/);
    expect(secondPath).not.toBe(firstPath);
    await expect(fs.access(firstFile)).rejects.toThrow();
    expect((await request(app).get(secondPath)).status).toBe(200);

    const mobile = await upload('mobile', createMinimalPngBuffer(), 'logo-mobile.png', 'image/png');
    expect(mobile.status).toBe(201);
    const mobilePath = mobile.body.data.branding.imagePath;
    createdLogoPaths.push(mobilePath);
    expect(mobilePath).toMatch(/^\/uploads\/branding\/.+\.png$/);

    const removed = await request(app)
      .delete('/api/admin/settings/branding/logos/desktop')
      .set('Authorization', `Bearer ${superToken}`);
    expect(removed.status).toBe(200);
    expect(removed.body.data.branding.imagePath).toBe('');
    await expect(fs.access(path.resolve(envRef.uploadPath, 'branding', path.basename(secondPath)))).rejects.toThrow();

    const publicSettings = await request(app).get('/api/settings/public');
    expect(publicSettings.body.data.settings.branding_logo_desktop_path).toBe('');
    expect(publicSettings.body.data.settings.branding_logo_mobile_path).toBe(mobilePath);

    await request(app)
      .delete('/api/admin/settings/branding/logos/mobile')
      .set('Authorization', `Bearer ${superToken}`);
  });
});
