import { execute, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { slugify } from '../utils/slug.js';

export async function listAttributes() {
  const attributes = await execute(
    'SELECT id, code, display_type, is_active FROM product_attributes ORDER BY id ASC'
  );
  if (!attributes.length) return [];

  const attrTranslations = await execute(
    'SELECT attribute_id, language_code, name FROM product_attribute_translations'
  );
  const values = await execute(
    'SELECT id, attribute_id, value_code, swatch_value, sort_order FROM product_attribute_values ORDER BY sort_order ASC, id ASC'
  );
  const valTranslations = await execute(
    'SELECT attribute_value_id, language_code, label FROM product_attribute_value_translations'
  );

  const attrTransMap = new Map();
  for (const row of attrTranslations) {
    const aid = Number(row.attribute_id);
    if (!attrTransMap.has(aid)) attrTransMap.set(aid, {});
    attrTransMap.get(aid)[row.language_code] = row.name;
  }

  const valTransMap = new Map();
  for (const row of valTranslations) {
    const vid = Number(row.attribute_value_id);
    if (!valTransMap.has(vid)) valTransMap.set(vid, {});
    valTransMap.get(vid)[row.language_code] = row.label;
  }

  const valuesByAttr = new Map();
  for (const val of values) {
    const aid = Number(val.attribute_id);
    if (!valuesByAttr.has(aid)) valuesByAttr.set(aid, []);
    valuesByAttr.get(aid).push({
      id: Number(val.id),
      valueCode: val.value_code,
      swatchValue: val.swatch_value || null,
      sortOrder: Number(val.sort_order),
      labels: valTransMap.get(Number(val.id)) || {},
    });
  }

  return attributes.map((attr) => ({
    id: Number(attr.id),
    code: attr.code,
    displayType: attr.display_type,
    isActive: Boolean(attr.is_active),
    names: attrTransMap.get(Number(attr.id)) || {},
    values: valuesByAttr.get(Number(attr.id)) || [],
  }));
}

export async function createAttribute(payload) {
  return withTransaction(async (conn) => {
    const [res] = await conn.execute(
      'INSERT INTO product_attributes (code, display_type, is_active) VALUES (?, ?, ?)',
      [payload.code, payload.displayType, payload.isActive ? 1 : 0]
    );
    const attributeId = Number(res.insertId);

    for (const [langCode, name] of Object.entries(payload.translations)) {
      if (!name) continue;
      await conn.execute(
        'INSERT INTO product_attribute_translations (attribute_id, language_code, name) VALUES (?, ?, ?)',
        [attributeId, langCode, name]
      );
    }

    return {
      id: attributeId,
      code: payload.code,
      displayType: payload.displayType,
      isActive: payload.isActive,
      names: payload.translations,
      values: [],
    };
  });
}

export async function createAttributeValue(attributeId, payload) {
  return withTransaction(async (conn) => {
    const [attrs] = await conn.execute('SELECT id FROM product_attributes WHERE id = ? LIMIT 1', [
      attributeId,
    ]);
    if (attrs.length === 0) {
      throw AppError.notFound('Product attribute not found', 'ATTRIBUTE_NOT_FOUND');
    }

    const [res] = await conn.execute(
      `INSERT INTO product_attribute_values (attribute_id, value_code, swatch_value, sort_order)
       VALUES (?, ?, ?, ?)`,
      [attributeId, payload.valueCode, payload.swatchValue ?? null, payload.sortOrder ?? 0]
    );
    const valueId = Number(res.insertId);

    for (const [langCode, label] of Object.entries(payload.translations)) {
      if (!label) continue;
      await conn.execute(
        'INSERT INTO product_attribute_value_translations (attribute_value_id, language_code, label) VALUES (?, ?, ?)',
        [valueId, langCode, label]
      );
    }

    return {
      id: valueId,
      attributeId,
      valueCode: payload.valueCode,
      swatchValue: payload.swatchValue ?? null,
      sortOrder: payload.sortOrder ?? 0,
      labels: payload.translations,
    };
  });
}

function normalizeSwatchForCompare(attrCode, displayType, swatchValue) {
  if (!swatchValue) return null;
  const trimmed = String(swatchValue).trim();
  if (!trimmed) return null;
  const isColor = displayType === 'color' || attrCode === 'color';
  if (isColor && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
    if (trimmed.length === 4) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toUpperCase();
    }
    return trimmed.toUpperCase();
  }
  return trimmed;
}

