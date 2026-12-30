import { execute, query, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { ensureUniqueSlug } from '../utils/slug.js';
import { pickTranslation } from '../utils/language.js';
import { recordAuditLog } from '../utils/audit.js';
import { hydrateProductsByIds, listProducts } from './product.service.js';

async function fetchCollectionTranslations(collectionIds) {
  const map = new Map();
  if (!collectionIds.length) return map;

  const placeholders = collectionIds.map(() => '?').join(',');
  const rows = await query(
    `SELECT collection_id, language_code, name, description
     FROM collection_translations
     WHERE collection_id IN (${placeholders})`,
    collectionIds
  );

  for (const row of rows) {
    const cid = Number(row.collection_id);
    if (!map.has(cid)) map.set(cid, {});
    map.get(cid)[row.language_code] = {
      name: row.name,
      description: row.description || null,
    };
  }
  return map;
}

function formatCollectionRow(row, transMap, lang = 'en') {
  const translations = transMap.get(Number(row.id)) || {};
  const localized = pickTranslation(translations, lang);
  let rules = null;
  if (row.rules_json) {
    try {
      rules = JSON.parse(row.rules_json);
    } catch {
      rules = null;
    }
  }

  return {
    id: Number(row.id),
    slug: row.slug,
    name: localized?.name || row.slug,
    description: localized?.description || null,
    imagePath: row.image_path || null,
    collectionType: row.collection_type,
    rules,
    sortOrder: Number(row.sort_order),
    isActive: Boolean(row.is_active),
    productCount: Number(row.product_count || 0),
    translations,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listCollections({ publicOnly = true, lang = 'en' } = {}) {
  const where = publicOnly ? 'WHERE c.is_active = 1' : '';
  const rows = await execute(
    `SELECT c.*,
       (SELECT COUNT(*)
        FROM collection_products cp
        JOIN products p ON p.id = cp.product_id
        WHERE cp.collection_id = c.id
          ${publicOnly ? "AND p.status = 'active' AND p.is_active = 1 AND p.deleted_at IS NULL" : 'AND p.deleted_at IS NULL'}) AS product_count
     FROM collections c
     ${where}
     ORDER BY c.sort_order ASC, c.id ASC`
  );

  const transMap = await fetchCollectionTranslations(rows.map((r) => Number(r.id)));
  const collections = rows.map((row) => formatCollectionRow(row, transMap, lang));
  for (const collection of collections) {
    if (collection.collectionType === 'automatic' && collection.rules) {
      const products = await listProducts(
        { ...collection.rules, page: 1, limit: 1, lang },
        { includePrivate: false }
      );
      collection.productCount = products.total;
    }
  }
  if (publicOnly || rows.length === 0) return collections;

  const placeholders = rows.map(() => '?').join(',');
  const productRows = await execute(
    `SELECT collection_id, product_id
     FROM collection_products
     WHERE collection_id IN (${placeholders})
     ORDER BY collection_id, sort_order, product_id`,
    rows.map((row) => Number(row.id))
  );
  const productsByCollection = new Map();
  for (const product of productRows) {
    const collectionId = Number(product.collection_id);
    const productIds = productsByCollection.get(collectionId) || [];
    productIds.push(Number(product.product_id));
    productsByCollection.set(collectionId, productIds);
  }

  return collections.map((collection) => ({
    ...collection,
    productIds: productsByCollection.get(collection.id) || [],
  }));
}

export async function getCollectionBySlug(slug, { page = 1, limit = 24, lang = 'en' } = {}) {
  const rows = await execute(
    'SELECT *, 0 AS product_count FROM collections WHERE slug = ? AND is_active = 1 LIMIT 1',
    [slug]
  );
  if (rows.length === 0) {
    throw AppError.notFound('Collection not found', 'COLLECTION_NOT_FOUND');
  }

  const colRow = rows[0];
  const transMap = await fetchCollectionTranslations([Number(colRow.id)]);
  const collection = formatCollectionRow(colRow, transMap, lang);

  if (colRow.collection_type === 'automatic' && collection.rules) {
    const productResult = await listProducts(
      {
        ...collection.rules,
        page,
        limit,
        lang,
      },
      { includePrivate: false }
    );
    collection.productCount = productResult.total;
    return {
      collection,
      products: productResult.items,
      total: productResult.total,
      page: productResult.page,
      limit: productResult.limit,
    };
  }

  const countRows = await execute(
    `SELECT COUNT(*) AS total
     FROM collection_products cp
     JOIN products p ON p.id = cp.product_id
     WHERE cp.collection_id = ?
       AND p.status = 'active' AND p.is_active = 1 AND p.deleted_at IS NULL`,
    [colRow.id]
  );
  const total = Number(countRows[0]?.total || 0);
  const offset = (page - 1) * limit;

  const idRows = await query(
    `SELECT p.id
     FROM collection_products cp
     JOIN products p ON p.id = cp.product_id
     WHERE cp.collection_id = ?
       AND p.status = 'active' AND p.is_active = 1 AND p.deleted_at IS NULL
     ORDER BY cp.sort_order ASC, p.created_at DESC
     LIMIT ? OFFSET ?`,
    [colRow.id, limit, offset]
  );

  const products = await hydrateProductsByIds(
    idRows.map((r) => Number(r.id)),
    { lang, includePrivate: false, activeVariantsOnly: true }
  );

  collection.productCount = total;
  return {
    collection,
    products,
    total,
    page,
    limit,
  };
}

async function upsertCollectionTranslations(conn, collectionId, translations, fallbackEnName) {
  for (const [langCode, data] of Object.entries(translations || {})) {
    if (!data) continue;
    const resolvedName = data.name || fallbackEnName;
    if (!resolvedName) continue;
    await conn.execute(
      `INSERT INTO collection_translations (collection_id, language_code, name, description)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         description = VALUES(description)`,
      [collectionId, langCode, resolvedName, data.description ?? null]
    );
  }
}

export async function createCollection(payload, { adminUserId = null, ipAddress = null } = {}) {
  return withTransaction(async (conn) => {
    const slug = await ensureUniqueSlug(
      conn,
      'collections',
      payload.slug || payload.translations.en.name
    );

    const [res] = await conn.execute(
      `INSERT INTO collections (slug, image_path, collection_type, rules_json, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        slug,
        payload.imagePath ?? null,
        payload.collectionType || 'manual',
        payload.rules ? JSON.stringify(payload.rules) : null,
        payload.sortOrder ?? 0,
        payload.isActive === false ? 0 : 1,
      ]
    );
    const collectionId = Number(res.insertId);
    await upsertCollectionTranslations(
      conn,
      collectionId,
      payload.translations,
      payload.translations.en.name
    );

    if (payload.productIds?.length) {
      for (let i = 0; i < payload.productIds.length; i += 1) {
        await conn.execute(
          'INSERT IGNORE INTO collection_products (collection_id, product_id, sort_order) VALUES (?, ?, ?)',
          [collectionId, payload.productIds[i], i]
        );
      }
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: 'collection.create',
      entityType: 'collections',
      entityId: collectionId,
      details: { slug },
      ipAddress,
    });

    const [rows] = await conn.execute('SELECT *, 0 AS product_count FROM collections WHERE id = ?', [
      collectionId,
    ]);
    const [transRows] = await conn.execute(
      'SELECT collection_id, language_code, name, description FROM collection_translations WHERE collection_id = ?',
      [collectionId]
    );
    const transMap = new Map([[collectionId, {}]]);
    for (const t of transRows) {
      transMap.get(collectionId)[t.language_code] = {
        name: t.name,
        description: t.description || null,
      };
    }
    return formatCollectionRow(rows[0], transMap, 'en');
  });
}

export async function updateCollection(id, payload, { adminUserId = null, ipAddress = null } = {}) {
  return withTransaction(async (conn) => {
    const [existingRows] = await conn.execute(
      'SELECT * FROM collections WHERE id = ? LIMIT 1 FOR UPDATE',
      [id]
    );
    if (existingRows.length === 0) {
      throw AppError.notFound('Collection not found', 'COLLECTION_NOT_FOUND');
    }
    const existing = existingRows[0];
    const nextSlug = payload.slug ? await ensureUniqueSlug(conn, 'collections', payload.slug, id) : existing.slug;

    await conn.execute(
      `UPDATE collections
       SET slug = ?, image_path = ?, collection_type = ?, rules_json = ?, sort_order = ?, is_active = ?
       WHERE id = ?`,
      [
        nextSlug,
        payload.imagePath !== undefined ? payload.imagePath : existing.image_path,
        payload.collectionType ?? existing.collection_type,
        payload.rules !== undefined
          ? payload.rules
            ? JSON.stringify(payload.rules)
            : null
          : existing.rules_json,
        payload.sortOrder ?? existing.sort_order,
        payload.isActive !== undefined ? (payload.isActive ? 1 : 0) : existing.is_active,
        id,
      ]
    );

    if (payload.translations) {
      const [currentTrans] = await conn.execute(
        'SELECT language_code, name, description FROM collection_translations WHERE collection_id = ?',
        [id]
      );
      const currentMap = new Map(currentTrans.map((t) => [t.language_code, t]));
      const merged = {};
      for (const [langCode, incoming] of Object.entries(payload.translations)) {
        if (!incoming) continue;
        const prev = currentMap.get(langCode) || {};
        merged[langCode] = {
          name: incoming.name ?? prev.name ?? currentMap.get('en')?.name,
          description: incoming.description !== undefined ? incoming.description : prev.description,
        };
      }
      await upsertCollectionTranslations(conn, id, merged, currentMap.get('en')?.name);
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: 'collection.update',
      entityType: 'collections',
      entityId: id,
      details: { slug: nextSlug },
      ipAddress,
    });

    const [rows] = await conn.execute('SELECT *, 0 AS product_count FROM collections WHERE id = ?', [id]);
    const [transRows] = await conn.execute(
      'SELECT collection_id, language_code, name, description FROM collection_translations WHERE collection_id = ?',
      [id]
    );
    const transMap = new Map([[id, {}]]);
    for (const t of transRows) {
      transMap.get(id)[t.language_code] = {
        name: t.name,
        description: t.description || null,
      };
    }
    return formatCollectionRow(rows[0], transMap, 'en');
  });
}

export async function setCollectionProducts(
  id,
  productIds,
  { adminUserId = null, ipAddress = null } = {}
) {
  return withTransaction(async (conn) => {
    const [cols] = await conn.execute('SELECT id FROM collections WHERE id = ? LIMIT 1 FOR UPDATE', [id]);
    if (cols.length === 0) {
      throw AppError.notFound('Collection not found', 'COLLECTION_NOT_FOUND');
    }

    if (productIds.length > 0) {
      const placeholders = productIds.map(() => '?').join(',');
      const [prods] = await conn.query(
        `SELECT id FROM products WHERE id IN (${placeholders})`,
        productIds
      );
      if (prods.length !== new Set(productIds).size) {
        throw AppError.badRequest('One or more product IDs do not exist', null, 'INVALID_PRODUCT');
      }
    }

    await conn.execute('DELETE FROM collection_products WHERE collection_id = ?', [id]);
    const seen = new Set();
    let order = 0;
    for (const productId of productIds) {
      if (seen.has(productId)) continue;
      seen.add(productId);
      await conn.execute(
        'INSERT INTO collection_products (collection_id, product_id, sort_order) VALUES (?, ?, ?)',
        [id, productId, order]
      );
      order += 1;
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: 'collection.products_sync',
      entityType: 'collections',
      entityId: id,
      details: { count: seen.size },
      ipAddress,
    });

    return { collectionId: id, productIds: [...seen] };
  });
}

export async function deleteCollection(id, { adminUserId = null, ipAddress = null } = {}) {
  const result = await execute('DELETE FROM collections WHERE id = ?', [id]);
  if (result.affectedRows === 0) {
    throw AppError.notFound('Collection not found', 'COLLECTION_NOT_FOUND');
  }
  await recordAuditLog({ execute: async (s, p) => [await execute(s, p)] }, {
    adminUserId,
    action: 'collection.delete',
    entityType: 'collections',
    entityId: id,
    ipAddress,
  });
  return { id, deleted: true };
}
