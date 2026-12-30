import { execute, query, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { computeStockDisplay } from '../utils/stockDisplay.js';
import { recordAuditLog } from '../utils/audit.js';
import { getSettingsMap } from './settings.service.js';

function formatMovementRow(row) {
  return {
    id: Number(row.id),
    productId: Number(row.product_id),
    productSlug: row.product_slug || null,
    productName: row.product_name || null,
    variantId: row.variant_id ? Number(row.variant_id) : null,
    variantTitle: row.variant_title || null,
    variantSku: row.variant_sku || null,
    movementType: row.movement_type,
    quantityChange: Number(row.quantity_change),
    quantityBefore: Number(row.quantity_before),
    quantityAfter: Number(row.quantity_after),
    referenceType: row.reference_type || null,
    referenceId: row.reference_id ? Number(row.reference_id) : null,
    reason: row.reason || null,
    idempotencyKey: row.idempotency_key || null,
    createdByAdminId: row.created_by_admin_id ? Number(row.created_by_admin_id) : null,
    adminName: row.admin_name || null,
    createdAt: row.created_at,
  };
}

export async function listInventory({
  page = 1,
  limit = 24,
  search,
  q,
  categoryId,
  stockStatus = 'all',
  lowStockThreshold,
} = {}) {
  const settings = await getSettingsMap({ publicOnly: false });
  const badgeThreshold = Number(settings.stock_badge_threshold ?? 3);
  const badgeRule = settings.stock_badge_rule || 'greater_than_threshold';
  const lowAlertThreshold =
    lowStockThreshold !== undefined
      ? Math.max(1, Number(lowStockThreshold))
      : Number(settings.low_stock_alert_threshold ?? badgeThreshold ?? 3);

  // Unified flat inventory view across variant SKUs and simple (non-variant) products
  const baseSql = `
    SELECT
      p.id AS product_id,
      NULL AS variant_id,
      p.slug AS product_slug,
      p.sku AS sku,
      COALESCE(pt_en.name, pt_ar.name, p.slug) AS product_name,
      NULL AS variant_title,
      p.product_type,
      p.status AS product_status,
      p.category_id,
      p.stock_quantity,
      p.track_inventory,
      p.allow_backorder,
      p.is_active
    FROM products p
    LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
    LEFT JOIN product_translations pt_ar ON pt_ar.product_id = p.id AND pt_ar.language_code = 'ar'
    WHERE p.deleted_at IS NULL AND p.has_variants = 0

    UNION ALL

    SELECT
      p.id AS product_id,
      pv.id AS variant_id,
      p.slug AS product_slug,
      COALESCE(pv.sku, p.sku) AS sku,
      COALESCE(pt_en.name, pt_ar.name, p.slug) AS product_name,
      pv.title AS variant_title,
      p.product_type,
      p.status AS product_status,
      p.category_id,
      pv.stock_quantity,
      pv.track_inventory,
      p.allow_backorder,
      pv.is_active
    FROM product_variants pv
    JOIN products p ON p.id = pv.product_id
    LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
    LEFT JOIN product_translations pt_ar ON pt_ar.product_id = p.id AND pt_ar.language_code = 'ar'
    WHERE p.deleted_at IS NULL AND p.has_variants = 1
  `;

  const where = [];
  const params = [];

  const keyword = (q || search || '').trim();
  if (keyword) {
    const like = `%${keyword}%`;
    where.push('(inv.product_name LIKE ? OR inv.sku LIKE ? OR inv.variant_title LIKE ? OR inv.product_slug LIKE ?)');
    params.push(like, like, like, like);
  }

  if (categoryId) {
    where.push('inv.category_id = ?');
    params.push(categoryId);
  }

  if (stockStatus === 'out_of_stock') {
    where.push('inv.track_inventory = 1 AND inv.stock_quantity <= 0');
  } else if (stockStatus === 'low_stock') {
    where.push('inv.track_inventory = 1 AND inv.stock_quantity > 0 AND inv.stock_quantity <= ?');
    params.push(lowAlertThreshold);
  } else if (stockStatus === 'in_stock') {
    where.push('(inv.track_inventory = 0 OR inv.stock_quantity > 0)');
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const countRows = await query(
    `SELECT COUNT(*) AS total FROM (${baseSql}) AS inv ${whereSql}`,
    params
  );
  const total = Number(countRows[0]?.total || 0);
  const offset = (page - 1) * limit;

  const rows = await query(
    `SELECT * FROM (${baseSql}) AS inv ${whereSql}
     ORDER BY inv.stock_quantity ASC, inv.product_id DESC, inv.variant_id ASC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const items = rows.map((row) => ({
    productId: Number(row.product_id),
    variantId: row.variant_id ? Number(row.variant_id) : null,
    productSlug: row.product_slug,
    sku: row.sku || null,
    productName: row.product_name,
    variantTitle: row.variant_title || null,
    productType: row.product_type,
    productStatus: row.product_status,
    isActive: Boolean(row.is_active),
    stockQuantity: Number(row.stock_quantity),
    trackInventory: Boolean(row.track_inventory),
    allowBackorder: Boolean(row.allow_backorder),
    isLowStockAlert:
      Boolean(row.track_inventory) &&
      Number(row.stock_quantity) > 0 &&
      Number(row.stock_quantity) <= lowAlertThreshold,
    stock: computeStockDisplay({
      quantity: row.stock_quantity,
      trackInventory: Boolean(row.track_inventory),
      allowBackorder: Boolean(row.allow_backorder),
      threshold: badgeThreshold,
      rule: badgeRule,
    }),
  }));

  return { items, total, page, limit, lowStockThreshold: lowAlertThreshold };
}

export async function getProductInventory(productId) {
  const settings = await getSettingsMap({ publicOnly: false });
  const badgeThreshold = Number(settings.stock_badge_threshold ?? 3);
  const badgeRule = settings.stock_badge_rule || 'greater_than_threshold';

  const prodRows = await execute(
    `SELECT p.*, COALESCE(pt_en.name, pt_ar.name, p.slug) AS product_name
     FROM products p
     LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
     LEFT JOIN product_translations pt_ar ON pt_ar.product_id = p.id AND pt_ar.language_code = 'ar'
     WHERE p.id = ? LIMIT 1`,
    [productId]
  );

  if (prodRows.length === 0) {
    throw AppError.notFound('Product not found', 'PRODUCT_NOT_FOUND');
  }
  const product = prodRows[0];

  const variantRows = await execute(
    'SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC, id ASC',
    [productId]
  );

  const movementRows = await execute(
    `SELECT m.*, p.slug AS product_slug, COALESCE(pt_en.name, p.slug) AS product_name,
       pv.title AS variant_title, pv.sku AS variant_sku, au.full_name AS admin_name
     FROM inventory_movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
     LEFT JOIN product_variants pv ON pv.id = m.variant_id
     LEFT JOIN admin_users au ON au.id = m.created_by_admin_id
     WHERE m.product_id = ?
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT 50`,
    [productId]
  );

  const totalVariantQty = variantRows
    .filter((v) => v.is_active)
    .reduce((sum, v) => sum + Number(v.stock_quantity), 0);

  return {
    productId: Number(product.id),
    slug: product.slug,
    name: product.product_name,
    sku: product.sku || null,
    status: product.status,
    hasVariants: Boolean(product.has_variants),
    trackInventory: Boolean(product.track_inventory),
    allowBackorder: Boolean(product.allow_backorder),
    stockQuantity: product.has_variants ? totalVariantQty : Number(product.stock_quantity),
    stock: computeStockDisplay({
      quantity: product.has_variants ? totalVariantQty : Number(product.stock_quantity),
      trackInventory: Boolean(product.track_inventory),
      allowBackorder: Boolean(product.allow_backorder),
      threshold: badgeThreshold,
      rule: badgeRule,
    }),
    variants: variantRows.map((v) => ({
      id: Number(v.id),
      sku: v.sku || null,
      title: v.title || null,
      stockQuantity: Number(v.stock_quantity),
      trackInventory: Boolean(v.track_inventory),
      isActive: Boolean(v.is_active),
      stock: computeStockDisplay({
        quantity: v.stock_quantity,
        trackInventory: Boolean(v.track_inventory),
        allowBackorder: Boolean(product.allow_backorder),
        threshold: badgeThreshold,
        rule: badgeRule,
      }),
    })),
    movements: movementRows.map(formatMovementRow),
  };
}

export async function listInventoryMovements({
  page = 1,
  limit = 30,
  productId,
  variantId,
  movementType,
} = {}) {
  const where = [];
  const params = [];

  if (productId) {
    where.push('m.product_id = ?');
    params.push(productId);
  }
  if (variantId) {
    where.push('m.variant_id = ?');
    params.push(variantId);
  }
  if (movementType) {
    where.push('m.movement_type = ?');
    params.push(movementType);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const countRows = await query(
    `SELECT COUNT(*) AS total FROM inventory_movements m ${whereSql}`,
    params
  );
  const total = Number(countRows[0]?.total || 0);
  const offset = (page - 1) * limit;

  const rows = await query(
    `SELECT m.*, p.slug AS product_slug, COALESCE(pt_en.name, p.slug) AS product_name,
       pv.title AS variant_title, pv.sku AS variant_sku, au.full_name AS admin_name
     FROM inventory_movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
     LEFT JOIN product_variants pv ON pv.id = m.variant_id
     LEFT JOIN admin_users au ON au.id = m.created_by_admin_id
     ${whereSql}
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    items: rows.map(formatMovementRow),
    total,
    page,
    limit,
  };
}

export async function getLowStockInventory({ page = 1, limit = 50, threshold } = {}) {
  return listInventory({
    page,
    limit,
    stockStatus: 'low_stock',
    ...(threshold !== undefined ? { lowStockThreshold: threshold } : {}),
  });
}

export async function getOutOfStockInventory({ page = 1, limit = 50 } = {}) {
  return listInventory({ page, limit, stockStatus: 'out_of_stock' });
}

export async function adjustInventory(
  payload,
  { adminUserId = null, ipAddress = null, headerIdempotencyKey = null } = {}
) {
  const idempotencyKey = payload.idempotencyKey || headerIdempotencyKey || null;

  try {
    return await withTransaction(async (conn) => {
    if (idempotencyKey) {
      const [existingMove] = await conn.execute(
        `SELECT m.*, p.slug AS product_slug, COALESCE(pt_en.name, p.slug) AS product_name,
           pv.title AS variant_title, pv.sku AS variant_sku, au.full_name AS admin_name
         FROM inventory_movements m
         JOIN products p ON p.id = m.product_id
         LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
         LEFT JOIN product_variants pv ON pv.id = m.variant_id
         LEFT JOIN admin_users au ON au.id = m.created_by_admin_id
         WHERE m.idempotency_key = ? LIMIT 1 FOR UPDATE`,
        [idempotencyKey]
      );
      if (existingMove.length > 0) {
        const move = existingMove[0];
        if (
          Number(move.product_id) !== Number(payload.productId) ||
          (move.variant_id ? Number(move.variant_id) : null) !== (payload.variantId ?? null)
        ) {
          throw AppError.conflict(
            'Idempotency key already used for a different inventory target',
            'IDEMPOTENCY_CONFLICT'
          );
        }
        return {
          idempotentReplay: true,
          movement: formatMovementRow(move),
          currentStock: Number(move.quantity_after),
        };
      }
    }

    const [prodRows] = await conn.execute(
      'SELECT * FROM products WHERE id = ? AND deleted_at IS NULL LIMIT 1 FOR UPDATE',
      [payload.productId]
    );
    if (prodRows.length === 0) {
      throw AppError.notFound('Product not found', 'PRODUCT_NOT_FOUND');
    }
    const product = prodRows[0];

    let targetVariant = null;
    if (payload.variantId) {
      const [varRows] = await conn.execute(
        'SELECT * FROM product_variants WHERE id = ? AND product_id = ? LIMIT 1 FOR UPDATE',
        [payload.variantId, payload.productId]
      );
      if (varRows.length === 0) {
        throw AppError.notFound('Product variant not found for this product', 'VARIANT_NOT_FOUND');
      }
      targetVariant = varRows[0];
    } else if (product.has_variants) {
      throw AppError.badRequest(
        'This product uses variants; specify variantId to adjust variant stock',
        null,
        'VARIANT_ID_REQUIRED'
      );
    }

    const quantityBefore = targetVariant
      ? Number(targetVariant.stock_quantity)
      : Number(product.stock_quantity);

    const quantityAfter =
      payload.setQuantity !== undefined
        ? Number(payload.setQuantity)
        : quantityBefore + Number(payload.quantityChange);

    if (quantityAfter < 0) {
      throw AppError.conflict(
        `Insufficient stock: cannot reduce stock from ${quantityBefore} to ${quantityAfter}`,
        'NEGATIVE_STOCK_PREVENTED'
      );
    }

    const quantityChange = quantityAfter - quantityBefore;

    if (targetVariant) {
      await conn.execute('UPDATE product_variants SET stock_quantity = ? WHERE id = ?', [
        quantityAfter,
        targetVariant.id,
      ]);
    } else {
      await conn.execute('UPDATE products SET stock_quantity = ? WHERE id = ?', [
        quantityAfter,
        product.id,
      ]);
    }

    const [moveRes] = await conn.execute(
      `INSERT INTO inventory_movements (
        product_id, variant_id, movement_type,
        quantity_change, quantity_before, quantity_after,
        reference_type, reference_id, reason, idempotency_key, created_by_admin_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        product.id,
        targetVariant ? targetVariant.id : null,
        payload.movementType || 'manual_adjustment',
        quantityChange,
        quantityBefore,
        quantityAfter,
        targetVariant ? 'product_variant' : 'product',
        targetVariant ? targetVariant.id : product.id,
        payload.reason,
        idempotencyKey,
        adminUserId,
      ]
    );

    await recordAuditLog(conn, {
      adminUserId,
      action: 'inventory.adjust',
      entityType: targetVariant ? 'product_variants' : 'products',
      entityId: targetVariant ? targetVariant.id : product.id,
      details: {
        productId: Number(product.id),
        variantId: targetVariant ? Number(targetVariant.id) : null,
        movementType: payload.movementType,
        quantityBefore,
        quantityAfter,
        quantityChange,
        reason: payload.reason,
      },
      ipAddress,
    });

    const [createdRows] = await conn.execute(
      `SELECT m.*, p.slug AS product_slug, COALESCE(pt_en.name, p.slug) AS product_name,
         pv.title AS variant_title, pv.sku AS variant_sku, au.full_name AS admin_name
       FROM inventory_movements m
       JOIN products p ON p.id = m.product_id
       LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
       LEFT JOIN product_variants pv ON pv.id = m.variant_id
       LEFT JOIN admin_users au ON au.id = m.created_by_admin_id
       WHERE m.id = ? LIMIT 1`,
      [moveRes.insertId]
    );

    return {
      idempotentReplay: false,
      movement: formatMovementRow(createdRows[0]),
      currentStock: quantityAfter,
    };
  });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY' && idempotencyKey) {
      const existingRows = await execute(
        `SELECT m.*, p.slug AS product_slug, COALESCE(pt_en.name, p.slug) AS product_name,
           pv.title AS variant_title, pv.sku AS variant_sku, au.full_name AS admin_name
         FROM inventory_movements m
         JOIN products p ON p.id = m.product_id
         LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
         LEFT JOIN product_variants pv ON pv.id = m.variant_id
         LEFT JOIN admin_users au ON au.id = m.created_by_admin_id
         WHERE m.idempotency_key = ? LIMIT 1`,
        [idempotencyKey]
      );
      if (existingRows.length > 0) {
        const move = existingRows[0];
        if (
          Number(move.product_id) !== Number(payload.productId) ||
          (move.variant_id ? Number(move.variant_id) : null) !== (payload.variantId ?? null)
        ) {
          throw AppError.conflict(
            'Idempotency key already used for a different inventory target',
            'IDEMPOTENCY_CONFLICT'
          );
        }
        return {
          idempotentReplay: true,
          movement: formatMovementRow(move),
          currentStock: Number(move.quantity_after),
        };
      }
    }
    throw error;
  }
}
