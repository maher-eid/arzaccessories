import { execute, query, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { ensureUniqueSlug } from '../utils/slug.js';
import { pickTranslation } from '../utils/language.js';
import { computeStockDisplay } from '../utils/stockDisplay.js';
import { recordAuditLog } from '../utils/audit.js';
import { getSettingsMap } from './settings.service.js';
import { resolveOrCreateAttributeValueId } from './attribute.service.js';
import { imageStorage } from './imageStorage.service.js';

const SORT_SQL_MAP = {
  newest: 'p.created_at DESC, p.id DESC',
  price_asc: 'p.price ASC, p.id DESC',
  price_desc: 'p.price DESC, p.id DESC',
  bestselling: 'p.is_manual_bestseller DESC, COALESCE(sales_agg.units_sold, 0) DESC, p.created_at DESC, p.id DESC',
};

function toDecimalOrNull(value) {
  if (value === null || value === undefined) return null;
  return Number(Number(value).toFixed(2));
}

async function validateProductReferences(conn, payload, { isUpdate = false } = {}) {
  let categoryId = payload.categoryId;
  let subcategoryId = payload.subcategoryId;

  if (categoryId !== undefined && categoryId !== null) {
    const [catRows] = await conn.execute('SELECT id FROM categories WHERE id = ? LIMIT 1', [categoryId]);
    if (catRows.length === 0) {
      throw AppError.badRequest('Selected category does not exist', null, 'INVALID_CATEGORY');
    }
  }

  if (subcategoryId !== undefined && subcategoryId !== null) {
    const [subRows] = await conn.execute('SELECT id, parent_id FROM categories WHERE id = ? LIMIT 1', [
      subcategoryId,
    ]);
    if (subRows.length === 0) {
      throw AppError.badRequest('Selected subcategory does not exist', null, 'INVALID_SUBCATEGORY');
    }
    if (categoryId !== undefined && categoryId !== null && subRows[0].parent_id !== null) {
      if (Number(subRows[0].parent_id) !== Number(categoryId)) {
        throw AppError.badRequest(
          'Selected subcategory does not belong to the selected parent category',
          null,
          'INVALID_SUBCATEGORY_HIERARCHY'
        );
      }
    }
  }

  if (payload.compatibleIphoneModelIds && payload.compatibleIphoneModelIds.length > 0) {
    const placeholders = payload.compatibleIphoneModelIds.map(() => '?').join(',');
    const [modelRows] = await conn.query(
      `SELECT id FROM iphone_models WHERE id IN (${placeholders})`,
      payload.compatibleIphoneModelIds
    );
    if (modelRows.length !== new Set(payload.compatibleIphoneModelIds).size) {
      throw AppError.badRequest(
        'One or more specified iPhone model IDs do not exist',
        null,
        'INVALID_IPHONE_MODEL'
      );
    }
  }

  if (payload.collectionIds && payload.collectionIds.length > 0) {
    const placeholders = payload.collectionIds.map(() => '?').join(',');
    const [colRows] = await conn.query(
      `SELECT id FROM collections WHERE id IN (${placeholders})`,
      payload.collectionIds
    );
    if (colRows.length !== new Set(payload.collectionIds).size) {
      throw AppError.badRequest(
        'One or more specified collection IDs do not exist',
        null,
        'INVALID_COLLECTION'
      );
    }
  }

  if (payload.variants && payload.variants.length > 0) {
    const variantModelIds = [
      ...new Set(
        payload.variants.map((v) => v.iphoneModelId).filter((v) => v !== null && v !== undefined)
      ),
    ];
    if (variantModelIds.length > 0) {
      const placeholders = variantModelIds.map(() => '?').join(',');
      const [rows] = await conn.query(
        `SELECT id FROM iphone_models WHERE id IN (${placeholders})`,
        variantModelIds
      );
      if (rows.length !== variantModelIds.length) {
        throw AppError.badRequest(
          'Variant references an invalid iPhone model ID',
          null,
          'INVALID_IPHONE_MODEL'
        );
      }
    }
  }

  if (!isUpdate && payload.sku) {
    const [skuRows] = await conn.execute('SELECT id FROM products WHERE sku = ? LIMIT 1', [
      payload.sku,
    ]);
    if (skuRows.length > 0) {
      throw AppError.conflict(`Product SKU "${payload.sku}" already exists`, 'DUPLICATE_SKU');
    }
  }
}

async function upsertProductTranslations(conn, productId, translations, fallbackEnName) {
  for (const [langCode, data] of Object.entries(translations || {})) {
    if (!data) continue;
    const resolvedName = data.name || fallbackEnName;
    if (!resolvedName) continue;
    await conn.execute(
      `INSERT INTO product_translations
        (product_id, language_code, name, short_description, description, meta_title, meta_description)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        short_description = VALUES(short_description),
        description = VALUES(description),
        meta_title = VALUES(meta_title),
        meta_description = VALUES(meta_description)`,
      [
        productId,
        langCode,
        resolvedName,
        data.shortDescription ?? null,
        data.description ?? null,
        data.metaTitle ?? null,
        data.metaDescription ?? null,
      ]
    );
  }
}

async function syncVariantAttributeValues(conn, variantId, variantInput) {
  await conn.execute('DELETE FROM variant_attribute_values WHERE variant_id = ?', [variantId]);

  const valueIds = new Set(variantInput.attributeValueIds || []);
  if (Array.isArray(variantInput.attributes)) {
    for (const attr of variantInput.attributes) {
      const resolvedId = await resolveOrCreateAttributeValueId(conn, attr);
      valueIds.add(resolvedId);
    }
  }

  for (const valId of valueIds) {
    await conn.execute(
      'INSERT IGNORE INTO variant_attribute_values (variant_id, attribute_value_id) VALUES (?, ?)',
      [variantId, valId]
    );
  }
}

export async function hydrateProductsByIds(
  productIds,
  { lang = 'en', includePrivate = false, activeVariantsOnly = true } = {}
) {
  if (!productIds || productIds.length === 0) return [];

  const settings = await getSettingsMap({ publicOnly: !includePrivate });
  const stockThreshold = Number(settings.stock_badge_threshold ?? 3);
  const stockRule = settings.stock_badge_rule || 'greater_than_threshold';

  const placeholders = productIds.map(() => '?').join(',');

  const productRows = await query(
    `SELECT p.*,
       c.slug AS category_slug,
       sc.slug AS subcategory_slug
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN categories sc ON sc.id = p.subcategory_id
     WHERE p.id IN (${placeholders})`,
    productIds
  );

  const prodTransRows = await query(
    `SELECT product_id, language_code, name, short_description, description, meta_title, meta_description
     FROM product_translations
     WHERE product_id IN (${placeholders})`,
    productIds
  );

  const categoryIds = [
    ...new Set(
      productRows
        .flatMap((p) => [p.category_id, p.subcategory_id])
        .filter((v) => v !== null && v !== undefined)
        .map(Number)
    ),
  ];

  const catTransMap = new Map();
  if (categoryIds.length > 0) {
    const catPlaceholders = categoryIds.map(() => '?').join(',');
    const catTransRows = await query(
      `SELECT category_id, language_code, name FROM category_translations WHERE category_id IN (${catPlaceholders})`,
      categoryIds
    );
    for (const row of catTransRows) {
      const cid = Number(row.category_id);
      if (!catTransMap.has(cid)) catTransMap.set(cid, {});
      catTransMap.get(cid)[row.language_code] = row.name;
    }
  }

  const imageRows = await query(
    `SELECT id, product_id, variant_id, image_path, alt_text, sort_order, is_primary, is_secondary, created_at
     FROM product_images
     WHERE product_id IN (${placeholders})
     ORDER BY is_primary DESC, sort_order ASC, id ASC`,
    productIds
  );

  const variantWhere = activeVariantsOnly ? 'AND pv.is_active = 1' : '';
  const variantRows = await query(
    `SELECT pv.*, im.model_name AS iphone_model_name, im.slug AS iphone_model_slug
     FROM product_variants pv
     LEFT JOIN iphone_models im ON im.id = pv.iphone_model_id
     WHERE pv.product_id IN (${placeholders}) ${variantWhere}
     ORDER BY pv.sort_order ASC, pv.id ASC`,
    productIds
  );

  const variantIds = variantRows.map((v) => Number(v.id));
  const variantAttrsMap = new Map();
  if (variantIds.length > 0) {
    const varPlaceholders = variantIds.map(() => '?').join(',');
    const attrRows = await query(
      `SELECT vav.variant_id,
         pa.code AS attribute_code, pa.display_type,
         pav.id AS attribute_value_id, pav.value_code, pav.swatch_value,
         pat_en.name AS attribute_name_en, pat_ar.name AS attribute_name_ar,
         pavt_en.label AS label_en, pavt_ar.label AS label_ar
       FROM variant_attribute_values vav
       JOIN product_attribute_values pav ON pav.id = vav.attribute_value_id
       JOIN product_attributes pa ON pa.id = pav.attribute_id
       LEFT JOIN product_attribute_translations pat_en ON pat_en.attribute_id = pa.id AND pat_en.language_code = 'en'
       LEFT JOIN product_attribute_translations pat_ar ON pat_ar.attribute_id = pa.id AND pat_ar.language_code = 'ar'
       LEFT JOIN product_attribute_value_translations pavt_en ON pavt_en.attribute_value_id = pav.id AND pavt_en.language_code = 'en'
       LEFT JOIN product_attribute_value_translations pavt_ar ON pavt_ar.attribute_value_id = pav.id AND pavt_ar.language_code = 'ar'
       WHERE vav.variant_id IN (${varPlaceholders})
       ORDER BY pa.id ASC, pav.sort_order ASC`,
      variantIds
    );

    for (const row of attrRows) {
      const vid = Number(row.variant_id);
      if (!variantAttrsMap.has(vid)) variantAttrsMap.set(vid, []);
      const nameByLang = {
        en: row.attribute_name_en || row.attribute_code,
        ar: row.attribute_name_ar || row.attribute_name_en || row.attribute_code,
      };
      const labelByLang = {
        en: row.label_en || row.value_code,
        ar: row.label_ar || row.label_en || row.value_code,
      };
      variantAttrsMap.get(vid).push({
        attributeCode: row.attribute_code,
        attributeName: nameByLang[lang] || nameByLang.en,
        attributeNames: nameByLang,
        displayType: row.display_type,
        attributeValueId: Number(row.attribute_value_id),
        valueCode: row.value_code,
        label: labelByLang[lang] || labelByLang.en,
        labels: labelByLang,
        swatchValue: row.swatch_value || null,
      });
    }
  }

  const iphoneRows = await query(
    `SELECT pim.product_id, im.id, im.generation, im.model_name, im.slug, im.sort_order, im.is_active
     FROM product_iphone_models pim
     JOIN iphone_models im ON im.id = pim.iphone_model_id
     WHERE pim.product_id IN (${placeholders}) ${includePrivate ? '' : 'AND im.is_active = 1'}
     ORDER BY im.generation ASC, im.sort_order ASC, im.id ASC`,
    productIds
  );

  // Build maps
  const transByProd = new Map();
  for (const t of prodTransRows) {
    const pid = Number(t.product_id);
    if (!transByProd.has(pid)) transByProd.set(pid, {});
    transByProd.get(pid)[t.language_code] = {
      name: t.name,
      shortDescription: t.short_description || null,
      description: t.description || null,
      metaTitle: t.meta_title || null,
      metaDescription: t.meta_description || null,
    };
  }

  const imagesByProd = new Map();
  const imagesByVariant = new Map();
  for (const img of imageRows) {
    const pid = Number(img.product_id);
    const formattedImage = {
      id: Number(img.id),
      variantId: img.variant_id ? Number(img.variant_id) : null,
      imagePath: imageStorage.resolveLegacyImagePath(img.image_path, 'products'),
      altText: img.alt_text || null,
      sortOrder: Number(img.sort_order),
      isMain: Boolean(img.is_primary),
      isSecondary: Boolean(img.is_secondary),
    };
    if (!imagesByProd.has(pid)) imagesByProd.set(pid, []);
    imagesByProd.get(pid).push(formattedImage);
    if (formattedImage.variantId !== null) {
      if (!imagesByVariant.has(formattedImage.variantId)) {
        imagesByVariant.set(formattedImage.variantId, []);
      }
      imagesByVariant.get(formattedImage.variantId).push(formattedImage);
    }
  }

  const variantsByProd = new Map();
  for (const v of variantRows) {
    const pid = Number(v.product_id);
    if (!variantsByProd.has(pid)) variantsByProd.set(pid, []);
    const vid = Number(v.id);
    const variantImages = imagesByVariant.get(vid) || [];
    const variantStock = computeStockDisplay({
      quantity: v.stock_quantity,
      trackInventory: Boolean(v.track_inventory),
      allowBackorder: false,
      threshold: stockThreshold,
      rule: stockRule,
    });
    const formattedVariant = {
      id: vid,
      productId: pid,
      sku: v.sku || null,
      title: v.title || null,
      price: v.price !== null ? Number(v.price) : null,
      originalPrice: v.compare_at_price !== null ? Number(v.compare_at_price) : null,
      stockQuantity: Number(v.stock_quantity),
      trackInventory: Boolean(v.track_inventory),
      isActive: Boolean(v.is_active),
      sortOrder: Number(v.sort_order),
      imagePath: variantImages[0]?.imagePath || null,
      images: variantImages,
      iphoneModel: v.iphone_model_id
        ? {
            id: Number(v.iphone_model_id),
            modelName: v.iphone_model_name,
            slug: v.iphone_model_slug,
          }
        : null,
      attributes: variantAttrsMap.get(vid) || [],
      stock: variantStock,
    };
    if (includePrivate) {
      formattedVariant.costPrice = v.cost_price !== null ? Number(v.cost_price) : null;
    }
    variantsByProd.get(pid).push(formattedVariant);
  }

  const iphonesByProd = new Map();
  for (const m of iphoneRows) {
    const pid = Number(m.product_id);
    if (!iphonesByProd.has(pid)) iphonesByProd.set(pid, []);
    iphonesByProd.get(pid).push({
      id: Number(m.id),
      generation: Number(m.generation),
      modelName: m.model_name,
      slug: m.slug,
      sortOrder: Number(m.sort_order),
      isActive: Boolean(m.is_active),
    });
  }

  const byId = new Map();
  for (const p of productRows) {
    const pid = Number(p.id);
    const transMap = transByProd.get(pid) || {};
    const localized = pickTranslation(transMap, lang);
    const images = imagesByProd.get(pid) || [];
    const mainImage = images.find((img) => img.isMain) || images[0] || null;
    const variants = variantsByProd.get(pid) || [];
    const hasVariants = Boolean(p.has_variants) || variants.length > 0;

    const effectiveQuantity = hasVariants
      ? variants.filter((v) => v.isActive).reduce((sum, v) => sum + v.stockQuantity, 0)
      : Number(p.stock_quantity);

    const effectiveTrack = hasVariants
      ? variants.some((v) => v.isActive && v.trackInventory)
      : Boolean(p.track_inventory);

    const stockInfo = computeStockDisplay({
      quantity: effectiveQuantity,
      trackInventory: effectiveTrack,
      allowBackorder: Boolean(p.allow_backorder),
      threshold: stockThreshold,
      rule: stockRule,
    });

    const catTrans = p.category_id ? catTransMap.get(Number(p.category_id)) || {} : null;
    const subTrans = p.subcategory_id ? catTransMap.get(Number(p.subcategory_id)) || {} : null;

    const formatted = {
      id: pid,
      sku: p.sku || null,
      slug: p.slug,
      productType: p.product_type,
      name: localized?.name || p.slug,
      shortDescription: localized?.shortDescription || null,
      description: localized?.description || null,
      metaTitle: localized?.metaTitle || p.meta_title || null,
      metaDescription: localized?.metaDescription || p.meta_description || null,
      price: Number(p.price),
      originalPrice: p.compare_at_price !== null ? Number(p.compare_at_price) : null,
      status: p.status,
      isActive: Boolean(p.is_active),
      isFeatured: Boolean(p.is_featured),
      isNewArrival: Boolean(p.is_new_arrival),
      isBestSeller: Boolean(p.is_manual_bestseller),
      isCustomizable: Boolean(p.is_customizable),
      hasVariants,
      trackInventory: Boolean(p.track_inventory),
      allowBackorder: Boolean(p.allow_backorder),
      stockQuantity: effectiveQuantity,
      stock: stockInfo,
      weightGrams: p.weight_grams !== null ? Number(p.weight_grams) : null,
      category: p.category_id
        ? {
            id: Number(p.category_id),
            slug: p.category_slug,
            name: (catTrans && (catTrans[lang] || catTrans.en || catTrans.ar)) || p.category_slug,
            translations: catTrans,
          }
        : null,
      subcategory: p.subcategory_id
        ? {
            id: Number(p.subcategory_id),
            slug: p.subcategory_slug,
            name: (subTrans && (subTrans[lang] || subTrans.en || subTrans.ar)) || p.subcategory_slug,
            translations: subTrans,
          }
        : null,
      mainImage: mainImage ? mainImage.imagePath : null,
      secondaryImage: images.find((img) => img.isSecondary)?.imagePath || null,
      images,
      variants,
      compatibleIphoneModels: iphonesByProd.get(pid) || [],
      translations: transMap,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    };

    if (includePrivate) {
      formatted.costPrice = p.cost_price !== null ? Number(p.cost_price) : null;
      formatted.rawStockQuantity = Number(p.stock_quantity);
      formatted.deletedAt = p.deleted_at;
    }

    byId.set(pid, formatted);
  }

  return productIds.map((id) => byId.get(Number(id))).filter(Boolean);
}

export async function listProducts(filters = {}, { includePrivate = false } = {}) {
  const {
    page = 1,
    limit = 24,
    lang = 'en',
    q,
    search,
    category,
    subcategory,
    iphoneModel,
    productType,
    minPrice,
    maxPrice,
    availability,
    inStock,
    featured,
    newArrival,
    bestSeller,
    status,
    sort = 'newest',
  } = filters;

  const where = [];
  const params = [];

  if (!includePrivate) {
    where.push("p.status = 'active'", 'p.is_active = 1', 'p.deleted_at IS NULL');
  } else if (status && status !== 'all') {
    where.push('p.status = ?');
    params.push(status);
  } else if (!status) {
    where.push('p.deleted_at IS NULL');
  }

  const keyword = (q || search || '').trim();
  if (keyword) {
    const like = `%${keyword}%`;
    where.push(`(
      p.sku LIKE ?
      OR p.slug LIKE ?
      OR EXISTS (
        SELECT 1 FROM product_translations pt
        WHERE pt.product_id = p.id
          AND (pt.name LIKE ? OR pt.short_description LIKE ? OR pt.description LIKE ?)
      )
      OR EXISTS (
        SELECT 1 FROM product_variants pv_s
        WHERE pv_s.product_id = p.id AND pv_s.sku LIKE ?
      )
    )`);
    params.push(like, like, like, like, like, like);
  }

  if (category) {
    const isId = /^\d+$/.test(category);
    where.push(`EXISTS (
      SELECT 1 FROM categories c_filter
      WHERE ${isId ? 'c_filter.id = ?' : 'c_filter.slug = ?'}
        ${includePrivate ? '' : 'AND c_filter.is_active = 1'}
        AND (
          p.category_id = c_filter.id
          OR p.subcategory_id = c_filter.id
          OR p.category_id IN (SELECT child.id FROM categories child WHERE child.parent_id = c_filter.id)
          OR p.subcategory_id IN (SELECT child2.id FROM categories child2 WHERE child2.parent_id = c_filter.id)
        )
    )`);
    params.push(isId ? Number(category) : category);
  }

  if (subcategory) {
    const isId = /^\d+$/.test(subcategory);
    where.push(`EXISTS (
      SELECT 1 FROM categories sc_filter
      WHERE ${isId ? 'sc_filter.id = ?' : 'sc_filter.slug = ?'}
        ${includePrivate ? '' : 'AND sc_filter.is_active = 1'}
        AND (p.subcategory_id = sc_filter.id OR p.category_id = sc_filter.id)
    )`);
    params.push(isId ? Number(subcategory) : subcategory);
  }

  if (iphoneModel) {
    const isId = /^\d+$/.test(iphoneModel);
    const cond = isId ? 'im.id = ?' : 'im.slug = ?';
    const val = isId ? Number(iphoneModel) : iphoneModel;
    where.push(`(
      EXISTS (
        SELECT 1 FROM product_iphone_models pim
        JOIN iphone_models im ON im.id = pim.iphone_model_id
        WHERE pim.product_id = p.id AND im.is_active = 1 AND ${cond}
      )
      OR EXISTS (
        SELECT 1 FROM product_variants pv_im
        JOIN iphone_models im ON im.id = pv_im.iphone_model_id
        WHERE pv_im.product_id = p.id AND pv_im.is_active = 1 AND im.is_active = 1 AND ${cond}
      )
    )`);
    params.push(val, val);
  }

  if (productType) {
    where.push('p.product_type = ?');
    params.push(productType);
  }

  if (minPrice !== undefined) {
    where.push('p.price >= ?');
    params.push(minPrice);
  }

  if (maxPrice !== undefined) {
    where.push('p.price <= ?');
    params.push(maxPrice);
  }

  const effectiveAvailability =
    availability && availability !== 'all'
      ? availability
      : inStock === true
      ? 'in_stock'
      : inStock === false
      ? 'out_of_stock'
      : null;

  const inStockCondition = `(
    p.allow_backorder = 1
    OR (p.has_variants = 0 AND (p.track_inventory = 0 OR p.stock_quantity > 0))
    OR (p.has_variants = 1 AND EXISTS (
      SELECT 1 FROM product_variants pv_st
      WHERE pv_st.product_id = p.id AND pv_st.is_active = 1
        AND (pv_st.track_inventory = 0 OR pv_st.stock_quantity > 0)
    ))
  )`;

  if (effectiveAvailability === 'in_stock') {
    where.push(inStockCondition);
  } else if (effectiveAvailability === 'out_of_stock') {
    where.push(`NOT ${inStockCondition}`);
  }

  if (featured !== undefined) {
    where.push('p.is_featured = ?');
    params.push(featured ? 1 : 0);
  }

  if (newArrival !== undefined) {
    where.push('p.is_new_arrival = ?');
    params.push(newArrival ? 1 : 0);
  }

  if (bestSeller === true) {
    where.push(`(
      p.is_manual_bestseller = 1
      OR EXISTS (
        SELECT 1 FROM order_items oi_bs
        JOIN orders o_bs ON o_bs.id = oi_bs.order_id
        WHERE oi_bs.product_id = p.id AND o_bs.order_status <> 'cancelled'
      )
    )`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const needsSalesJoin = sort === 'bestselling';
  const salesJoinSql = needsSalesJoin
    ? `LEFT JOIN (
         SELECT oi.product_id, SUM(oi.quantity) AS units_sold
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.order_status <> 'cancelled' AND oi.product_id IS NOT NULL
         GROUP BY oi.product_id
       ) sales_agg ON sales_agg.product_id = p.id`
    : '';

  const countRows = await query(
    `SELECT COUNT(*) AS total FROM products p ${whereSql}`,
    params
  );
  const total = Number(countRows[0]?.total || 0);

  const offset = (page - 1) * limit;
  const orderSql = SORT_SQL_MAP[sort] || SORT_SQL_MAP.newest;

  const idRows = await query(
    `SELECT p.id
     FROM products p
     ${salesJoinSql}
     ${whereSql}
     ORDER BY ${orderSql}
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const ids = idRows.map((r) => Number(r.id));
  const items = await hydrateProductsByIds(ids, {
    lang,
    includePrivate,
    activeVariantsOnly: !includePrivate,
  });

  return {
    items,
    total,
    page,
    limit,
  };
}

export async function getPublicProductBySlug(slug, { lang = 'en' } = {}) {
  const rows = await execute(
    `SELECT id FROM products
     WHERE slug = ? AND status = 'active' AND is_active = 1 AND deleted_at IS NULL
     LIMIT 1`,
    [slug]
  );

  if (rows.length === 0) {
    throw AppError.notFound('Product not found', 'PRODUCT_NOT_FOUND');
  }

  const [product] = await hydrateProductsByIds([Number(rows[0].id)], {
    lang,
    includePrivate: false,
    activeVariantsOnly: true,
  });
  return product;
}

export async function getAdminProductById(id, { lang = 'en' } = {}) {
  const rows = await execute('SELECT id FROM products WHERE id = ? LIMIT 1', [id]);
  if (rows.length === 0) {
    throw AppError.notFound('Product not found', 'PRODUCT_NOT_FOUND');
  }

  const [product] = await hydrateProductsByIds([Number(id)], {
    lang,
    includePrivate: true,
    activeVariantsOnly: false,
  });
  return product;
}

export async function createProduct(payload, { adminUserId = null, ipAddress = null } = {}) {
  const productId = await withTransaction(async (conn) => {
    await validateProductReferences(conn, payload, { isUpdate: false });

    const slug = await ensureUniqueSlug(conn, 'products', payload.slug || payload.translations.en.name);
    const hasVariants = payload.hasVariants ?? (payload.variants && payload.variants.length > 0);
    const isActive = payload.status === 'active' ? 1 : 0;
    const deletedAt = payload.status === 'archived' ? new Date() : null;
    const compareAt = payload.originalPrice ?? payload.compareAtPrice ?? null;

    const [res] = await conn.execute(
      `INSERT INTO products (
        category_id, subcategory_id, sku, slug, product_type,
        price, compare_at_price, cost_price,
        stock_quantity, track_inventory, has_variants, allow_backorder,
        is_customizable, is_featured, is_active, status,
        is_new_arrival, is_manual_bestseller, weight_grams,
        meta_title, meta_description, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.categoryId ?? null,
        payload.subcategoryId ?? null,
        payload.sku ?? null,
        slug,
        payload.productType || 'physical',
        toDecimalOrNull(payload.price) ?? 0,
        toDecimalOrNull(compareAt),
        toDecimalOrNull(payload.costPrice),
        hasVariants ? 0 : payload.stockQuantity ?? 0,
        payload.trackInventory === false ? 0 : 1,
        hasVariants ? 1 : 0,
        payload.allowBackorder ? 1 : 0,
        payload.isCustomizable ? 1 : 0,
        payload.isFeatured ? 1 : 0,
        isActive,
        payload.status || 'active',
        payload.isNewArrival ? 1 : 0,
        payload.isBestSeller ? 1 : 0,
        payload.weightGrams ?? null,
        payload.metaTitle ?? payload.translations.en.metaTitle ?? null,
        payload.metaDescription ?? payload.translations.en.metaDescription ?? null,
        deletedAt,
      ]
    );

    const createdId = Number(res.insertId);
    await upsertProductTranslations(conn, createdId, payload.translations, payload.translations.en.name);

    // Record initial stock movement for simple (non-variant) product
    if (!hasVariants && payload.trackInventory !== false && (payload.stockQuantity ?? 0) > 0) {
      await conn.execute(
        `INSERT INTO inventory_movements
          (product_id, variant_id, movement_type, quantity_change, quantity_before, quantity_after, reference_type, reference_id, reason, created_by_admin_id)
         VALUES (?, NULL, 'initial_stock', ?, 0, ?, 'product', ?, 'Initial stock on product creation', ?)`,
        [createdId, payload.stockQuantity, payload.stockQuantity, createdId, adminUserId]
      );
    }

    // Compatible iPhone models (optional and decoupled from variants)
    if (payload.compatibleIphoneModelIds?.length) {
      for (const modelId of new Set(payload.compatibleIphoneModelIds)) {
        await conn.execute(
          'INSERT IGNORE INTO product_iphone_models (product_id, iphone_model_id) VALUES (?, ?)',
          [createdId, modelId]
        );
      }
    }

    // Collections
    if (payload.collectionIds?.length) {
      for (const collectionId of new Set(payload.collectionIds)) {
        await conn.execute(
          'INSERT IGNORE INTO collection_products (collection_id, product_id, sort_order) VALUES (?, ?, 0)',
          [collectionId, createdId]
        );
      }
    }

    // Variants
    if (hasVariants && payload.variants?.length) {
      for (let idx = 0; idx < payload.variants.length; idx += 1) {
        const v = payload.variants[idx];
        const vCompare = v.originalPrice ?? v.compareAtPrice ?? null;
        const [vRes] = await conn.execute(
          `INSERT INTO product_variants (
            product_id, iphone_model_id, sku, title,
            price, compare_at_price, cost_price,
            stock_quantity, track_inventory, is_active, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            createdId,
            v.iphoneModelId ?? null,
            v.sku ?? null,
            v.title ?? null,
            toDecimalOrNull(v.price),
            toDecimalOrNull(vCompare),
            toDecimalOrNull(v.costPrice),
            v.stockQuantity ?? 0,
            v.trackInventory === false ? 0 : 1,
            v.isActive === false ? 0 : 1,
            v.sortOrder ?? idx,
          ]
        );
        const variantId = Number(vRes.insertId);
        await syncVariantAttributeValues(conn, variantId, v);

        if (v.trackInventory !== false && (v.stockQuantity ?? 0) > 0) {
          await conn.execute(
            `INSERT INTO inventory_movements
              (product_id, variant_id, movement_type, quantity_change, quantity_before, quantity_after, reference_type, reference_id, reason, created_by_admin_id)
             VALUES (?, ?, 'initial_stock', ?, 0, ?, 'product_variant', ?, 'Initial stock on variant creation', ?)`,
            [createdId, variantId, v.stockQuantity, v.stockQuantity, variantId, adminUserId]
          );
        }
      }
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: 'product.create',
      entityType: 'products',
      entityId: createdId,
      details: { slug, sku: payload.sku ?? null, hasVariants },
      ipAddress,
    });

    return createdId;
  });

  return getAdminProductById(productId);
}

export async function updateProduct(id, payload, { adminUserId = null, ipAddress = null } = {}) {
  await withTransaction(async (conn) => {
    const [existingRows] = await conn.execute('SELECT * FROM products WHERE id = ? LIMIT 1 FOR UPDATE', [
      id,
    ]);
    if (existingRows.length === 0) {
      throw AppError.notFound('Product not found', 'PRODUCT_NOT_FOUND');
    }
    const existing = existingRows[0];

    await validateProductReferences(conn, payload, { isUpdate: true });

    const nextSlug = payload.slug ? await ensureUniqueSlug(conn, 'products', payload.slug, id) : existing.slug;
    const nextStatus = payload.status ?? existing.status;
    const nextIsActive = nextStatus === 'active' ? 1 : 0;
    const nextDeletedAt = nextStatus === 'archived' ? existing.deleted_at || new Date() : null;
    const nextHasVariants =
      payload.hasVariants !== undefined
        ? payload.hasVariants
        : payload.variants !== undefined
        ? payload.variants.length > 0
        : Boolean(existing.has_variants);

    const compareAt =
      payload.originalPrice !== undefined
        ? payload.originalPrice
        : payload.compareAtPrice !== undefined
        ? payload.compareAtPrice
        : existing.compare_at_price;

    const nextStockQty =
      !nextHasVariants && payload.stockQuantity !== undefined
        ? payload.stockQuantity
        : existing.stock_quantity;

    await conn.execute(
      `UPDATE products SET
        category_id = ?,
        subcategory_id = ?,
        sku = ?,
        slug = ?,
        product_type = ?,
        price = ?,
        compare_at_price = ?,
        cost_price = ?,
        stock_quantity = ?,
        track_inventory = ?,
        has_variants = ?,
        allow_backorder = ?,
        is_customizable = ?,
        is_featured = ?,
        is_active = ?,
        status = ?,
        is_new_arrival = ?,
        is_manual_bestseller = ?,
        weight_grams = ?,
        meta_title = ?,
        meta_description = ?,
        deleted_at = ?
      WHERE id = ?`,
      [
        payload.categoryId !== undefined ? payload.categoryId : existing.category_id,
        payload.subcategoryId !== undefined ? payload.subcategoryId : existing.subcategory_id,
        payload.sku !== undefined ? payload.sku : existing.sku,
        nextSlug,
        payload.productType ?? existing.product_type,
        payload.price !== undefined ? toDecimalOrNull(payload.price) : existing.price,
        toDecimalOrNull(compareAt),
        payload.costPrice !== undefined ? toDecimalOrNull(payload.costPrice) : existing.cost_price,
        nextStockQty,
        payload.trackInventory !== undefined ? (payload.trackInventory ? 1 : 0) : existing.track_inventory,
        nextHasVariants ? 1 : 0,
        payload.allowBackorder !== undefined ? (payload.allowBackorder ? 1 : 0) : existing.allow_backorder,
        payload.isCustomizable !== undefined ? (payload.isCustomizable ? 1 : 0) : existing.is_customizable,
        payload.isFeatured !== undefined ? (payload.isFeatured ? 1 : 0) : existing.is_featured,
        nextIsActive,
        nextStatus,
        payload.isNewArrival !== undefined ? (payload.isNewArrival ? 1 : 0) : existing.is_new_arrival,
        payload.isBestSeller !== undefined
          ? payload.isBestSeller
            ? 1
            : 0
          : existing.is_manual_bestseller,
        payload.weightGrams !== undefined ? payload.weightGrams : existing.weight_grams,
        payload.metaTitle !== undefined ? payload.metaTitle : existing.meta_title,
        payload.metaDescription !== undefined ? payload.metaDescription : existing.meta_description,
        nextDeletedAt,
        id,
      ]
    );

    if (!nextHasVariants && payload.stockQuantity !== undefined && payload.stockQuantity !== existing.stock_quantity) {
      const delta = payload.stockQuantity - existing.stock_quantity;
      await conn.execute(
        `INSERT INTO inventory_movements
          (product_id, variant_id, movement_type, quantity_change, quantity_before, quantity_after, reference_type, reference_id, reason, created_by_admin_id)
         VALUES (?, NULL, 'manual_adjustment', ?, ?, ?, 'product', ?, 'Stock updated via product edit', ?)`,
        [id, delta, existing.stock_quantity, payload.stockQuantity, id, adminUserId]
      );
    }

    if (payload.translations) {
      const [currentTransRows] = await conn.execute(
        'SELECT language_code, name, short_description, description, meta_title, meta_description FROM product_translations WHERE product_id = ?',
        [id]
      );
      const currentMap = new Map(currentTransRows.map((t) => [t.language_code, t]));
      const merged = {};
      for (const [langCode, incoming] of Object.entries(payload.translations)) {
        if (!incoming) continue;
        const prev = currentMap.get(langCode) || {};
        merged[langCode] = {
          name: incoming.name ?? prev.name ?? currentMap.get('en')?.name,
          shortDescription:
            incoming.shortDescription !== undefined ? incoming.shortDescription : prev.short_description,
          description: incoming.description !== undefined ? incoming.description : prev.description,
          metaTitle: incoming.metaTitle !== undefined ? incoming.metaTitle : prev.meta_title,
          metaDescription:
            incoming.metaDescription !== undefined ? incoming.metaDescription : prev.meta_description,
        };
      }
      await upsertProductTranslations(conn, id, merged, currentMap.get('en')?.name);
    }

    if (payload.compatibleIphoneModelIds !== undefined) {
      await conn.execute('DELETE FROM product_iphone_models WHERE product_id = ?', [id]);
      for (const modelId of new Set(payload.compatibleIphoneModelIds)) {
        await conn.execute(
          'INSERT IGNORE INTO product_iphone_models (product_id, iphone_model_id) VALUES (?, ?)',
          [id, modelId]
        );
      }
    }

    if (payload.collectionIds !== undefined) {
      await conn.execute('DELETE FROM collection_products WHERE product_id = ?', [id]);
      for (const collectionId of new Set(payload.collectionIds)) {
        await conn.execute(
          'INSERT IGNORE INTO collection_products (collection_id, product_id, sort_order) VALUES (?, ?, 0)',
          [collectionId, id]
        );
      }
    }

    if (payload.variants !== undefined) {
      const [existingVariants] = await conn.execute(
        'SELECT * FROM product_variants WHERE product_id = ? FOR UPDATE',
        [id]
      );
      const existingById = new Map(existingVariants.map((v) => [Number(v.id), v]));
      const incomingIds = new Set();

      for (let idx = 0; idx < payload.variants.length; idx += 1) {
        const v = payload.variants[idx];
        const vCompare = v.originalPrice ?? v.compareAtPrice ?? null;

        if (v.id && existingById.has(v.id)) {
          const prevVar = existingById.get(v.id);
          incomingIds.add(v.id);
          const nextVarQty = v.stockQuantity !== undefined ? v.stockQuantity : prevVar.stock_quantity;

          await conn.execute(
            `UPDATE product_variants SET
              iphone_model_id = ?, sku = ?, title = ?,
              price = ?, compare_at_price = ?, cost_price = ?,
              stock_quantity = ?, track_inventory = ?, is_active = ?, sort_order = ?
             WHERE id = ? AND product_id = ?`,
            [
              v.iphoneModelId !== undefined ? v.iphoneModelId : prevVar.iphone_model_id,
              v.sku !== undefined ? v.sku : prevVar.sku,
              v.title !== undefined ? v.title : prevVar.title,
              v.price !== undefined ? toDecimalOrNull(v.price) : prevVar.price,
              v.originalPrice !== undefined || v.compareAtPrice !== undefined
                ? toDecimalOrNull(vCompare)
                : prevVar.compare_at_price,
              v.costPrice !== undefined ? toDecimalOrNull(v.costPrice) : prevVar.cost_price,
              nextVarQty,
              v.trackInventory !== undefined ? (v.trackInventory ? 1 : 0) : prevVar.track_inventory,
              v.isActive !== undefined ? (v.isActive ? 1 : 0) : prevVar.is_active,
              v.sortOrder !== undefined ? v.sortOrder : idx,
              v.id,
              id,
            ]
          );

          if (v.attributes !== undefined || v.attributeValueIds !== undefined) {
            await syncVariantAttributeValues(conn, v.id, v);
          }

          if (nextVarQty !== prevVar.stock_quantity) {
            await conn.execute(
              `INSERT INTO inventory_movements
                (product_id, variant_id, movement_type, quantity_change, quantity_before, quantity_after, reference_type, reference_id, reason, created_by_admin_id)
               VALUES (?, ?, 'manual_adjustment', ?, ?, ?, 'product_variant', ?, 'Variant stock updated via product edit', ?)`,
              [id, v.id, nextVarQty - prevVar.stock_quantity, prevVar.stock_quantity, nextVarQty, v.id, adminUserId]
            );
          }
        } else {
          const [vRes] = await conn.execute(
            `INSERT INTO product_variants (
              product_id, iphone_model_id, sku, title,
              price, compare_at_price, cost_price,
              stock_quantity, track_inventory, is_active, sort_order
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              v.iphoneModelId ?? null,
              v.sku ?? null,
              v.title ?? null,
              toDecimalOrNull(v.price),
              toDecimalOrNull(vCompare),
              toDecimalOrNull(v.costPrice),
              v.stockQuantity ?? 0,
              v.trackInventory === false ? 0 : 1,
              v.isActive === false ? 0 : 1,
              v.sortOrder ?? idx,
            ]
          );
          const newVarId = Number(vRes.insertId);
          incomingIds.add(newVarId);
          await syncVariantAttributeValues(conn, newVarId, v);

          if (v.trackInventory !== false && (v.stockQuantity ?? 0) > 0) {
            await conn.execute(
              `INSERT INTO inventory_movements
                (product_id, variant_id, movement_type, quantity_change, quantity_before, quantity_after, reference_type, reference_id, reason, created_by_admin_id)
               VALUES (?, ?, 'initial_stock', ?, 0, ?, 'product_variant', ?, 'Initial stock on new variant', ?)`,
              [id, newVarId, v.stockQuantity, v.stockQuantity, newVarId, adminUserId]
            );
          }
        }
      }

      // Safely deactivate variants omitted from payload (preserving order/inventory history)
      for (const oldVar of existingVariants) {
        const oldId = Number(oldVar.id);
        if (!incomingIds.has(oldId)) {
          await conn.execute('UPDATE product_variants SET is_active = 0 WHERE id = ?', [oldId]);
        }
      }
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: 'product.update',
      entityType: 'products',
      entityId: id,
      details: { slug: nextSlug, status: nextStatus },
      ipAddress,
    });
  });

  return getAdminProductById(id);
}