/**
 * Resolves or upserts an attribute + value pair inside an active DB transaction.
 * Used when creating/updating product variants with inline attribute options (e.g., color, size, material).
 */
export async function resolveOrCreateAttributeValueId(conn, attrInput) {
  const attrCode = slugify(attrInput.attributeCode || attrInput.name || 'option', 'option');
  const displayType = attrInput.displayType || (attrCode === 'color' ? 'color' : 'text');
  const normalizedSwatch = normalizeSwatchForCompare(attrCode, displayType, attrInput.swatchValue);

  let [attrRows] = await conn.execute(
    'SELECT id FROM product_attributes WHERE code = ? LIMIT 1',
    [attrCode]
  );

  let attributeId;
  if (attrRows.length === 0) {
    const [ins] = await conn.execute(
      'INSERT INTO product_attributes (code, display_type, is_active) VALUES (?, ?, 1)',
      [attrCode, displayType]
    );
    attributeId = Number(ins.insertId);
    const enName = attrInput.attributeNameEn || attrCode.charAt(0).toUpperCase() + attrCode.slice(1);
    const arName = attrInput.attributeNameAr || enName;
    await conn.execute(
      'INSERT IGNORE INTO product_attribute_translations (attribute_id, language_code, name) VALUES (?, "en", ?), (?, "ar", ?)',
      [attributeId, enName, attributeId, arName]
    );
  } else {
    attributeId = Number(attrRows[0].id);
  }

  const labelEn = String(attrInput.labelEn || attrInput.value || attrInput.valueCode || '').trim();
  const baseValueCode = slugify(attrInput.valueCode || labelEn, 'value');
  let valueCode = baseValueCode;

  let [valRows] = await conn.execute(
    'SELECT id, swatch_value FROM product_attribute_values WHERE attribute_id = ? AND value_code = ? LIMIT 1',
    [attributeId, valueCode]
  );

  // If the same color label exists with a different HEX, derive a deterministic code
  // so editing one product never overwrites another product's color swatch.
  if (valRows.length > 0 && normalizedSwatch) {
    const existingSwatch = normalizeSwatchForCompare(attrCode, displayType, valRows[0].swatch_value);
    if (!existingSwatch) {
      await conn.execute(
        'UPDATE product_attribute_values SET swatch_value = ? WHERE id = ?',
        [normalizedSwatch, valRows[0].id]
      );
    } else if (existingSwatch !== normalizedSwatch && (displayType === 'color' || attrCode === 'color')) {
      const hexSuffix = normalizedSwatch.replace(/[^0-9A-Fa-f]/g, '').toLowerCase();
      valueCode = `${baseValueCode}-${hexSuffix}`.slice(0, 120);
      [valRows] = await conn.execute(
        'SELECT id, swatch_value FROM product_attribute_values WHERE attribute_id = ? AND value_code = ? LIMIT 1',
        [attributeId, valueCode]
      );
    }
  }

  if (valRows.length > 0) {
    const existingId = Number(valRows[0].id);
    if (attrInput.labelAr) {
      await conn.execute(
        `INSERT INTO product_attribute_value_translations (attribute_value_id, language_code, label)
         VALUES (?, 'ar', ?)
         ON DUPLICATE KEY UPDATE label = COALESCE(NULLIF(label, ''), VALUES(label))`,
        [existingId, attrInput.labelAr]
      );
    }
    return existingId;
  }

  const [valIns] = await conn.execute(
    'INSERT INTO product_attribute_values (attribute_id, value_code, swatch_value, sort_order) VALUES (?, ?, ?, ?)',
    [attributeId, valueCode, normalizedSwatch ?? null, attrInput.sortOrder ?? 0]
  );
  const valueId = Number(valIns.insertId);

  const resolvedEn = labelEn || valueCode;
  const resolvedAr = attrInput.labelAr || resolvedEn;
  await conn.execute(
    'INSERT IGNORE INTO product_attribute_value_translations (attribute_value_id, language_code, label) VALUES (?, "en", ?), (?, "ar", ?)',
    [valueId, resolvedEn, valueId, resolvedAr]
  );

  return valueId;
}
