import { execute, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from '../utils/audit.js';
import { getSettingsMap } from './settings.service.js';

function formatArea(row) {
  return {
    id: Number(row.id),
    areaKey: row.area_key,
    areaName: row.area_name,
    cityName: row.city_name || '',
    shippingFee: row.shipping_fee === null ? null : Number(row.shipping_fee),
    isActive: Boolean(row.is_active),
    sortOrder: Number(row.sort_order),
  };
}

function normalizeLocation(value) {
  return String(value || '').trim().toLocaleLowerCase('en');
}

export async function getPublicShippingOptions() {
  const [settings, areas] = await Promise.all([
    execute('SELECT default_fee FROM shipping_settings WHERE id = 1 LIMIT 1'),
    execute(
      `SELECT id, area_key, area_name, city_name, shipping_fee, is_active, sort_order
       FROM delivery_areas WHERE is_active = 1 ORDER BY sort_order ASC, area_name ASC`
    ),
  ]);
  if (settings.length === 0) throw new Error('Shipping settings have not been initialized.');
  return {
    defaultFee: Number(settings[0].default_fee),
    areas: areas.map(formatArea),
  };
}

export async function getAdminShippingConfig() {
  const [settings, areas] = await Promise.all([
    execute('SELECT default_fee FROM shipping_settings WHERE id = 1 LIMIT 1'),
    execute(
      `SELECT id, area_key, area_name, city_name, shipping_fee, is_active, sort_order
       FROM delivery_areas ORDER BY sort_order ASC, area_name ASC`
    ),
  ]);
  if (settings.length === 0) throw new Error('Shipping settings have not been initialized.');
  return { defaultFee: Number(settings[0].default_fee), areas: areas.map(formatArea) };
}

export async function calculateShippingFee(
  executor,
  { shippingCity, shippingArea }
) {
  const [settingRows] = await executor.execute(
    'SELECT default_fee FROM shipping_settings WHERE id = 1 LIMIT 1'
  );
  if (settingRows.length === 0) throw new Error('Shipping settings have not been initialized.');
  const defaultFee = Number(settingRows[0].default_fee);
  const [areaRows] = await executor.execute(
    `SELECT id, area_key, area_name, city_name, shipping_fee, is_active
     FROM delivery_areas`
  );
  const normalizedArea = normalizeLocation(shippingArea);
  const normalizedCity = normalizeLocation(shippingCity);
  const selectedArea = normalizedArea
    ? areaRows.find((row) =>
        [row.area_name, row.area_key].some((value) => normalizeLocation(value) === normalizedArea)
      )
    : null;

  if (selectedArea && !selectedArea.is_active) {
    throw AppError.badRequest(
      'Delivery is not available in the selected area',
      null,
      'DELIVERY_AREA_UNAVAILABLE'
    );
  }

  const cityMatches = !selectedArea && normalizedCity
    ? areaRows.filter((row) => normalizeLocation(row.city_name) === normalizedCity)
    : [];
  const resolvedArea = selectedArea || (cityMatches.length === 1 ? cityMatches[0] : null);
  if (resolvedArea && !resolvedArea.is_active) {
    throw AppError.badRequest(
      'Delivery is not available in the selected city',
      null,
      'DELIVERY_AREA_UNAVAILABLE'
    );
  }

  return {
    shippingFee:
      resolvedArea && resolvedArea.shipping_fee !== null
        ? Number(resolvedArea.shipping_fee)
        : defaultFee,
    matchedArea: resolvedArea ? formatArea(resolvedArea) : null,
  };
}

export async function quoteShippingFee(location) {
  return withTransaction(async (conn) => {
    const quote = await calculateShippingFee(conn, location);
    const settings = await getSettingsMap({ publicOnly: false, executor: conn });
    const threshold = Number(settings.free_shipping_threshold ?? 0);
    return {
      ...quote,
      shippingFee: threshold > 0 && location.subtotal >= threshold ? 0 : quote.shippingFee,
    };
  });
}

export async function updateDefaultShippingFee(defaultFee, { adminUserId, ipAddress } = {}) {
  await withTransaction(async (conn) => {
    await conn.execute('UPDATE shipping_settings SET default_fee = ? WHERE id = 1', [defaultFee]);
    await recordAuditLog(conn, {
      adminUserId,
      action: 'shipping.default_fee.update',
      entityType: 'shipping_settings',
      entityId: 1,
      details: { defaultFee },
      ipAddress,
    });
  });
  return getAdminShippingConfig();
}

function createAreaKey(areaName) {
  return areaName.trim().toLocaleLowerCase('en').replace(/\s+/g, '-');
}

export async function createDeliveryArea(input, { adminUserId, ipAddress } = {}) {
  const areaKey = createAreaKey(input.areaName);
  try {
    await withTransaction(async (conn) => {
      const [orderRows] = await conn.execute(
        'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM delivery_areas FOR UPDATE'
      );
      const [result] = await conn.execute(
        `INSERT INTO delivery_areas (area_key, area_name, city_name, shipping_fee, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          areaKey,
          input.areaName,
          input.cityName || null,
          input.shippingFee,
          input.isActive === false ? 0 : 1,
          Number(orderRows[0].max_order) + 1,
        ]
      );
      await recordAuditLog(conn, {
        adminUserId,
        action: 'shipping.area.create',
        entityType: 'delivery_areas',
        entityId: Number(result.insertId),
        details: { areaName: input.areaName },
        ipAddress,
      });
    });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      throw AppError.conflict('A delivery area with this name already exists', 'DELIVERY_AREA_EXISTS');
    }
    throw error;
  }
  return getAdminShippingConfig();
}

export async function updateDeliveryArea(id, input, { adminUserId, ipAddress } = {}) {
  try {
    await withTransaction(async (conn) => {
      const [rows] = await conn.execute('SELECT * FROM delivery_areas WHERE id = ? LIMIT 1 FOR UPDATE', [id]);
      if (rows.length === 0) throw AppError.notFound('Delivery area not found', 'DELIVERY_AREA_NOT_FOUND');
      const current = rows[0];
      const nextName = input.areaName ?? current.area_name;
      const nextKey = input.areaName ? createAreaKey(nextName) : current.area_key;
      await conn.execute(
        `UPDATE delivery_areas
         SET area_key = ?, area_name = ?, city_name = ?, shipping_fee = ?, is_active = ?
         WHERE id = ?`,
        [
          nextKey,
          nextName,
          input.cityName === undefined ? current.city_name : input.cityName || null,
          input.shippingFee === undefined ? current.shipping_fee : input.shippingFee,
          input.isActive === undefined ? current.is_active : Number(input.isActive),
          id,
        ]
      );
      await recordAuditLog(conn, {
        adminUserId,
        action: 'shipping.area.update',
        entityType: 'delivery_areas',
        entityId: id,
        details: { areaName: nextName, shippingFee: input.shippingFee },
        ipAddress,
      });
    });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      throw AppError.conflict('A delivery area with this name already exists', 'DELIVERY_AREA_EXISTS');
    }
    throw error;
  }
  return getAdminShippingConfig();
}

export async function deleteDeliveryArea(id, { adminUserId, ipAddress } = {}) {
  await withTransaction(async (conn) => {
    const [rows] = await conn.execute('SELECT area_name FROM delivery_areas WHERE id = ? LIMIT 1 FOR UPDATE', [
      id,
    ]);
    if (rows.length === 0) throw AppError.notFound('Delivery area not found', 'DELIVERY_AREA_NOT_FOUND');
    await conn.execute('DELETE FROM delivery_areas WHERE id = ?', [id]);
    await recordAuditLog(conn, {
      adminUserId,
      action: 'shipping.area.delete',
      entityType: 'delivery_areas',
      entityId: id,
      details: { areaName: rows[0].area_name },
      ipAddress,
    });
  });
  return getAdminShippingConfig();
}
