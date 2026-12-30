import { execute, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from '../utils/audit.js';

export async function listAdminCustomers({ page = 1, limit = 24, q = '' } = {}) {
  const params = [];
  const where = [];
  if (q) {
    const like = `%${q}%`;
    where.push('(full_name LIKE ? OR email LIKE ? OR phone LIKE ?)');
    params.push(like, like, like);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const customerRowsSql = `SELECT CAST(c.id AS CHAR) AS id, c.full_name, c.email, c.phone,
      c.is_active, c.created_at, COUNT(DISTINCT o.id) AS order_count,
      COALESCE(SUM(CASE WHEN o.order_status <> 'cancelled' THEN o.total ELSE 0 END), 0) AS total_spent,
      MAX(o.placed_at) AS last_order_at, 'registered' AS source
    FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
    GROUP BY c.id
    UNION ALL
    SELECT CONCAT('guest:', SHA2(o.customer_phone, 256)) AS id,
      MAX(o.customer_name) AS full_name, MAX(o.customer_email) AS email, o.customer_phone AS phone,
      1 AS is_active, MIN(o.placed_at) AS created_at, COUNT(*) AS order_count,
      COALESCE(SUM(CASE WHEN o.order_status <> 'cancelled' THEN o.total ELSE 0 END), 0) AS total_spent,
      MAX(o.placed_at) AS last_order_at, 'guest' AS source
    FROM orders o WHERE o.customer_id IS NULL
    GROUP BY o.customer_phone`;
  const countRows = await execute(
    `SELECT COUNT(*) AS total FROM (${customerRowsSql}) customers ${whereSql}`,
    params
  );
  const total = Number(countRows[0]?.total || 0);
  const offset = (page - 1) * limit;
  const rows = await execute(
    `SELECT * FROM (${customerRowsSql}) customers
     ${whereSql}
     ORDER BY created_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return {
    total,
    page,
    limit,
    items: rows.map((row) => ({
      id: row.source === 'guest' ? row.id : Number(row.id),
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      isActive: Boolean(row.is_active),
      orderCount: Number(row.order_count),
      totalSpent: Number(row.total_spent),
      lastOrderAt: row.last_order_at,
      createdAt: row.created_at,
      source: row.source,
    })),
  };
}

export async function getAdminCustomer(id) {
  const rows = await execute(
    `SELECT id, full_name, email, phone, email_verified_at, phone_verified_at, is_active, created_at
     FROM customers WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) throw AppError.notFound('Customer not found', 'CUSTOMER_NOT_FOUND');
  const customer = rows[0];
  const addresses = await execute(
    `SELECT id, label, recipient_name, phone, country, city, area, street_address,
       building_details, delivery_notes, is_default, created_at
     FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC`,
    [id]
  );
  const orders = await execute(
    `SELECT id, order_number, total, currency, order_status, payment_status, placed_at
     FROM orders WHERE customer_id = ? ORDER BY placed_at DESC LIMIT 50`,
    [id]
  );
  return {
    id: Number(customer.id),
    fullName: customer.full_name,
    email: customer.email,
    phone: customer.phone,
    emailVerifiedAt: customer.email_verified_at,
    phoneVerifiedAt: customer.phone_verified_at,
    isActive: Boolean(customer.is_active),
    createdAt: customer.created_at,
    addresses: addresses.map((row) => ({
      id: Number(row.id),
      label: row.label,
      recipientName: row.recipient_name,
      phone: row.phone,
      country: row.country,
      city: row.city,
      area: row.area,
      streetAddress: row.street_address,
      buildingDetails: row.building_details,
      deliveryNotes: row.delivery_notes,
      isDefault: Boolean(row.is_default),
      createdAt: row.created_at,
    })),
    orders: orders.map((row) => ({
      id: Number(row.id),
      orderNumber: row.order_number,
      total: Number(row.total),
      currency: row.currency,
      orderStatus: row.order_status,
      paymentStatus: row.payment_status,
      placedAt: row.placed_at,
    })),
  };
}

export async function updateAdminCustomerStatus(id, isActive, { adminUserId, ipAddress } = {}) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute('SELECT id FROM customers WHERE id = ? LIMIT 1 FOR UPDATE', [id]);
    if (!rows.length) throw AppError.notFound('Customer not found', 'CUSTOMER_NOT_FOUND');
    await conn.execute('UPDATE customers SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, id]);
    await recordAuditLog(conn, {
      adminUserId,
      action: 'customer.status_update',
      entityType: 'customers',
      entityId: id,
      details: { isActive: Boolean(isActive) },
      ipAddress,
    });
    return { id: Number(id), isActive: Boolean(isActive) };
  });
}
