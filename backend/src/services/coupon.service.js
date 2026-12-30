import { execute, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from '../utils/audit.js';

function formatCoupon(row) {
  return {
    id: Number(row.id),
    code: row.code,
    description: row.description,
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    minimumOrderAmount: Number(row.minimum_order_amount),
    maximumDiscountAmount:
      row.maximum_discount_amount === null ? null : Number(row.maximum_discount_amount),
    usageLimit: row.usage_limit === null ? null : Number(row.usage_limit),
    usagePerCustomer: row.usage_per_customer === null ? null : Number(row.usage_per_customer),
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    isActive: Boolean(row.is_active),
    redemptionCount: Number(row.redemption_count || 0),
    createdAt: row.created_at,
  };
}

function toMysqlDatetime(value) {
  if (value === null || value === undefined) return null;
  return value.replace('T', ' ') + (value.length === 16 ? ':00' : '');
}

const COUPON_SELECT = `SELECT c.*,
  (SELECT COUNT(*) FROM coupon_redemptions cr WHERE cr.coupon_id = c.id) AS redemption_count
  FROM coupons c`;

export async function listCoupons() {
  const rows = await execute(`${COUPON_SELECT} ORDER BY c.created_at DESC, c.id DESC`);
  return rows.map(formatCoupon);
}

export async function createCoupon(payload, { adminUserId, ipAddress } = {}) {
  return withTransaction(async (conn) => {
    const [result] = await conn.execute(
      `INSERT INTO coupons
       (code, description, discount_type, discount_value, minimum_order_amount,
        maximum_discount_amount, usage_limit, usage_per_customer, starts_at, expires_at, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.code.toUpperCase(),
        payload.description ?? null,
        payload.discountType,
        payload.discountValue,
        payload.minimumOrderAmount ?? 0,
        payload.maximumDiscountAmount ?? null,
        payload.usageLimit ?? null,
        payload.usagePerCustomer ?? null,
        toMysqlDatetime(payload.startsAt),
        toMysqlDatetime(payload.expiresAt),
        payload.isActive === false ? 0 : 1,
      ]
    );
    const id = Number(result.insertId);
    await recordAuditLog(conn, {
      adminUserId,
      action: 'coupon.create',
      entityType: 'coupons',
      entityId: id,
      details: { code: payload.code.toUpperCase(), discountType: payload.discountType },
      ipAddress,
    });
    const [rows] = await conn.execute(`${COUPON_SELECT} WHERE c.id = ?`, [id]);
    return formatCoupon(rows[0]);
  });
}

export async function updateCoupon(id, payload, { adminUserId, ipAddress } = {}) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute('SELECT * FROM coupons WHERE id = ? LIMIT 1 FOR UPDATE', [id]);
    if (!rows.length) throw AppError.notFound('Coupon not found', 'COUPON_NOT_FOUND');
    const current = rows[0];
    const discountType = payload.discountType ?? current.discount_type;
    const discountValue = Number(payload.discountValue ?? current.discount_value);
    const startsAt = payload.startsAt === undefined ? current.starts_at : payload.startsAt;
    const expiresAt = payload.expiresAt === undefined ? current.expires_at : payload.expiresAt;
    if (discountType === 'percentage' && discountValue > 100) {
      throw AppError.validation('Percentage discount cannot exceed 100');
    }
    if (startsAt && expiresAt && new Date(startsAt).getTime() >= new Date(expiresAt).getTime()) {
      throw AppError.validation('Coupon expiry must be later than its start');
    }
    await conn.execute(
      `UPDATE coupons SET code = ?, description = ?, discount_type = ?, discount_value = ?,
       minimum_order_amount = ?, maximum_discount_amount = ?, usage_limit = ?, usage_per_customer = ?,
       starts_at = ?, expires_at = ?, is_active = ? WHERE id = ?`,
      [
        (payload.code ?? current.code).toUpperCase(),
        payload.description === undefined ? current.description : payload.description,
        discountType,
        discountValue,
        payload.minimumOrderAmount ?? current.minimum_order_amount,
        payload.maximumDiscountAmount === undefined
          ? current.maximum_discount_amount
          : payload.maximumDiscountAmount,
        payload.usageLimit === undefined ? current.usage_limit : payload.usageLimit,
        payload.usagePerCustomer === undefined ? current.usage_per_customer : payload.usagePerCustomer,
        payload.startsAt === undefined ? current.starts_at : toMysqlDatetime(payload.startsAt),
        payload.expiresAt === undefined ? current.expires_at : toMysqlDatetime(payload.expiresAt),
        payload.isActive === undefined ? current.is_active : payload.isActive ? 1 : 0,
        id,
      ]
    );
    await recordAuditLog(conn, {
      adminUserId,
      action: 'coupon.update',
      entityType: 'coupons',
      entityId: id,
      details: { code: (payload.code ?? current.code).toUpperCase() },
      ipAddress,
    });
    const [updated] = await conn.execute(`${COUPON_SELECT} WHERE c.id = ?`, [id]);
    return formatCoupon(updated[0]);
  });
}

export async function deleteCoupon(id, { adminUserId, ipAddress } = {}) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute('SELECT id, code FROM coupons WHERE id = ? LIMIT 1 FOR UPDATE', [id]);
    if (!rows.length) throw AppError.notFound('Coupon not found', 'COUPON_NOT_FOUND');
    const [redemptions] = await conn.execute(
      'SELECT COUNT(*) AS total FROM coupon_redemptions WHERE coupon_id = ?',
      [id]
    );
    const referenced = Number(redemptions[0].total) > 0;
    if (referenced) {
      await conn.execute('UPDATE coupons SET is_active = 0 WHERE id = ?', [id]);
    } else {
      await conn.execute('DELETE FROM coupons WHERE id = ?', [id]);
    }
    await recordAuditLog(conn, {
      adminUserId,
      action: referenced ? 'coupon.archive' : 'coupon.delete',
      entityType: 'coupons',
      entityId: id,
      details: { code: rows[0].code },
      ipAddress,
    });
    return { id: Number(id), archived: referenced };
  });
}