export async function updateProductStatus(id, status, { adminUserId = null, ipAddress = null } = {}) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute('SELECT id, status FROM products WHERE id = ? LIMIT 1 FOR UPDATE', [
      id,
    ]);
    if (rows.length === 0) {
      throw AppError.notFound('Product not found', 'PRODUCT_NOT_FOUND');
    }

    const isActive = status === 'active' ? 1 : 0;
    const deletedAt = status === 'archived' ? new Date() : null;

    await conn.execute(
      'UPDATE products SET status = ?, is_active = ?, deleted_at = ? WHERE id = ?',
      [status, isActive, deletedAt, id]
    );

    await recordAuditLog(conn, {
      adminUserId,
      action: 'product.status',
      entityType: 'products',
      entityId: id,
      details: { previousStatus: rows[0].status, newStatus: status },
      ipAddress,
    });

    return { id: Number(id), status, isActive: Boolean(isActive) };
  });
}

export async function archiveOrDeleteProduct(id, { adminUserId = null, ipAddress = null } = {}) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT id, slug, status FROM products WHERE id = ? LIMIT 1 FOR UPDATE',
      [id]
    );
    if (rows.length === 0) {
      throw AppError.notFound('Product not found', 'PRODUCT_NOT_FOUND');
    }

    const [orderRefs] = await conn.execute(
      'SELECT COUNT(*) AS cnt FROM order_items WHERE product_id = ?',
      [id]
    );
    const [invRefs] = await conn.execute(
      'SELECT COUNT(*) AS cnt FROM inventory_movements WHERE product_id = ?',
      [id]
    );

    if (Number(orderRefs[0].cnt) > 0 || Number(invRefs[0].cnt) > 0) {
      await conn.execute(
        "UPDATE products SET status = 'archived', is_active = 0, deleted_at = COALESCE(deleted_at, NOW()) WHERE id = ?",
        [id]
      );
      await recordAuditLog(conn, {
        adminUserId,
        action: 'product.archive',
        entityType: 'products',
        entityId: id,
        details: { reason: 'Preserved historical order/inventory references' },
        ipAddress,
      });
      return { id: Number(id), archived: true, deleted: false, status: 'archived' };
    }

    await conn.execute('DELETE FROM products WHERE id = ?', [id]);
    await recordAuditLog(conn, {
      adminUserId,
      action: 'product.delete',
      entityType: 'products',
      entityId: id,
      ipAddress,
    });
    return { id: Number(id), archived: false, deleted: true, status: 'deleted' };
  });
}
