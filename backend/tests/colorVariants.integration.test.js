import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createMinimalPngBuffer,
  createTestAdmin,
  ensureTestDatabase,
  TEST_DB_NAME,
} from './helpers/testDb.js';

let app;
let pool;
let closePool;
let superToken;
const runTag = crypto.randomBytes(4).toString('hex');

describe('Product color variants, variant images, and checkout integrity', () => {
  let colorProductId;
  let colorProductSlug;
  let redVariantId;
  let navyVariantId;
  let outOfStockVariantId;
  let navyImagePath;
  let secondBlueProductId;
  let simpleProductId;
  let simpleProductSlug;

  beforeAll(async () => {
    await ensureTestDatabase();
    const { env } = await import('../src/config/env.js');
    if (env.DB_NAME !== TEST_DB_NAME || TEST_DB_NAME !== 'arz_accessories_v2_test') {
      throw new Error('Color variant integration tests require arz_accessories_v2_test');
    }
    const db = await import('../src/config/database.js');
    pool = db.getPool();
    closePool = db.closePool;
    app = (await import('../src/app.js')).createApp();
    const superAdmin = await createTestAdmin(pool, {
      roleKey: 'super_admin',
      prefix: `color_test_${runTag}`,
    });

    const loginRes = await request(app).post('/api/admin/auth/login').send({
      email: superAdmin.email,
      password: superAdmin.password,
    });
    expect(loginRes.status).toBe(200);
    superToken = loginRes.body.data.accessToken;
  });

  afterAll(async () => {
    if (closePool) await closePool();
  });

  it('rejects invalid HEX color values on product creation', async () => {
    const res = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        price: 15,
        status: 'active',
        hasVariants: true,
        translations: { en: { name: `Invalid Hex ${runTag}` } },
        variants: [
          {
            title: 'Bad Color',
            stockQuantity: 2,
            attributes: [
              {
                attributeCode: 'color',
                displayType: 'color',
                labelEn: 'Bad Color',
                swatchValue: 'not-a-hex',
              },
            ],
          },
        ],
      });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('creates a product with multiple color variants and normalizes shorthand HEX', async () => {
    const res = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        sku: `CLR-${runTag}`,
        slug: `color-case-${runTag}`,
        price: 20,
        costPrice: 8,
        status: 'active',
        hasVariants: true,
        translations: {
          en: { name: `Color Case ${runTag}` },
          ar: { name: `كفر ملون ${runTag}` },
        },
        variants: [
          {
            sku: `CLR-RED-${runTag}`,
            title: 'Red',
            price: 20,
            costPrice: 7.5,
            stockQuantity: 5,
            sortOrder: 0,
            attributes: [
              {
                attributeCode: 'color',
                displayType: 'color',
                labelEn: 'Red',
                labelAr: 'أحمر',
                swatchValue: '#f00',
              },
            ],
          },
          {
            sku: `CLR-NAVY-${runTag}`,
            title: 'Navy Blue',
            price: 24.5,
            costPrice: 9,
            stockQuantity: 4,
            sortOrder: 1,
            attributes: [
              {
                attributeCode: 'color',
                displayType: 'color',
                labelEn: 'Navy Blue',
                labelAr: 'أزرق كحلي',
                swatchValue: '#142c50',
              },
            ],
          },
          {
            sku: `CLR-BEIGE-${runTag}`,
            title: 'Beige',
            price: 21,
            stockQuantity: 0,
            sortOrder: 2,
            attributes: [
              {
                attributeCode: 'color',
                displayType: 'color',
                labelEn: 'Beige',
                labelAr: 'بيج',
                swatchValue: '#E9D9B8',
              },
            ],
          },
        ],
      });

    expect(res.status).toBe(201);
    const product = res.body.data.product;
    colorProductId = product.id;
    colorProductSlug = product.slug;
    expect(product.variants).toHaveLength(3);

    const red = product.variants.find((v) => v.title === 'Red');
    const navy = product.variants.find((v) => v.title === 'Navy Blue');
    const beige = product.variants.find((v) => v.title === 'Beige');
    redVariantId = red.id;
    navyVariantId = navy.id;
    outOfStockVariantId = beige.id;

    expect(red.attributes[0].swatchValue).toBe('#FF0000');
    expect(navy.attributes[0].swatchValue).toBe('#142C50');
    expect(beige.attributes[0].swatchValue).toBe('#E9D9B8');
  });

  it('keeps separate HEX values when two products reuse the same color name', async () => {
    const res = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        slug: `second-navy-${runTag}`,
        price: 18,
        status: 'active',
        hasVariants: true,
        translations: { en: { name: `Second Navy ${runTag}` } },
        variants: [
          {
            title: 'Navy Blue',
            stockQuantity: 3,
            attributes: [
              {
                attributeCode: 'color',
                displayType: 'color',
                labelEn: 'Navy Blue',
                swatchValue: '#244D91',
              },
            ],
          },
        ],
      });

    expect(res.status).toBe(201);
    secondBlueProductId = res.body.data.product.id;
    expect(res.body.data.product.variants[0].attributes[0].swatchValue).toBe('#244D91');

    const firstRes = await request(app).get(`/api/products/${colorProductSlug}`);
    expect(firstRes.status).toBe(200);
    const firstNavy = firstRes.body.data.product.variants.find((v) => v.id === navyVariantId);
    expect(firstNavy.attributes[0].swatchValue).toBe('#142C50');
  });

  it('uploads color-specific images and exposes variant.imagePath publicly without leaking cost', async () => {
    const uploadRes = await request(app)
      .post(`/api/admin/products/${colorProductId}/images`)
      .set('Authorization', `Bearer ${superToken}`)
      .field('variantId', String(navyVariantId))
      .field('altText', 'Navy Blue Case')
      .attach('images', createMinimalPngBuffer(), {
        filename: 'navy.png',
        contentType: 'image/png',
      });

    expect(uploadRes.status).toBe(201);
    navyImagePath = uploadRes.body.data.images.find((i) => i.variantId === navyVariantId).imagePath;
    expect(navyImagePath).toMatch(/^\/uploads\/products\//);

    const publicRes = await request(app).get(`/api/products/${colorProductSlug}`);
    expect(publicRes.status).toBe(200);
    const product = publicRes.body.data.product;
    expect(product.costPrice).toBeUndefined();

    const navy = product.variants.find((v) => v.id === navyVariantId);
    expect(navy.imagePath).toBe(navyImagePath);
    expect(navy.costPrice).toBeUndefined();
    expect(navy.price).toBe(24.5);
    expect(navy.stockQuantity).toBe(4);
  });

  it('edits, reorders, and removes colors safely without deleting historical rows', async () => {
    const updateRes = await request(app)
      .put(`/api/admin/products/${colorProductId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        hasVariants: true,
        variants: [
          {
            id: navyVariantId,
            sku: `CLR-NAVY-${runTag}`,
            title: 'Deep Navy',
            price: 25,
            stockQuantity: 6,
            sortOrder: 0,
            attributes: [
              {
                attributeCode: 'color',
                displayType: 'color',
                labelEn: 'Deep Navy',
                labelAr: 'كحلي غامق',
                swatchValue: '#142C50',
              },
            ],
          },
          {
            id: outOfStockVariantId,
            sku: `CLR-BEIGE-${runTag}`,
            title: 'Beige',
            price: 21,
            stockQuantity: 0,
            sortOrder: 1,
            attributes: [
              {
                attributeCode: 'color',
                displayType: 'color',
                labelEn: 'Beige',
                swatchValue: '#E9D9B8',
              },
            ],
          },
        ],
      });

    expect(updateRes.status).toBe(200);
    const publicRes = await request(app).get(`/api/products/${colorProductSlug}`);
    expect(publicRes.status).toBe(200);
    const activeVariants = publicRes.body.data.product.variants;
    expect(activeVariants.map((v) => v.id)).toEqual([navyVariantId, outOfStockVariantId]);
    expect(activeVariants[0].title).toBe('Deep Navy');
    expect(activeVariants[0].price).toBe(25);
    expect(activeVariants[0].stockQuantity).toBe(6);

    // Removed variant (redVariantId) is safely deactivated, not deleted
    const [redRows] = await pool.execute('SELECT is_active FROM product_variants WHERE id = ?', [
      redVariantId,
    ]);
    expect(redRows).toHaveLength(1);
    expect(Number(redRows[0].is_active)).toBe(0);
  });

  it('rejects checkout without variant selection or when selected color is out of stock', async () => {
    const missingVariant = await request(app)
      .post('/api/orders')
      .send({
        customerName: 'Color Tester',
        customerPhone: '+96170111222',
        shippingCity: 'Beirut',
        shippingAddress: 'Hamra Street Building 4',
        paymentMethod: 'cod',
        items: [{ productId: colorProductId, quantity: 1 }],
      });
    expect(missingVariant.status).toBe(400);
    expect(missingVariant.body.error.code).toBe('VARIANT_REQUIRED');

    const oosVariant = await request(app)
      .post('/api/orders')
      .send({
        customerName: 'Color Tester',
        customerPhone: '+96170111222',
        shippingCity: 'Beirut',
        shippingAddress: 'Hamra Street Building 4',
        paymentMethod: 'cod',
        items: [{ productId: colorProductId, variantId: outOfStockVariantId, quantity: 1 }],
      });
    expect(oosVariant.status).toBe(409);
    expect(oosVariant.body.error.code).toBe('INSUFFICIENT_STOCK');
  });

  it('requires a valid variant even if the product variant flag is inconsistent', async () => {
    await pool.execute('UPDATE products SET has_variants = 0 WHERE id = ?', [colorProductId]);
    try {
      const missingVariant = await request(app)
        .post('/api/orders')
        .send({
          customerName: 'Color Tester',
          customerPhone: '+96170111222',
          shippingCity: 'Beirut',
          shippingAddress: 'Hamra Street Building 4',
          paymentMethod: 'cod',
          items: [{ productId: colorProductId, quantity: 1 }],
        });
      expect(missingVariant.status).toBe(400);
      expect(missingVariant.body.error.code).toBe('VARIANT_REQUIRED');
    } finally {
      await pool.execute('UPDATE products SET has_variants = 1 WHERE id = ?', [colorProductId]);
    }
  });

  it('preserves authoritative color, HEX, variant image, and stock deduction at checkout', async () => {
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Idempotency-Key', `color-order-${runTag}`)
      .send({
        customerName: 'Color Buyer',
        customerPhone: '+96170999888',
        shippingCity: 'Beirut',
        shippingAddress: 'Verdun Street Floor 2',
        paymentMethod: 'cod',
        items: [
          {
            productId: colorProductId,
            variantId: navyVariantId,
            quantity: 2,
            // Attempt to spoof color label/hex — server must ignore and use DB values
            selectedOptions: {
              color: { name: 'Fake Gold', hex: '#FFFFFF' },
            },
          },
        ],
      });

    expect(orderRes.status).toBe(201);
    const order = orderRes.body.data.order;
    expect(order.subtotal).toBe(50);
    expect(order.items).toHaveLength(1);
    const item = order.items[0];
    expect(item.variantId).toBe(navyVariantId);
    expect(item.imagePath).toBe(navyImagePath);
    expect(item.unitPrice).toBe(25);
    expect(item.lineTotal).toBe(50);
    expect(item.selectedOptions.color).toMatchObject({
      name: 'Deep Navy',
      nameEn: 'Deep Navy',
      hex: '#142C50',
    });

    // Verify variant stock decreased from 6 -> 4
    const [varRows] = await pool.execute(
      'SELECT stock_quantity FROM product_variants WHERE id = ?',
      [navyVariantId]
    );
    expect(Number(varRows[0].stock_quantity)).toBe(4);
  });

  it('supports products without color options seamlessly', async () => {
    const createRes = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        slug: `simple-item-${runTag}`,
        price: 12,
        stockQuantity: 10,
        hasVariants: false,
        status: 'active',
        translations: { en: { name: `Simple Item ${runTag}` } },
      });
    expect(createRes.status).toBe(201);
    simpleProductId = createRes.body.data.product.id;
    simpleProductSlug = createRes.body.data.product.slug;

    const publicRes = await request(app).get(`/api/products/${simpleProductSlug}`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.data.product.hasVariants).toBe(false);
    expect(publicRes.body.data.product.variants).toHaveLength(0);

    const orderRes = await request(app)
      .post('/api/orders')
      .send({
        customerName: 'Simple Buyer',
        customerPhone: '+96170888777',
        shippingCity: 'Byblos',
        shippingAddress: 'Main Road Building 10',
        paymentMethod: 'cod',
        items: [{ productId: simpleProductId, quantity: 1 }],
      });
    expect(orderRes.status).toBe(201);
    expect(orderRes.body.data.order.items[0].variantId).toBeNull();
    expect(secondBlueProductId).toBeTruthy();
  });
});
