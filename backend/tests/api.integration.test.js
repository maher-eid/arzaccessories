import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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
let superToken;
let orderManagerToken;
let superAdmin;
let orderManager;
let processOrderNotificationQueue;

const runTag = crypto.randomBytes(4).toString('hex');

describe('Arz Accessories 2.0 — Phase 3 API Integration Suite', () => {
  let categoryId;
  let subcategoryId;
  let collectionId;
  let iphone16ProId;
  let simpleProductId;
  let simpleProductSlug;
  let variantProductId;
  let variantProductSlug;
  let variantBlackId;
  let variantBlueId;

  beforeAll(async () => {
    await ensureTestDatabase();

    const { env } = await import('../src/config/env.js');
    if (env.DB_NAME !== TEST_DB_NAME) {
      throw new Error('API environment is not configured for the isolated test database');
    }

    const dbMod = await import('../src/config/database.js');
    pool = dbMod.getPool();
    closePool = dbMod.closePool;
    ({ processOrderNotificationQueue } = await import('../src/services/orderNotification.service.js'));

    const appMod = await import('../src/app.js');
    app = appMod.createApp();

    superAdmin = await createTestAdmin(pool, { roleKey: 'super_admin', prefix: `super_${runTag}` });
    orderManager = await createTestAdmin(pool, {
      roleKey: 'order_manager',
      prefix: `ordmgr_${runTag}`,
    });

    const superLogin = await request(app)
      .post('/api/admin/auth/login')
      .send({ email: superAdmin.email, password: superAdmin.password });
    expect(superLogin.status).toBe(200);
    superToken = superLogin.body.data.accessToken;

    const ordLogin = await request(app)
      .post('/api/admin/auth/login')
      .send({ email: orderManager.email, password: orderManager.password });
    expect(ordLogin.status).toBe(200);
    orderManagerToken = ordLogin.body.data.accessToken;
  });

  afterAll(async () => {
    if (app && superToken && simpleProductId) {
      const prodRes = await request(app)
        .get(`/api/admin/products/${simpleProductId}`)
        .set('Authorization', `Bearer ${superToken}`);
      const remainingImages = prodRes.body?.data?.product?.images || [];
      for (const img of remainingImages) {
        await request(app)
          .delete(`/api/admin/products/${simpleProductId}/images/${img.id}`)
          .set('Authorization', `Bearer ${superToken}`);
      }
    }
    if (closePool) {
      await closePool();
    }
  });

  describe('1. Health, Public Reference Data & Security Baseline', () => {
    it('connects the API only to the separate test database', async () => {
      const { env } = await import('../src/config/env.js');
      expect(env.DB_NAME).toBe(TEST_DB_NAME);
      expect(TEST_DB_NAME).toBe('arz_accessories_v2_test');
    });

    it('returns API metadata, health, and DB readiness', async () => {
      const apiRes = await request(app).get('/api');
      expect(apiRes.status).toBe(200);
      expect(apiRes.body.data.phase).toBe('phase-5-dynamic-storefront');

      const readyRes = await request(app).get('/api/health/ready');
      expect(readyRes.status).toBe(200);
      expect(readyRes.body.data.database.status).toBe('connected');
    });

    it('returns seeded iPhone models X through 18 Pro Max and EXCLUDES regular iPhone 18', async () => {
      const res = await request(app).get('/api/iphone-models');
      expect(res.status).toBe(200);
      const names = res.body.data.models.map((m) => m.modelName);
      expect(names).toContain('iPhone X');
      expect(names).toContain('iPhone 16 Pro');
      expect(names).toContain('iPhone 17 Pro Max');
      expect(names).toContain('iPhone 18 Pro');
      expect(names).toContain('iPhone 18 Pro Max');
      expect(names).not.toContain('iPhone 18');

      const m16 = res.body.data.models.find((m) => m.slug === 'iphone-16-pro');
      iphone16ProId = m16.id;
    });

    it('rejects unauthenticated requests to admin endpoints with 401', async () => {
      const checks = [
        request(app).get('/api/admin/products'),
        request(app).post('/api/admin/products').send({}),
        request(app).get('/api/admin/inventory'),
        request(app).get('/api/admin/orders'),
        request(app).get('/api/admin/settings'),
      ];
      const results = await Promise.all(checks);
      for (const r of results) {
        expect(r.status).toBe(401);
        expect(r.body.success).toBe(false);
      }
    });

    it('enforces RBAC permissions (order_manager cannot manage products or inventory)', async () => {
      const prodRes = await request(app)
        .post('/api/admin/products')
        .set('Authorization', `Bearer ${orderManagerToken}`)
        .send({});
      expect(prodRes.status).toBe(403);

      const invRes = await request(app)
        .get('/api/admin/inventory')
        .set('Authorization', `Bearer ${orderManagerToken}`);
      expect(invRes.status).toBe(403);

      const ordRes = await request(app)
        .get('/api/admin/orders')
        .set('Authorization', `Bearer ${orderManagerToken}`);
      expect(ordRes.status).toBe(200);
    });

    it('exposes only public settings on /api/settings/public', async () => {
      const res = await request(app).get('/api/settings/public');
      expect(res.status).toBe(200);
      expect(res.body.data.settings.payment_cod_enabled).toBe(true);
      expect(res.body.data.settings.stock_badge_rule).toBe('greater_than_threshold');
      expect(res.body.data.settings.stock_badge_threshold).toBe(3);
      expect(res.body.data.settings).not.toHaveProperty('low_stock_alert_threshold');
    });

    it('serves only currently active storefront banners from the existing banner table', async () => {
      const bannerIds = [];
      try {
        const cases = [
          { title: `Active ${runTag}`, start: null, end: null, active: 1 },
          { title: `Inactive ${runTag}`, start: null, end: null, active: 0 },
          { title: `Future ${runTag}`, start: new Date(Date.now() + 86400000), end: null, active: 1 },
          { title: `Expired ${runTag}`, start: null, end: new Date(Date.now() - 86400000), active: 1 },
        ];
        for (const banner of cases) {
          const [insert] = await pool.execute(
            `INSERT INTO banners
              (title, subtitle, image_path, button_text, button_url, sort_order, starts_at, ends_at, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              banner.title,
              'Test-only banner',
              '/uploads/test-banner.jpg',
              'Shop',
              '/shop',
              9999,
              banner.start,
              banner.end,
              banner.active,
            ]
          );
          bannerIds.push(Number(insert.insertId));
        }

        const res = await request(app).get('/api/banners');
        expect(res.status).toBe(200);
        const returnedIds = res.body.data.banners.map((item) => item.id);
        const banner = res.body.data.banners.find((item) => item.id === bannerIds[0]);
        expect(banner).toMatchObject({
          title: `Active ${runTag}`,
          imagePath: '/uploads/test-banner.jpg',
          buttonUrl: '/shop',
        });
        expect(banner).not.toHaveProperty('isActive');
        expect(banner).not.toHaveProperty('costPrice');
        expect(returnedIds).not.toContain(bannerIds[1]);
        expect(returnedIds).not.toContain(bannerIds[2]);
        expect(returnedIds).not.toContain(bannerIds[3]);
      } finally {
        if (bannerIds.length > 0) {
          await pool.execute(
            `DELETE FROM banners WHERE id IN (${bannerIds.map(() => '?').join(',')})`,
            bannerIds
          );
        }
      }
    });

    it('manages uploaded homepage banners through authenticated admin routes', async () => {
      let bannerId;
      let originalImagePath;
      try {
        const createRes = await request(app)
          .post('/api/admin/settings/banners')
          .set('Authorization', `Bearer ${superToken}`)
          .field('title', `Managed ${runTag}`)
          .field('buttonText', 'Shop now')
          .field('buttonUrl', '/shop')
          .attach('image', createMinimalPngBuffer(), 'homepage-banner.png');
        expect(createRes.status).toBe(201);
        bannerId = createRes.body.data.banner.id;
        originalImagePath = createRes.body.data.banner.imagePath;

        const listed = await request(app)
          .get('/api/admin/settings/banners')
          .set('Authorization', `Bearer ${superToken}`);
        expect(listed.status).toBe(200);
        expect(listed.body.data.banners.find((banner) => banner.id === bannerId).title)
          .toBe(`Managed ${runTag}`);

        const updateRes = await request(app)
          .put(`/api/admin/settings/banners/${bannerId}`)
          .set('Authorization', `Bearer ${superToken}`)
          .field('title', `Updated ${runTag}`)
          .field('isActive', 'false')
          .attach('image', createMinimalPngBuffer(), 'replacement-banner.png');
        expect(updateRes.status).toBe(200);
        expect(updateRes.body.data.banner).toMatchObject({
          title: `Updated ${runTag}`,
          isActive: false,
        });
        expect(updateRes.body.data.banner.imagePath).not.toBe(originalImagePath);
        expect((await request(app).get(originalImagePath)).status).toBe(404);

        const reorderRes = await request(app)
          .patch('/api/admin/settings/banners/reorder')
          .set('Authorization', `Bearer ${superToken}`)
          .send({ orderedIds: [bannerId] });
        expect(reorderRes.status).toBe(200);

        const publicRes = await request(app).get('/api/banners');
        expect(publicRes.status).toBe(200);
        expect(publicRes.body.data.banners.map((banner) => banner.id)).not.toContain(bannerId);

        const deleteRes = await request(app)
          .delete(`/api/admin/settings/banners/${bannerId}`)
          .set('Authorization', `Bearer ${superToken}`);
        expect(deleteRes.status).toBe(200);
        expect((await request(app).get(updateRes.body.data.banner.imagePath)).status).toBe(404);
      } finally {
        if (bannerId) {
          await pool.execute('DELETE FROM banners WHERE id = ?', [bannerId]);
        }
      }
    });

    it('sets security headers via Helmet', async () => {
      const res = await request(app).get('/api/health');
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });
  });

  describe('2. Dynamic Categories, Collections & iPhone Models Management', () => {
    it('creates parent category and subcategory in EN and AR', async () => {
      const parentRes = await request(app)
        .post('/api/admin/categories')
        .set('Authorization', `Bearer ${superToken}`)
        .send({
          slug: `lifestyle-${runTag}`,
          translations: {
            en: { name: `Lifestyle ${runTag}`, description: 'Everyday lifestyle accessories' },
            ar: { name: `لايف ستايل ${runTag}`, description: 'إكسسوارات يومية' },
          },
        });
      expect(parentRes.status).toBe(201);
      categoryId = parentRes.body.data.category.id;

      const subRes = await request(app)
        .post('/api/admin/categories')
        .set('Authorization', `Bearer ${superToken}`)
        .send({
          parentId: categoryId,
          slug: `sunglasses-${runTag}`,
          translations: {
            en: { name: `Sunglasses ${runTag}` },
            ar: { name: `نظارات شمسية ${runTag}` },
          },
        });
      expect(subRes.status).toBe(201);
      subcategoryId = subRes.body.data.category.id;

      const pubCatsAr = await request(app).get('/api/categories?lang=ar');
      expect(pubCatsAr.status).toBe(200);
      const found = pubCatsAr.body.data.categories.find((c) => c.id === categoryId);
      expect(found.name).toBe(`لايف ستايل ${runTag}`);
    });

    it('creates a bilingual collection', async () => {
      const colRes = await request(app)
        .post('/api/admin/collections')
        .set('Authorization', `Bearer ${superToken}`)
        .send({
          slug: `summer-edit-${runTag}`,
          translations: {
            en: { name: `Summer Edit ${runTag}` },
            ar: { name: `تشكيلة الصيف ${runTag}` },
          },
        });
      expect(colRes.status).toBe(201);
      collectionId = colRes.body.data.collection.id;
    });
  });

  describe('3. Product Catalog CRUD (Simple & Variant Products, EN/AR, Private Cost Guard)', () => {
    it('creates a simple lifestyle product (NO variants, NO iPhone compatibility) with EN/AR & private costPrice', async () => {
      const res = await request(app)
        .post('/api/admin/products')
        .set('Authorization', `Bearer ${superToken}`)
        .send({
          categoryId,
          subcategoryId,
          sku: `SG-${runTag}-001`,
          slug: `classic-sunglasses-${runTag}`,
          productType: 'sunglasses',
          price: 45,
          originalPrice: 60,
          costPrice: 18.5,
          stockQuantity: 10,
          isFeatured: true,
          isNewArrival: true,
          isBestSeller: true,
          status: 'active',
          collectionIds: [collectionId],
          translations: {
            en: {
              name: `Classic Sunglasses ${runTag}`,
              description: 'Polarized UV400 sunglasses',
              metaTitle: 'Classic Sunglasses EN',
              metaDescription: 'SEO description EN',
            },
            ar: {
              name: `نظارات كلاسيكية ${runTag}`,
              description: 'نظارات شمسية مستقطبة',
              metaTitle: 'نظارات كلاسيكية AR',
              metaDescription: 'وصف SEO',
            },
          },
        });

      expect(res.status).toBe(201);
      const product = res.body.data.product;
      simpleProductId = product.id;
      simpleProductSlug = product.slug;
      expect(product.costPrice).toBe(18.5);
      expect(product.hasVariants).toBe(false);
      expect(product).not.toHaveProperty('pickupAvailable');
      expect(product.compatibleIphoneModels).toEqual([]);
      expect(product.stock.badge).toBe('low_quantity'); // qty 10 > 3 => low_quantity badge!
    });

    it('creates a product WITH flexible variants AND optional iPhone compatibility', async () => {
      const res = await request(app)
        .post('/api/admin/products')
        .set('Authorization', `Bearer ${superToken}`)
        .send({
          categoryId,
          sku: `CASE-${runTag}-BASE`,
          slug: `leather-case-${runTag}`,
          productType: 'case',
          price: 25,
          costPrice: 9.0,
          hasVariants: true,
          compatibleIphoneModelIds: [iphone16ProId],
          translations: {
            en: { name: `Leather Case ${runTag}`, description: 'MagSafe leather case' },
            ar: { name: `كفر جلد ${runTag}`, description: 'كفر جلد ماج سيف' },
          },
          variants: [
            {
              sku: `CASE-${runTag}-BLK`,
              title: 'Obsidian Black',
              price: 28,
              costPrice: 10,
              stockQuantity: 3,
              iphoneModelId: iphone16ProId,
              attributes: [{ attributeCode: 'color', labelEn: 'Black', labelAr: 'أسود', swatchValue: '#111111' }],
            },
            {
              sku: `CASE-${runTag}-BLU`,
              title: 'Cedar Blue',
              price: 25,
              costPrice: 9,
              stockQuantity: 0,
              iphoneModelId: iphone16ProId,
              attributes: [{ attributeCode: 'color', labelEn: 'Blue', labelAr: 'أزرق', swatchValue: '#224466' }],
            },
          ],
        });

      expect(res.status).toBe(201);
      const product = res.body.data.product;
      variantProductId = product.id;
      variantProductSlug = product.slug;
      expect(product.variants).toHaveLength(2);
      variantBlackId = product.variants.find((v) => v.sku === `CASE-${runTag}-BLK`).id;
      variantBlueId = product.variants.find((v) => v.sku === `CASE-${runTag}-BLU`).id;
      // Verify stock badge rule: 3 -> 'none', 0 -> 'out_of_stock'
      expect(product.variants.find((v) => v.id === variantBlackId).stock.badge).toBe('none');
      expect(product.variants.find((v) => v.id === variantBlueId).stock.badge).toBe('out_of_stock');
    });

    it('NEVER exposes costPrice or internal admin fields on public product endpoints', async () => {
      const detailRes = await request(app).get(`/api/products/${simpleProductSlug}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.product).not.toHaveProperty('costPrice');
      expect(detailRes.body.data.product).not.toHaveProperty('rawStockQuantity');
      expect(detailRes.body.data.product).not.toHaveProperty('pickupAvailable');

      const varDetailRes = await request(app).get(`/api/products/${variantProductSlug}?lang=ar`);
      expect(varDetailRes.status).toBe(200);
      expect(varDetailRes.body.data.product.name).toBe(`كفر جلد ${runTag}`);
      expect(varDetailRes.body.data.product).not.toHaveProperty('costPrice');
      for (const v of varDetailRes.body.data.product.variants) {
        expect(v).not.toHaveProperty('costPrice');
      }
    });

    it('supports search, filtering, sorting, pagination, featured, new-arrivals, and best-sellers', async () => {
      const searchEn = await request(app).get(`/api/products/search?q=${encodeURIComponent(runTag)}`);
      expect(searchEn.status).toBe(200);
      expect(searchEn.body.data.length).toBe(2);

      const searchAr = await request(app).get(
        `/api/products/search?q=${encodeURIComponent(`نظارات كلاسيكية ${runTag}`)}`
      );
      expect(searchAr.status).toBe(200);
      expect(searchAr.body.data.map((p) => p.id)).toContain(simpleProductId);

      const byIphone = await request(app).get('/api/products?iphoneModel=iphone-16-pro');
      expect(byIphone.status).toBe(200);
      expect(byIphone.body.data.map((p) => p.id)).toContain(variantProductId);
      expect(byIphone.body.data.map((p) => p.id)).not.toContain(simpleProductId);

      const byPrice = await request(app).get(
        `/api/products?q=${encodeURIComponent(runTag)}&minPrice=30&maxPrice=50&sort=price_desc&page=1&limit=1`
      );
      expect(byPrice.status).toBe(200);
      expect(byPrice.body.data).toHaveLength(1);
      expect(byPrice.body.data[0].id).toBe(simpleProductId);
      expect(byPrice.body.meta.pagination.total).toBe(1);

      const featured = await request(app).get(`/api/products/featured?q=${encodeURIComponent(runTag)}`);
      expect(featured.status).toBe(200);
      expect(featured.body.data.map((p) => p.id)).toContain(simpleProductId);

      const newArrivals = await request(app).get(`/api/products/new-arrivals?q=${encodeURIComponent(runTag)}`);
      expect(newArrivals.status).toBe(200);
      expect(newArrivals.body.data.map((p) => p.id)).toContain(simpleProductId);

      const bestSellers = await request(app).get(`/api/products/best-sellers?q=${encodeURIComponent(runTag)}`);
      expect(bestSellers.status).toBe(200);
      expect(bestSellers.body.data.map((p) => p.id)).toContain(simpleProductId);
    });

    it('defends against SQL injection payloads in search and filter params', async () => {
      const sqli = await request(app).get(
        `/api/products/search?q=${encodeURIComponent("' OR '1'='1' -- ")}`
      );
      expect(sqli.status).toBe(200);
      expect(sqli.body.data).toEqual([]);
    });

    it('updates product fields and status safely', async () => {
      const updRes = await request(app)
        .put(`/api/admin/products/${simpleProductId}`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ price: 42.5 });
      expect(updRes.status).toBe(200);
      expect(updRes.body.data.product.price).toBe(42.5);

      const statusRes = await request(app)
        .patch(`/api/admin/products/${simpleProductId}/status`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ status: 'draft' });
      expect(statusRes.status).toBe(200);

      const hiddenRes = await request(app).get(`/api/products/${simpleProductSlug}`);
      expect(hiddenRes.status).toBe(404);

      const restoreRes = await request(app)
        .patch(`/api/admin/products/${simpleProductId}/status`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ status: 'active' });
      expect(restoreRes.status).toBe(200);
    });
  });

  describe('4. Secure Product Image Uploads', () => {
    it('uploads multiple genuine images, selects main image, reorders, and deletes cleanly', async () => {
      const uploadRes = await request(app)
        .post(`/api/admin/products/${simpleProductId}/images`)
        .set('Authorization', `Bearer ${superToken}`)
        .attach('images', createMinimalPngBuffer(), { filename: 'one.png', contentType: 'image/png' })
        .attach('images', createMinimalJpegBuffer(), { filename: 'two.jpg', contentType: 'image/jpeg' })
        .attach('images', createMinimalPngBuffer(), { filename: 'three.png', contentType: 'image/png' });

      expect(uploadRes.status).toBe(201);
      expect(uploadRes.body.data.images).toHaveLength(3);
      const [img1, img2, img3] = uploadRes.body.data.images;
      expect(img1.isMain).toBe(true);
      expect(img1.imagePath).toMatch(/^\/uploads\/products\/[a-f0-9-]+\.png$/);

      const mainRes = await request(app)
        .patch(`/api/admin/products/${simpleProductId}/images/${img2.id}/main`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(mainRes.status).toBe(200);
      expect(mainRes.body.data.images.find((i) => i.id === img2.id).isMain).toBe(true);

      const secondaryRes = await request(app)
        .patch(`/api/admin/products/${simpleProductId}/images/secondary`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ imageId: img1.id });
      expect(secondaryRes.status).toBe(200);
      expect(secondaryRes.body.data.images.find((i) => i.id === img1.id).isSecondary).toBe(true);

      const sameAsSecondaryPrimary = await request(app)
        .patch(`/api/admin/products/${simpleProductId}/images/${img1.id}/main`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(sameAsSecondaryPrimary.status).toBe(409);

      const sameAsPrimarySecondary = await request(app)
        .patch(`/api/admin/products/${simpleProductId}/images/secondary`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ imageId: img2.id });
      expect(sameAsPrimarySecondary.status).toBe(409);

      const replaceSecondary = await request(app)
        .patch(`/api/admin/products/${simpleProductId}/images/secondary`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ imageId: img3.id });
      expect(replaceSecondary.status).toBe(200);
      expect(replaceSecondary.body.data.images.find((i) => i.id === img1.id).isSecondary).toBe(false);
      expect(replaceSecondary.body.data.images.find((i) => i.id === img3.id).isSecondary).toBe(true);

      const clearSecondary = await request(app)
        .patch(`/api/admin/products/${simpleProductId}/images/secondary`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ imageId: null });
      expect(clearSecondary.status).toBe(200);
      expect(clearSecondary.body.data.images.every((image) => !image.isSecondary)).toBe(true);

      await request(app)
        .patch(`/api/admin/products/${simpleProductId}/images/secondary`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ imageId: img1.id });
      const publicProduct = await request(app).get(`/api/products/${simpleProductSlug}`);
      expect(publicProduct.status).toBe(200);
      expect(publicProduct.body.data.product.secondaryImage).toBe(img1.imagePath);

      const reorderRes = await request(app)
        .patch(`/api/admin/products/${simpleProductId}/images/reorder`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ imageIds: [img2.id, img1.id, img3.id] });
      expect(reorderRes.status).toBe(200);

      const delRes = await request(app)
        .delete(`/api/admin/products/${simpleProductId}/images/${img1.id}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(delRes.status).toBe(200);
      expect(delRes.body.data.images).toHaveLength(2);
      expect(delRes.body.data.images.every((image) => !image.isSecondary)).toBe(true);
    });

    it('rejects spoofed executable content disguised as PNG and PHP extensions', async () => {
      const spoofed = await request(app)
        .post(`/api/admin/products/${simpleProductId}/images`)
        .set('Authorization', `Bearer ${superToken}`)
        .attach('images', Buffer.from('<?php echo "hacked"; ?>'), {
          filename: 'shell.png',
          contentType: 'image/png',
        });
      expect(spoofed.status).toBe(422);

      const phpExt = await request(app)
        .post(`/api/admin/products/${simpleProductId}/images`)
        .set('Authorization', `Bearer ${superToken}`)
        .attach('images', Buffer.from('<?php echo "hacked"; ?>'), {
          filename: 'shell.php',
          contentType: 'application/x-php',
        });
      expect(phpExt.status).toBe(422);
    });
  });

  describe('5. Inventory Management APIs', () => {
    it('tracks initial stock movement, manual adjustment, idempotency, and prevents negative stock', async () => {
      const invRes = await request(app)
        .get(`/api/admin/inventory/${simpleProductId}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(invRes.status).toBe(200);
      expect(invRes.body.data.inventory.stockQuantity).toBe(10);
      expect(invRes.body.data.inventory.movements[0].movementType).toBe('initial_stock');

      const adjKey = `inv-adj-${runTag}-1`;
      const adjRes1 = await request(app)
        .post('/api/admin/inventory/adjust')
        .set('Authorization', `Bearer ${superToken}`)
        .set('Idempotency-Key', adjKey)
        .send({
          productId: simpleProductId,
          quantityChange: -2,
          movementType: 'manual_adjustment',
          reason: 'Cycle count adjustment',
        });
      expect(adjRes1.status).toBe(201);
      expect(adjRes1.body.data.currentStock).toBe(8);

      // Replay with same idempotency key does NOT double-adjust
      const adjRes2 = await request(app)
        .post('/api/admin/inventory/adjust')
        .set('Authorization', `Bearer ${superToken}`)
        .set('Idempotency-Key', adjKey)
        .send({
          productId: simpleProductId,
          quantityChange: -2,
          movementType: 'manual_adjustment',
          reason: 'Cycle count adjustment',
        });
      expect(adjRes2.status).toBe(200);
      expect(adjRes2.body.data.idempotentReplay).toBe(true);
      expect(adjRes2.body.data.currentStock).toBe(8);

      // Negative stock prevented
      const negRes = await request(app)
        .post('/api/admin/inventory/adjust')
        .set('Authorization', `Bearer ${superToken}`)
        .send({
          productId: simpleProductId,
          quantityChange: -999,
          movementType: 'manual_adjustment',
          reason: 'Should fail',
        });
      expect(negRes.status).toBe(409);
      expect(negRes.body.error.code).toBe('NEGATIVE_STOCK_PREVENTED');
    });

    it('lists low-stock (respecting custom threshold) and out-of-stock items', async () => {
      const lowRes = await request(app)
        .get('/api/admin/inventory/low-stock?threshold=10&limit=100')
        .set('Authorization', `Bearer ${superToken}`);
      expect(lowRes.status).toBe(200);
      const ids = lowRes.body.data.map((i) => `${i.productId}:${i.variantId ?? 's'}`);
      expect(ids).toContain(`${simpleProductId}:s`);
      expect(ids).toContain(`${variantProductId}:${variantBlackId}`);

      const oosRes = await request(app)
        .get('/api/admin/inventory/out-of-stock')
        .set('Authorization', `Bearer ${superToken}`);
      expect(oosRes.status).toBe(200);
      const oosIds = oosRes.body.data.map((i) => `${i.productId}:${i.variantId ?? 's'}`);
      expect(oosIds).toContain(`${variantProductId}:${variantBlueId}`);
    });
  });

  describe('6. Orders, Price Integrity, Idempotency, Cancellation & Concurrency', () => {
    let createdOrderId;
    let createdOrderNumber;
    let createdTrackingToken;

    it('rejects invalid customer data and unavailable products', async () => {
      const badCust = await request(app).post('/api/orders').send({
        customerName: 'A',
        customerPhone: '12',
        shippingCity: '',
        shippingAddress: '',
        items: [],
      });
      expect(badCust.status).toBe(422);

      const badProd = await request(app)
        .post('/api/orders')
        .send({
          customerName: 'Test Buyer',
          customerPhone: '70123456',
          shippingCity: 'Beirut',
          shippingAddress: 'Hamra Main Street 10',
          items: [{ productId: 9999999, quantity: 1 }],
        });
      expect(badProd.status).toBe(400);
    });

    it('ignores manipulated frontend prices, deduplicates idempotent submissions, and deducts stock once', async () => {
      const orderKey = `ord-key-${runTag}-1`;
      const payload = {
        customerName: 'Layla Hassan',
        customerPhone: '+96170111222',
        shippingCity: 'Beirut',
        shippingArea: 'Achrafieh',
        shippingAddress: 'Sassine Square Building 4',
        customerNote: 'Please call before arrival',
        paymentMethod: 'cod',
        // Malicious manipulated prices (MUST be ignored!)
        price: 0.01,
        unitPrice: 0.01,
        subtotal: 0.01,
        total: 0.01,
        shippingFee: 0,
        items: [
          { productId: simpleProductId, quantity: 2, unitPrice: 0.01, price: 0.01 },
          { productId: variantProductId, variantId: variantBlackId, quantity: 1, unitPrice: 0.01 },
        ],
      };

      const res1 = await request(app)
        .post('/api/orders')
        .set('Idempotency-Key', orderKey)
        .send(payload);
      expect(res1.status).toBe(201);
      const order = res1.body.data.order;
      createdOrderId = order.id;
      createdOrderNumber = order.orderNumber;
      createdTrackingToken = order.trackingToken;

      // Server ignores the submitted fee and applies the standard $4 delivery rate.
      expect(order.subtotal).toBe(113);
      expect(order.shippingFee).toBe(4);
      expect(order.total).toBe(117);
      expect(order).not.toHaveProperty('adminNote');
      expect(order.items[0]).not.toHaveProperty('costPrice');
      const [notificationRows] = await pool.execute(
        'SELECT COUNT(*) AS count FROM order_notification_outbox WHERE order_id = ?',
        [createdOrderId]
      );
      expect(Number(notificationRows[0].count)).toBe(1);

      // Duplicate replay returns 200 without re-deducting stock
      const res2 = await request(app)
        .post('/api/orders')
        .set('Idempotency-Key', orderKey)
        .send(payload);
      expect(res2.status).toBe(200);
      expect(res2.body.data.idempotentReplay).toBe(true);
      expect(res2.body.data.order.id).toBe(createdOrderId);
      const [replayRows] = await pool.execute(
        'SELECT COUNT(*) AS count FROM order_notification_outbox WHERE order_id = ?',
        [createdOrderId]
      );
      expect(Number(replayRows[0].count)).toBe(1);

      // Verify exact stock: simple 8 - 2 = 6; variantBlack 3 - 1 = 2
      const invSimple = await request(app)
        .get(`/api/admin/inventory/${simpleProductId}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(invSimple.body.data.inventory.stockQuantity).toBe(6);

      const invVar = await request(app)
        .get(`/api/admin/inventory/${variantProductId}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(
        invVar.body.data.inventory.variants.find((v) => v.id === variantBlackId).stockQuantity
      ).toBe(2);
    });

    it('leaves queued notifications pending when SMTP is not configured in test mode', async () => {
      const result = await processOrderNotificationQueue();
      expect(result).toEqual({ status: 'smtp_not_configured', processed: 0 });
      const [rows] = await pool.execute(
        'SELECT status FROM order_notification_outbox WHERE order_id = ?',
        [createdOrderId]
      );
      expect(rows[0].status).toBe('pending');
    });

    it('sends a single safe test email after commit and includes the order details', async () => {
      const sent = [];
      const transport = {
        sendMail: vi.fn(async (message) => { sent.push(message); }),
      };
      const result = await processOrderNotificationQueue({
        transport,
        onlyOrderId: createdOrderId,
      });
      expect(result.processed).toBe(1);
      expect(transport.sendMail).toHaveBeenCalledTimes(1);
      expect(sent[0].to).toBe('accessoriesarz@gmail.com');
      expect(sent[0].subject).toContain(createdOrderNumber);
      expect(sent[0].text).toContain('Sassine Square Building 4');
      expect(sent[0].text).toContain('Products subtotal: 113.00 USD');
      const [rows] = await pool.execute(
        'SELECT status FROM order_notification_outbox WHERE order_id = ?',
        [createdOrderId]
      );
      expect(rows[0].status).toBe('sent');
    });

    it('quotes standard and configured-area rates, ignores client fee values, and keeps order fee snapshots', async () => {
      const [areaRows] = await pool.execute(
        'SELECT id, shipping_fee FROM delivery_areas WHERE area_key = ? LIMIT 1',
        ['baddawi']
      );
      expect(areaRows).toHaveLength(1);
      const area = areaRows[0];
      const originalFee = area.shipping_fee === null ? null : Number(area.shipping_fee);
      const unknownAreaQuote = await request(app)
        .post('/api/shipping/quote')
        .send({ shippingCity: 'Beirut', shippingArea: 'Unlisted District', subtotal: 100 });
      expect(unknownAreaQuote.status).toBe(200);
      expect(unknownAreaQuote.body.data.quote.shippingFee).toBe(4);

      try {
        const configured = await request(app)
          .put(`/api/admin/settings/shipping/areas/${area.id}`)
          .set('Authorization', `Bearer ${superToken}`)
          .send({ shippingFee: 2.5 });
        expect(configured.status).toBe(200);

        const areaQuote = await request(app)
          .post('/api/shipping/quote')
          .send({ shippingCity: 'Tripoli', shippingArea: 'Baddawi', subtotal: 50 });
        expect(areaQuote.status).toBe(200);
        expect(areaQuote.body.data.quote.shippingFee).toBe(2.5);

        const response = await request(app)
          .post('/api/orders')
          .set('Idempotency-Key', `shipping-${runTag}`)
          .send({
            customerName: 'Shipping Test Buyer',
            customerPhone: '70123456',
            shippingCity: 'Tripoli',
            shippingArea: 'Baddawi',
            shippingAddress: 'Test Street 5',
            paymentMethod: 'cod',
            shippingFee: 0,
            items: [{ productId: simpleProductId, quantity: 1 }],
          });
        expect(response.status).toBe(201);
        expect(response.body.data.order.shippingFee).toBe(2.5);
        expect(response.body.data.order.total).toBe(response.body.data.order.subtotal + 2.5);

        const failedTransport = {
          sendMail: vi.fn(async () => {
            const error = new Error('test SMTP failure');
            error.code = 'ETEST';
            throw error;
          }),
        };
        await processOrderNotificationQueue({
          transport: failedTransport,
          onlyOrderId: response.body.data.order.id,
        });
        const [orderRows] = await pool.execute(
          'SELECT total, shipping_fee FROM orders WHERE id = ?',
          [response.body.data.order.id]
        );
        const [outboxRows] = await pool.execute(
          'SELECT status, attempts FROM order_notification_outbox WHERE order_id = ?',
          [response.body.data.order.id]
        );
        expect(Number(orderRows[0].shipping_fee)).toBe(2.5);
        expect(Number(orderRows[0].total)).toBe(response.body.data.order.total);
        expect(outboxRows[0].status).toBe('pending');
        expect(Number(outboxRows[0].attempts)).toBe(1);
      } finally {
        await request(app)
          .put(`/api/admin/settings/shipping/areas/${area.id}`)
          .set('Authorization', `Bearer ${superToken}`)
          .send({ shippingFee: originalFee });
      }
    });

    it('tracks orders safely and hides private details', async () => {
      const badTrack = await request(app).get(
        `/api/orders/track?orderNumber=${createdOrderNumber}&phone=0000000`
      );
      expect(badTrack.status).toBe(404);

      const okTrack = await request(app).get(
        `/api/orders/track?orderNumber=${createdOrderNumber}&token=${createdTrackingToken}`
      );
      expect(okTrack.status).toBe(200);
      expect(okTrack.body.data.order.orderStatus).toBe('pending');
      expect(okTrack.body.data.order).not.toHaveProperty('customerPhone');
      expect(okTrack.body.data.order).not.toHaveProperty('adminNote');
    });

    it('generates admin invoice without leaking costPrice or internal adminNote', async () => {
      await request(app)
        .patch(`/api/admin/orders/${createdOrderId}/notes`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ adminNote: 'VIP internal note' });

      const invRes = await request(app)
        .get(`/api/admin/orders/${createdOrderId}/invoice`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(invRes.status).toBe(200);
      expect(invRes.body.data.invoice.totals.total).toBe(117);
      expect(invRes.body.data.invoice).not.toHaveProperty('adminNote');
      expect(invRes.body.data.invoice.items[0]).not.toHaveProperty('costPrice');
    });

    it('restores stock EXACTLY ONCE on cancellation and prevents duplicate restoration', async () => {
      const cancel1 = await request(app)
        .patch(`/api/admin/orders/${createdOrderId}/status`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ status: 'cancelled', note: 'Customer cancelled' });
      expect(cancel1.status).toBe(200);
      expect(cancel1.body.data.order.stockRestored).toBe(true);

      // Second cancellation (even with paymentStatus change) must NOT restore stock again
      const cancel2 = await request(app)
        .patch(`/api/admin/orders/${createdOrderId}/status`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ status: 'cancelled', paymentStatus: 'refunded' });
      expect(cancel2.status).toBe(200);

      const invSimple = await request(app)
        .get(`/api/admin/inventory/${simpleProductId}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(invSimple.body.data.inventory.stockQuantity).toBe(7);

      const invVar = await request(app)
        .get(`/api/admin/inventory/${variantProductId}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(
        invVar.body.data.inventory.variants.find((v) => v.id === variantBlackId).stockQuantity
      ).toBe(3);

      // Re-opening a cancelled order is blocked
      const reopen = await request(app)
        .patch(`/api/admin/orders/${createdOrderId}/status`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ status: 'confirmed' });
      expect(reopen.status).toBe(409);
    });

    it('handles concurrent orders racing for the last remaining stock unit without overselling', async () => {
      // Set simple product stock to exactly 1
      const setRes = await request(app)
        .post('/api/admin/inventory/adjust')
        .set('Authorization', `Bearer ${superToken}`)
        .send({
          productId: simpleProductId,
          setQuantity: 1,
          movementType: 'manual_adjustment',
          reason: 'Race test setup',
        });
      expect(setRes.status).toBe(201);

      const makeOrder = (idx) =>
        request(app)
          .post('/api/orders')
          .send({
            customerName: `Racer ${idx}`,
            customerPhone: `+9617099900${idx}`,
            shippingCity: 'Tripoli',
            shippingAddress: `Test Street ${idx}`,
            paymentMethod: 'cod',
            items: [{ productId: simpleProductId, quantity: 1 }],
          });

      const responses = await Promise.all([makeOrder(1), makeOrder(2), makeOrder(3)]);
      const successes = responses.filter((r) => r.status === 201);
      const conflicts = responses.filter((r) => r.status === 409);

      expect(successes).toHaveLength(1);
      expect(conflicts).toHaveLength(2);

      // Winning order transitions to delivered without re-deducting stock
      const winnerId = successes[0].body.data.order.id;
      const delivered = await request(app)
        .patch(`/api/admin/orders/${winnerId}/status`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ status: 'delivered', paymentStatus: 'paid' });
      expect(delivered.status).toBe(200);

      const invAfter = await request(app)
        .get(`/api/admin/inventory/${simpleProductId}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(invAfter.body.data.inventory.stockQuantity).toBe(0);
    });

    it('preserves historical whish order compatibility and does not restore stock if never deducted', async () => {
      const legacyNumber = `LEGACY-${runTag}`;
      const [ins] = await pool.execute(
        `INSERT INTO orders (
          order_number, customer_name, customer_phone, shipping_country, shipping_city,
          shipping_address, subtotal, discount_total, shipping_fee, total, currency,
          payment_method, payment_status, order_status, stock_deducted, stock_restored
        ) VALUES (?, 'Legacy Buyer', '+96170555666', 'Lebanon', 'Sidon', 'Main Road', 42.50, 0, 0, 42.50, 'USD', 'whish', 'paid', 'confirmed', 0, 0)`,
        [legacyNumber]
      );
      const legacyOrderId = Number(ins.insertId);
      await pool.execute(
        `INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity, line_total)
         VALUES (?, ?, 'Legacy Sunglasses', 42.50, 1, 42.50)`,
        [legacyOrderId, simpleProductId]
      );

      const getRes = await request(app)
        .get(`/api/admin/orders/${legacyOrderId}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.order.paymentMethod).toBe('whish');
      expect(getRes.body.data.order.paymentMethodLabel).toBe('Whish Transfer');

      const cancelRes = await request(app)
        .patch(`/api/admin/orders/${legacyOrderId}/status`)
        .set('Authorization', `Bearer ${superToken}`)
        .send({ status: 'cancelled' });
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.data.order.stockRestored).toBe(false);

      const invAfter = await request(app)
        .get(`/api/admin/inventory/${simpleProductId}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(invAfter.body.data.inventory.stockQuantity).toBe(0);
    });

    it('safely archives a product with order/inventory history instead of hard-deleting it', async () => {
      const delRes = await request(app)
        .delete(`/api/admin/products/${simpleProductId}`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(delRes.status).toBe(200);
      expect(delRes.body.data.archived).toBe(true);
      expect(delRes.body.data.deleted).toBe(false);

      const pubRes = await request(app).get(`/api/products/${simpleProductSlug}`);
      expect(pubRes.status).toBe(404);
    });
  });
});
