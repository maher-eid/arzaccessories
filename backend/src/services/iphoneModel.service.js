import { execute, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { ensureUniqueSlug } from '../utils/slug.js';
import { recordAuditLog } from '../utils/audit.js';

function formatModel(row) {
  return {
    id: Number(row.id),
    generation: Number(row.generation),
    modelName: row.model_name,
    slug: row.slug,
    sortOrder: Number(row.sort_order),
    isActive: Boolean(row.is_active),
    ...(row.product_count !== undefined ? { productCount: Number(row.product_count) } : {}),
  };
}

export async function listIphoneModels({ activeOnly = true } = {}) {
  const sql = activeOnly
    ? `SELECT id, generation, model_name, slug, sort_order, is_active
       FROM iphone_models
       WHERE is_active = 1
       ORDER BY generation ASC, sort_order ASC, id ASC`
    : `SELECT m.id, m.generation, m.model_name, m.slug, m.sort_order, m.is_active,
         (SELECT COUNT(*) FROM product_iphone_models pim WHERE pim.iphone_model_id = m.id) AS product_count
       FROM iphone_models m
       ORDER BY m.generation ASC, m.sort_order ASC, m.id ASC`;

  const rows = await execute(sql);
  return rows.map(formatModel);
}

export async function createIphoneModel(payload, { adminUserId = null, ipAddress = null } = {}) {
  return withTransaction(async (conn) => {
    const slug = await ensureUniqueSlug(conn, 'iphone_models', payload.slug || payload.modelName);

    const [res] = await conn.execute(
      `INSERT INTO iphone_models (generation, model_name, slug, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?)`,
      [
        payload.generation,
        payload.modelName,
        slug,
        payload.sortOrder ?? 0,
        payload.isActive === false ? 0 : 1,
      ]
    );

    const id = Number(res.insertId);
    await recordAuditLog(conn, {
      adminUserId,
      action: 'iphone_model.create',
      entityType: 'iphone_models',
      entityId: id,
      details: { modelName: payload.modelName, generation: payload.generation, slug },
      ipAddress,
    });

    const [rows] = await conn.execute('SELECT * FROM iphone_models WHERE id = ?', [id]);
    return formatModel(rows[0]);
  });
}

export async function updateIphoneModel(id, payload, { adminUserId = null, ipAddress = null } = {}) {
  return withTransaction(async (conn) => {
    const [existingRows] = await conn.execute(
      'SELECT * FROM iphone_models WHERE id = ? LIMIT 1 FOR UPDATE',
      [id]
    );
    if (existingRows.length === 0) {
      throw AppError.notFound('iPhone model not found', 'IPHONE_MODEL_NOT_FOUND');
    }
    const existing = existingRows[0];

    const nextSlug = payload.slug
      ? await ensureUniqueSlug(conn, 'iphone_models', payload.slug, id)
      : existing.slug;

    await conn.execute(
      `UPDATE iphone_models
       SET generation = ?, model_name = ?, slug = ?, sort_order = ?, is_active = ?
       WHERE id = ?`,
      [
        payload.generation ?? existing.generation,
        payload.modelName ?? existing.model_name,
        nextSlug,
        payload.sortOrder ?? existing.sort_order,
        payload.isActive !== undefined ? (payload.isActive ? 1 : 0) : existing.is_active,
        id,
      ]
    );

    await recordAuditLog(conn, {
      adminUserId,
      action: 'iphone_model.update',
      entityType: 'iphone_models',
      entityId: id,
      details: { slug: nextSlug },
      ipAddress,
    });

    const [rows] = await conn.execute('SELECT * FROM iphone_models WHERE id = ?', [id]);
    return formatModel(rows[0]);
  });
}

export async function updateIphoneModelStatus(id, isActive, { adminUserId = null, ipAddress = null } = {}) {
  const result = await execute('UPDATE iphone_models SET is_active = ? WHERE id = ?', [
    isActive ? 1 : 0,
    id,
  ]);
  if (result.affectedRows === 0) {
    throw AppError.notFound('iPhone model not found', 'IPHONE_MODEL_NOT_FOUND');
  }
  await recordAuditLog({ execute: async (s, p) => [await execute(s, p)] }, {
    adminUserId,
    action: 'iphone_model.status',
    entityType: 'iphone_models',
    entityId: id,
    details: { isActive },
    ipAddress,
  });
  return { id, isActive: Boolean(isActive) };
}

export async function reorderIphoneModels(payload, { adminUserId = null, ipAddress = null } = {}) {
  return withTransaction(async (conn) => {
    const items = Array.isArray(payload.items)
      ? payload.items
      : payload.orderedIds.map((id, index) => ({ id, sortOrder: (index + 1) * 10 }));

    for (const item of items) {
      if (item.generation !== undefined) {
        await conn.execute(
          'UPDATE iphone_models SET sort_order = ?, generation = ? WHERE id = ?',
          [item.sortOrder, item.generation, item.id]
        );
      } else {
        await conn.execute('UPDATE iphone_models SET sort_order = ? WHERE id = ?', [
          item.sortOrder,
          item.id,
        ]);
      }
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: 'iphone_model.reorder',
      entityType: 'iphone_models',
      details: { count: items.length },
      ipAddress,
    });

    const [rows] = await conn.execute(
      'SELECT * FROM iphone_models ORDER BY generation ASC, sort_order ASC, id ASC'
    );
    return rows.map(formatModel);
  });
}

export async function deleteIphoneModel(id, { adminUserId = null, ipAddress = null } = {}) {
  return withTransaction(async (conn) => {
    const [existing] = await conn.execute(
      'SELECT id FROM iphone_models WHERE id = ? LIMIT 1 FOR UPDATE',
      [id]
    );
    if (existing.length === 0) {
      throw AppError.notFound('iPhone model not found', 'IPHONE_MODEL_NOT_FOUND');
    }

    const [pimRefs] = await conn.execute(
      'SELECT COUNT(*) AS cnt FROM product_iphone_models WHERE iphone_model_id = ?',
      [id]
    );
    const [varRefs] = await conn.execute(
      'SELECT COUNT(*) AS cnt FROM product_variants WHERE iphone_model_id = ?',
      [id]
    );

    if (Number(pimRefs[0].cnt) > 0 || Number(varRefs[0].cnt) > 0) {
      await conn.execute('UPDATE iphone_models SET is_active = 0 WHERE id = ?', [id]);
      await recordAuditLog(conn, {
        adminUserId,
        action: 'iphone_model.deactivate',
        entityType: 'iphone_models',
        entityId: id,
        ipAddress,
      });
      return { id, deleted: false, deactivated: true };
    }

    await conn.execute('DELETE FROM iphone_models WHERE id = ?', [id]);
    await recordAuditLog(conn, {
      adminUserId,
      action: 'iphone_model.delete',
      entityType: 'iphone_models',
      entityId: id,
      ipAddress,
    });
    return { id, deleted: true, deactivated: false };
  });
}
