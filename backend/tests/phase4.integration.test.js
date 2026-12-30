import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAdmin, ensureTestDatabase, TEST_DB_NAME } from './helpers/testDb.js';

let app;
let pool;
let closePool;
let superToken;
let administratorToken;
let superAdmin;
let administrator;
const runTag = crypto.randomBytes(4).toString('hex');
const password = `Phase4!${crypto.randomBytes(8).toString('hex')}`;

describe('Phase 4 admin APIs — isolated database, least privilege, and operations', () => {
  let productId;
  let orderId;
  let orderNumber;
  let couponId;
  let ordersOnlyToken;
  let collectionId;

  beforeAll(async () => {
    await ensureTestDatabase();
    const { env } = await import('../src/config/env.js');
    if (env.DB_NAME !== TEST_DB_NAME || TEST_DB_NAME !== 'arz_accessories_v2_test') {
      throw new Error('Phase 4 integration tests require arz_accessories_v2_test');
    }
    const db = await import('../src/config/database.js');
    pool = db.getPool();
    closePool = db.closePool;
    app = (await import('../src/app.js')).createApp();
    superAdmin = await createTestAdmin(pool, { roleKey: 'super_admin', prefix: `phase4_root_${runTag}` });
    administrator = await createTestAdmin(pool, { roleKey: 'administrator', prefix: `phase4_admin_${runTag}` });

    const rootLogin = await request(app).post('/api/admin/auth/login').send({
      email: superAdmin.email,
      password: superAdmin.password,
    });
    expect(rootLogin.status).toBe(200);
    superToken = rootLogin.body.data.accessToken;

    const adminLogin = await request(app).post('/api/admin/auth/login').send({
      email: administrator.email,
      password: administrator.password,
    });
    expect(adminLogin.status).toBe(200);
    administratorToken = adminLogin.body.data.accessToken;
  });

  afterAll(async () => {
    if (closePool) await closePool();
  });

  it('protects dashboard, customer, coupon, analytics, and RBAC endpoints', async () => {
    for (const endpoint of [
      '/api/admin/dashboard/summary',
      '/api/admin/analytics/sales',
      '/api/admin/customers',
      '/api/admin/coupons',
      '/api/admin/access/users',
    ]) {
      const response = await request(app).get(endpoint);
      expect(response.status, endpoint).toBe(401);
    }

    const summary = await request(app)
      .get('/api/admin/dashboard/summary')
      .set('Authorization', `Bearer ${administratorToken}`);
    expect(summary.status).toBe(200);
    expect(summary.body.data.summary).not.toHaveProperty('revenueLast30Days');

    const analyticsDenied = await request(app)
      .get('/api/admin/analytics/sales')
      .set('Authorization', `Bearer ${administratorToken}`);
    expect(analyticsDenied.status).toBe(403);
  });

  it('creates a product, serves real dashboard and analytics aggregates, and withholds cost from ordinary admins', async () => {
    const productResponse = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        slug: `phase4-product-${runTag}`,
        productType: 'lifestyle',
        price: 49,
        costPrice: 15,
        stockQuantity: 8,
        status: 'active',
        translations: { en: { name: `Phase 4 Test Product ${runTag}` } },
      });
    expect(productResponse.status).toBe(201);
    productId = productResponse.body.data.product.id;
    expect(productResponse.body.data.product.costPrice).toBe(15);

    const collection = await request(app)
      .post('/api/admin/collections')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        slug: `phase4-collection-${runTag}`,
        collectionType: 'manual',
        translations: { en: { name: `Phase 4 Collection ${runTag}` } },
        productIds: [productId],
      });
    expect(collection.status).toBe(201);
    collectionId = collection.body.data.collection.id;

    const automaticCollection = await request(app)
      .post('/api/admin/collections')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        slug: `phase4-auto-collection-${runTag}`,
        collectionType: 'automatic',
        rules: { productType: 'lifestyle' },
        translations: { en: { name: `Phase 4 Automatic Collection ${runTag}` } },
      });
    expect(automaticCollection.status).toBe(201);

    const collections = await request(app)
      .get('/api/admin/collections')
      .set('Authorization', `Bearer ${superToken}`);
    expect(collections.status).toBe(200);
    expect(collections.body.data.collections.find((item) => item.id === collectionId).productIds).toEqual([productId]);
    expect(collections.body.data.collections.find((item) => item.id === automaticCollection.body.data.collection.id).productCount).toBeGreaterThan(0);

    const productDetail = await request(app)
      .get(`/api/admin/products/${productId}`)
      .set('Authorization', `Bearer ${administratorToken}`);
    expect(productDetail.status).toBe(200);
    expect(productDetail.body.data.product).not.toHaveProperty('costPrice');

    const dashboard = await request(app)
      .get('/api/admin/dashboard/summary')
      .set('Authorization', `Bearer ${superToken}`);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.summary.activeProducts).toBeGreaterThan(0);

    const analytics = await request(app)
      .get('/api/admin/analytics/sales?groupBy=day')
      .set('Authorization', `Bearer ${superToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.analytics.totals).toHaveProperty('grossProfit');
    expect(analytics.body.data.analytics.totals).toHaveProperty('costOfGoods');
    expect(analytics.body.data.analytics.series).toBeInstanceOf(Array);
  });

  it('creates, updates, redeems, and safely archives a coupon', async () => {
    const code = `P4${runTag}`.toUpperCase();
    const created = await request(app)
      .post('/api/admin/coupons')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        code,
        discountType: 'percentage',
        discountValue: 10,
        minimumOrderAmount: 0,
        usageLimit: 5,
        isActive: true,
      });
    expect(created.status).toBe(201);
    couponId = created.body.data.coupon.id;

    const changed = await request(app)
      .put(`/api/admin/coupons/${couponId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ description: 'Phase 4 integration fixture' });
    expect(changed.status).toBe(200);
    expect(changed.body.data.coupon.description).toBe('Phase 4 integration fixture');

    const placed = await request(app)
      .post('/api/orders')
      .set('Idempotency-Key', `p4-order-${runTag}`)
      .send({
        customerName: 'Phase Four Test Buyer',
        customerPhone: `961${runTag}1234`,
        customerEmail: `buyer-${runTag}@test.local`,
        shippingCity: 'Beirut',
        shippingAddress: 'Test Street 12',
        deliveryNotes: 'Keep at reception',
        paymentMethod: 'cod',
        couponCode: code,
        items: [{ productId, quantity: 1, customizationNotes: 'Test note' }],
      });
    expect(placed.status).toBe(201);
    expect(placed.body.data.order.discountTotal).toBeGreaterThan(0);
    orderId = placed.body.data.order.id;
    orderNumber = placed.body.data.order.orderNumber;

    const [redemptions] = await pool.execute(
      'SELECT COUNT(*) AS total FROM coupon_redemptions WHERE coupon_id = ? AND order_id = ?',
      [couponId, orderId]
    );
    expect(Number(redemptions[0].total)).toBe(1);

    const archived = await request(app)
      .delete(`/api/admin/coupons/${couponId}`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(archived.status).toBe(200);
    expect(archived.body.data.archived).toBe(true);

    const forbidden = await request(app)
      .get('/api/admin/coupons')
      .set('Authorization', `Bearer ${await getOrderOnlyToken()}`);
    expect(forbidden.status).toBe(403);
  });

  async function getOrderOnlyToken() {
    if (ordersOnlyToken) return ordersOnlyToken;
    const [permission] = await pool.execute(
      "SELECT id FROM admin_permissions WHERE permission_key = 'orders.view' LIMIT 1"
    );
    const roleResult = await request(app)
      .post('/api/admin/access/roles')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        key: `phase4_orders_${runTag}`,
        name: `Phase 4 Orders ${runTag}`,
        permissionIds: [Number(permission[0].id)],
      });
    expect(roleResult.status).toBe(201);
    const roleId = roleResult.body.data.role.id;
    const userResult = await request(app)
      .post('/api/admin/access/users')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        fullName: `Phase 4 Limited ${runTag}`,
        email: `phase4-limited-${runTag}@test.local`,
        password,
        roleIds: [roleId],
      });
    expect(userResult.status).toBe(201);
    const login = await request(app).post('/api/admin/auth/login').send({
      email: userResult.body.data.user.email,
      password,
    });
    expect(login.status).toBe(200);
    ordersOnlyToken = login.body.data.accessToken;
    return ordersOnlyToken;
  }

  it('redacts order customer PII, tracking tokens, and cost unless their permissions are present', async () => {
    expect(orderId).toBeTruthy();
    const limitedToken = await getOrderOnlyToken();
    const list = await request(app)
      .get(`/api/admin/orders?search=${encodeURIComponent(orderNumber)}`)
      .set('Authorization', `Bearer ${limitedToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data[0]).not.toHaveProperty('customerPhone');
    expect(list.body.data[0]).not.toHaveProperty('customerName');

    const detail = await request(app)
      .get(`/api/admin/orders/${orderId}`)
      .set('Authorization', `Bearer ${limitedToken}`);
    expect(detail.status).toBe(200);
    const order = detail.body.data.order;
    expect(order).not.toHaveProperty('customerPhone');
    expect(order).not.toHaveProperty('shippingAddress');
    expect(order).not.toHaveProperty('trackingToken');
    expect(order.items[0]).not.toHaveProperty('costPrice');
    expect(order.items[0]).not.toHaveProperty('customizationNotes');

    const invoice = await request(app)
      .get(`/api/admin/orders/${orderId}/invoice`)
      .set('Authorization', `Bearer ${limitedToken}`);
    expect(invoice.status).toBe(200);
    expect(invoice.body.data.invoice).not.toHaveProperty('customer');
  });

  it('manages roles and administrator accounts without returning credentials', async () => {
    const rolesResponse = await request(app)
      .get('/api/admin/access/roles')
      .set('Authorization', `Bearer ${superToken}`);
    expect(rolesResponse.status).toBe(200);
    const productPermission = rolesResponse.body.data.permissions.find((item) => item.key === 'products.view');
    const roleResponse = await request(app)
      .post('/api/admin/access/roles')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        key: `phase4_catalog_${runTag}`,
        name: `Phase 4 Catalog ${runTag}`,
        permissionIds: [productPermission.id],
      });
    expect(roleResponse.status).toBe(201);

    const createdUser = await request(app)
      .post('/api/admin/access/users')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        fullName: `Phase 4 Staff ${runTag}`,
        email: `phase4-staff-${runTag}@test.local`,
        password,
        roleIds: [roleResponse.body.data.role.id],
      });
    expect(createdUser.status).toBe(201);
    expect(createdUser.body.data.user).not.toHaveProperty('password');
    expect(createdUser.body.data.user).not.toHaveProperty('passwordHash');

    const staffLogin = await request(app).post('/api/admin/auth/login').send({
      email: createdUser.body.data.user.email,
      password,
    });
    expect(staffLogin.status).toBe(200);
    const forbiddenAnalytics = await request(app)
      .get('/api/admin/analytics/sales')
      .set('Authorization', `Bearer ${staffLogin.body.data.accessToken}`);
    expect(forbiddenAnalytics.status).toBe(403);

    const updatedUser = await request(app)
      .patch(`/api/admin/access/users/${createdUser.body.data.user.id}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ isActive: false });
    expect(updatedUser.status).toBe(200);
    const inactiveLogin = await request(app).post('/api/admin/auth/login').send({
      email: createdUser.body.data.user.email,
      password,
    });
    expect(inactiveLogin.status).toBe(403);
  });

  it('lists registered and guest customers only through the customer permission', async () => {
    const result = await request(app)
      .get('/api/admin/customers?q=Phase%20Four')
      .set('Authorization', `Bearer ${superToken}`);
    expect(result.status).toBe(200);
    const guest = result.body.data.find((customer) => customer.source === 'guest');
    expect(guest).toBeTruthy();
    expect(guest.phone).toContain(runTag);

    const denied = await request(app)
      .get('/api/admin/customers')
      .set('Authorization', `Bearer ${ordersOnlyToken}`);
    expect(denied.status).toBe(403);
  });
});
