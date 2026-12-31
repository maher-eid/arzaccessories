import { execute, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { ensureUniqueSlug } from '../utils/slug.js';
import { pickTranslation } from '../utils/language.js';
import { recordAuditLog } from '../utils/audit.js';
import { imageStorage } from './imageStorage.service.js';
import {
  safeUnlinkCategoryImage,
  validateAndSaveCategoryImageFile,
} from './image.service.js';
function formatCategoryRow(row, translationsByCat, lang = 'en') {
  const transMap = translationsByCat.get(Number(row.id)) || {};
  const localized = pickTranslation(transMap, lang);

  return {
    id: Number(row.id),
    parentId: row.parent_id ? Number(row.parent_id) : null,
    slug: row.slug,
    name: localized?.name || row.slug,
    description: localized?.description || null,
    metaTitle: localized?.metaTitle || null,
    metaDescription: localized?.metaDescription || null,
    imagePath: imageStorage.resolveLegacyImagePath(row.image_path, 'categories'),
    sortOrder: Number(row.sort_order),
    isActive: Boolean(row.is_active),
    productCount: Number(row.product_count || 0),
    translations: transMap,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function fetchCategoryTranslations(categoryIds) {
  const map = new Map();
  if (!categoryIds.length) return map;

  const placeholders = categoryIds.map(() => '?').join(',');
  const rows = await execute(
    `SELECT category_id, language_code, name, description, meta_title, meta_description
     FROM category_translations
     WHERE category_id IN (${placeholders})`,
    categoryIds
  );

  for (const row of rows) {
    const catId = Number(row.category_id);
    if (!map.has(catId)) map.set(catId, {});
    map.get(catId)[row.language_code] = {
      name: row.name,
      description: row.description || null,
      metaTitle: row.meta_title || null,
      metaDescription: row.meta_description || null,
    };
  }
  return map;
}

function buildCategoryTree(flatCategories) {
  const byId = new Map();
  const roots = [];

  for (const cat of flatCategories) {
    byId.set(cat.id, { ...cat, children: [] });
  }

  for (const cat of byId.values()) {
    if (cat.parentId && byId.has(cat.parentId)) {
      byId.get(cat.parentId).children.push(cat);
    } else {
      roots.push(cat);
    }
  }
  return roots;
}

export async function listCategories({ publicOnly = true, lang = 'en' } = {}) {
  const whereClause = publicOnly ? 'WHERE c.is_active = 1' : '';
  const productCountCondition = publicOnly
    ? "AND p.status = 'active' AND p.is_active = 1 AND p.deleted_at IS NULL"
    : 'AND p.deleted_at IS NULL';

  const rows = await execute(
    `SELECT c.*,
       (SELECT COUNT(DISTINCT p.id)
        FROM products p
        WHERE (p.category_id = c.id OR p.subcategory_id = c.id) ${productCountCondition}) AS product_count
     FROM categories c
     ${whereClause}
     ORDER BY c.sort_order ASC, c.id ASC`
  );

  const translationsByCat = await fetchCategoryTranslations(rows.map((r) => Number(r.id)));
  const items = rows.map((row) => formatCategoryRow(row, translationsByCat, lang));

  return {
    categories: items,
    tree: buildCategoryTree(items),
  };
}

export async function getCategoryBySlug(slug, { lang = 'en' } = {}) {
  const rows = await execute(
    `SELECT c.*,
       (SELECT COUNT(DISTINCT p.id)
        FROM products p
        WHERE (p.category_id = c.id OR p.subcategory_id = c.id)
          AND p.status = 'active' AND p.is_active = 1 AND p.deleted_at IS NULL) AS product_count
     FROM categories c
     WHERE c.slug = ? AND c.is_active = 1
     LIMIT 1`,
    [slug]
  );

  if (rows.length === 0) {
    throw AppError.notFound('Category not found', 'CATEGORY_NOT_FOUND');
  }

  const categoryRow = rows[0];
  const childRows = await execute(
    `SELECT c.*,
       (SELECT COUNT(DISTINCT p.id)
        FROM products p
        WHERE (p.category_id = c.id OR p.subcategory_id = c.id)
          AND p.status = 'active' AND p.is_active = 1 AND p.deleted_at IS NULL) AS product_count
     FROM categories c
     WHERE c.parent_id = ? AND c.is_active = 1
     ORDER BY c.sort_order ASC, c.id ASC`,
    [categoryRow.id]
  );

  const ids = [Number(categoryRow.id), ...childRows.map((c) => Number(c.id))];
  const translationsByCat = await fetchCategoryTranslations(ids);
  const category = formatCategoryRow(categoryRow, translationsByCat, lang);
  category.children = childRows.map((c) => formatCategoryRow(c, translationsByCat, lang));

  return category;
}

async function upsertCategoryTranslations(conn, categoryId, translations) {
  for (const [langCode, data] of Object.entries(translations || {})) {
    if (!data || !data.name) continue;
    await conn.execute(
      `INSERT INTO category_translations (category_id, language_code, name, description, meta_title, meta_description)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         description = VALUES(description),
         meta_title = VALUES(meta_title),
         meta_description = VALUES(meta_description)`,
      [
        categoryId,
        langCode,
        data.name,
        data.description ?? null,
        data.metaTitle ?? null,
        data.metaDescription ?? null,
      ]
    );
  }
}

export async function createCategory(payload, { adminUserId = null, ipAddress = null } = {}) {
  return withTransaction(async (conn) => {
    if (payload.parentId) {
      const [parents] = await conn.execute('SELECT id FROM categories WHERE id = ? LIMIT 1', [
        payload.parentId,
      ]);
      if (parents.length === 0) {
        throw AppError.badRequest('Parent category does not exist', null, 'INVALID_PARENT_CATEGORY');
      }
    }

    const slug = await ensureUniqueSlug(
      conn,
      'categories',
      payload.slug || payload.translations.en.name
    );

    const [res] = await conn.execute(
      `INSERT INTO categories (parent_id, slug, image_path, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?)`,
      [
        payload.parentId ?? null,
        slug,
        payload.imagePath ?? null,
        payload.sortOrder ?? 0,
        payload.isActive === false ? 0 : 1,
      ]
    );

    const categoryId = Number(res.insertId);
    await upsertCategoryTranslations(conn, categoryId, payload.translations);

    await recordAuditLog(conn, {
      adminUserId,
      action: 'category.create',
      entityType: 'categories',
      entityId: categoryId,
      details: { slug },
      ipAddress,
    });

    const [created] = await conn.execute('SELECT *, 0 AS product_count FROM categories WHERE id = ?', [
      categoryId,
    ]);
    const [transRows] = await conn.execute(
      'SELECT category_id, language_code, name, description, meta_title, meta_description FROM category_translations WHERE category_id = ?',
      [categoryId]
    );
    const transMap = new Map([[categoryId, {}]]);
    for (const t of transRows) {
      transMap.get(categoryId)[t.language_code] = {
        name: t.name,
        description: t.description || null,
        metaTitle: t.meta_title || null,
        metaDescription: t.meta_description || null,
      };
    }

    return formatCategoryRow(created[0], transMap, 'en');
  });
}

export async function updateCategory(id, payload, { adminUserId = null, ipAddress = null } = {}) {
  return withTransaction(async (conn) => {
    const [existingRows] = await conn.execute('SELECT * FROM categories WHERE id = ? LIMIT 1 FOR UPDATE', [
      id,
    ]);
    if (existingRows.length === 0) {
      throw AppError.notFound('Category not found', 'CATEGORY_NOT_FOUND');
    }
    const existing = existingRows[0];

    let nextParentId = existing.parent_id;
    if (payload.parentId !== undefined) {
      if (payload.parentId === id) {
        throw AppError.badRequest('A category cannot be its own parent', null, 'INVALID_PARENT_CATEGORY');
      }
      if (payload.parentId !== null) {
        const [parents] = await conn.execute('SELECT id, parent_id FROM categories WHERE id = ? LIMIT 1', [
          payload.parentId,
        ]);
        if (parents.length === 0) {
          throw AppError.badRequest('Parent category does not exist', null, 'INVALID_PARENT_CATEGORY');
        }
        if (Number(parents[0].parent_id) === id) {
          throw AppError.badRequest('Circular category hierarchy is not allowed', null, 'INVALID_PARENT_CATEGORY');
        }
      }
      nextParentId = payload.parentId;
    }

    const nextSlug = payload.slug
      ? await ensureUniqueSlug(conn, 'categories', payload.slug, id)
      : existing.slug;

    await conn.execute(
      `UPDATE categories
       SET parent_id = ?, slug = ?, image_path = ?, sort_order = ?, is_active = ?
       WHERE id = ?`,
      [
        nextParentId,
        nextSlug,
        payload.imagePath !== undefined ? payload.imagePath : existing.image_path,
        payload.sortOrder !== undefined ? payload.sortOrder : existing.sort_order,
        payload.isActive !== undefined ? (payload.isActive ? 1 : 0) : existing.is_active,
        id,
      ]
    );

    if (payload.translations) {
      const [currentTrans] = await conn.execute(
        'SELECT language_code, name, description, meta_title, meta_description FROM category_translations WHERE category_id = ?',
        [id]
      );
      const currentMap = new Map(currentTrans.map((t) => [t.language_code, t]));
      const merged = {};
      for (const [langCode, incoming] of Object.entries(payload.translations)) {
        if (!incoming) continue;
        const prev = currentMap.get(langCode) || {};
        const name = incoming.name ?? prev.name;
        if (!name) continue;
        merged[langCode] = {
          name,
          description: incoming.description !== undefined ? incoming.description : prev.description,
          metaTitle: incoming.metaTitle !== undefined ? incoming.metaTitle : prev.meta_title,
          metaDescription:
            incoming.metaDescription !== undefined ? incoming.metaDescription : prev.meta_description,
        };
      }
      await upsertCategoryTranslations(conn, id, merged);
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: 'category.update',
      entityType: 'categories',
      entityId: id,
      details: { slug: nextSlug },
      ipAddress,
    });

    const [updated] = await conn.execute('SELECT *, 0 AS product_count FROM categories WHERE id = ?', [
      id,
    ]);
    const [transRows] = await conn.execute(
      'SELECT category_id, language_code, name, description, meta_title, meta_description FROM category_translations WHERE category_id = ?',
      [id]
    );
    const transMap = new Map([[id, {}]]);
    for (const t of transRows) {
      transMap.get(id)[t.language_code] = {
        name: t.name,
        description: t.description || null,
        metaTitle: t.meta_title || null,
        metaDescription: t.meta_description || null,
      };
    }
    return formatCategoryRow(updated[0], transMap, 'en');
  });
}

export async function updateCategoryStatus(id, isActive, { adminUserId = null, ipAddress = null } = {}) {
  const result = await execute('UPDATE categories SET is_active = ? WHERE id = ?', [
    isActive ? 1 : 0,
    id,
  ]);
  if (result.affectedRows === 0) {
    throw AppError.notFound('Category not found', 'CATEGORY_NOT_FOUND');
  }
  await recordAuditLog({ execute: async (s, p) => [await execute(s, p)] }, {
    adminUserId,
    action: 'category.status',
    entityType: 'categories',
    entityId: id,
    details: { isActive },
    ipAddress,
  });
  return { id, isActive: Boolean(isActive) };
}

export async function deleteCategory(id, { adminUserId = null, ipAddress = null } = {}) {
  return withTransaction(async (conn) => {
    const [existing] = await conn.execute('SELECT id, slug FROM categories WHERE id = ? LIMIT 1 FOR UPDATE', [
      id,
    ]);
    if (existing.length === 0) {
      throw AppError.notFound('Category not found', 'CATEGORY_NOT_FOUND');
    }

    const [children] = await conn.execute('SELECT COUNT(*) AS cnt FROM categories WHERE parent_id = ?', [
      id,
    ]);
    const [products] = await conn.execute(
      'SELECT COUNT(*) AS cnt FROM products WHERE category_id = ? OR subcategory_id = ?',
      [id, id]
    );

    if (Number(children[0].cnt) > 0 || Number(products[0].cnt) > 0) {
      await conn.execute('UPDATE categories SET is_active = 0 WHERE id = ?', [id]);
      await recordAuditLog(conn, {
        adminUserId,
        action: 'category.deactivate',
        entityType: 'categories',
        entityId: id,
        details: { reason: 'Referenced by products or subcategories' },
        ipAddress,
      });
      return { id, deleted: false, deactivated: true };
    }

    await conn.execute('DELETE FROM categories WHERE id = ?', [id]);
    await recordAuditLog(conn, {
      adminUserId,
      action: 'category.delete',
      entityType: 'categories',
      entityId: id,
      ipAddress,
    });
    return { id, deleted: true, deactivated: false };
  });
}

async function fetchFormattedCategoryById(conn, id) {
  const [rows] = await conn.execute(
    `SELECT c.*,
       (SELECT COUNT(DISTINCT p.id)
        FROM products p
        WHERE (p.category_id = c.id OR p.subcategory_id = c.id)
          AND p.deleted_at IS NULL) AS product_count
     FROM categories c
     WHERE c.id = ?
     LIMIT 1`,
    [id]
  );
  const [transRows] = await conn.execute(
    'SELECT category_id, language_code, name, description, meta_title, meta_description FROM category_translations WHERE category_id = ?',
    [id]
  );
  const transMap = new Map([[Number(id), {}]]);
  for (const t of transRows) {
    transMap.get(Number(id))[t.language_code] = {
      name: t.name,
      description: t.description || null,
      metaTitle: t.meta_title || null,
      metaDescription: t.meta_description || null,
    };
  }
  return formatCategoryRow(rows[0], transMap, 'en');
}

export async function uploadCategoryImage(
  id,
  file,
  { adminUserId = null, ipAddress = null } = {}
) {
  const saved = await validateAndSaveCategoryImageFile(file);
  let previousPath = null;
  let category;

  try {
    category = await withTransaction(async (conn) => {
      const [rows] = await conn.execute(
        'SELECT id, image_path FROM categories WHERE id = ? LIMIT 1 FOR UPDATE',
        [id]
      );
      if (rows.length === 0) {
        throw AppError.notFound('Category not found', 'CATEGORY_NOT_FOUND');
      }

      previousPath = rows[0].image_path || null;
      await conn.execute('UPDATE categories SET image_path = ? WHERE id = ?', [
        saved.publicPath,
        id,
      ]);

      await recordAuditLog(conn, {
        adminUserId,
        action: 'category_image.upload',
        entityType: 'categories',
        entityId: id,
        details: { imagePath: saved.publicPath, replaced: Boolean(previousPath) },
        ipAddress,
      });

      return fetchFormattedCategoryById(conn, id);
    });
  } catch (error) {
    await safeUnlinkCategoryImage(saved.publicPath).catch(() => {});
    throw error;
  }

  if (previousPath && previousPath !== saved.publicPath) {
    await safeUnlinkCategoryImage(previousPath);
  }
  return category;
}

export async function removeCategoryImage(
  id,
  { adminUserId = null, ipAddress = null } = {}
) {
  let previousPath = null;

  const category = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT id, image_path FROM categories WHERE id = ? LIMIT 1 FOR UPDATE',
      [id]
    );
    if (rows.length === 0) {
      throw AppError.notFound('Category not found', 'CATEGORY_NOT_FOUND');
    }

    previousPath = rows[0].image_path || null;
    await conn.execute('UPDATE categories SET image_path = NULL WHERE id = ?', [id]);

    await recordAuditLog(conn, {
      adminUserId,
      action: 'category_image.delete',
      entityType: 'categories',
      entityId: id,
      details: { previousPath },
      ipAddress,
    });

    return fetchFormattedCategoryById(conn, id);
  });

  if (previousPath) {
    await safeUnlinkCategoryImage(previousPath);
  }

  return category;
}
