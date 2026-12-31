import { execute, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from '../utils/audit.js';
import { imageStorage } from './imageStorage.service.js';

function parseSettingValue(rawValue, valueType) {
  if (rawValue === null || rawValue === undefined) {
    return null;
  }
  switch (valueType) {
    case 'number': {
      const parsed = Number(rawValue);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    case 'boolean':
      return rawValue === 'true' || rawValue === '1' || rawValue === true;
    case 'json':
      try {
        return JSON.parse(rawValue);
      } catch {
        return rawValue;
      }
    default:
      return String(rawValue);
  }
}

function serializeSettingValue(value, valueType) {
  if (value === null || value === undefined) {
    return null;
  }
  switch (valueType) {
    case 'number': {
      const num = Number(value);
      if (!Number.isFinite(num)) {
        throw AppError.validation('Numeric store setting received a non-numeric value');
      }
      return String(num);
    }
    case 'boolean':
      if (typeof value === 'boolean') return value ? 'true' : 'false';
      if (value === 'true' || value === '1' || value === 1) return 'true';
      if (value === 'false' || value === '0' || value === 0) return 'false';
      throw AppError.validation('Boolean store setting must be true or false');
    case 'json':
      return typeof value === 'string' ? value : JSON.stringify(value);
    default:
      return String(value);
  }
}

/**
 * Fetches store settings as a parsed key-value map.
 */
export async function getSettingsMap({ publicOnly = false, executor = null } = {}) {
  const sql = publicOnly
    ? 'SELECT setting_key, setting_value, value_type FROM store_settings WHERE is_public = 1'
    : 'SELECT setting_key, setting_value, value_type, is_public, updated_at FROM store_settings';

  let rows;
  if (executor) {
    [rows] = await executor.execute(sql);
  } else {
    rows = await execute(sql);
  }

  const settings = {};
  for (const row of rows) {
    settings[row.setting_key] = parseSettingValue(row.setting_value, row.value_type);
  }
  return settings;
}

export async function getPublicSettings() {
  const settings = await getSettingsMap({ publicOnly: true });

  for (const key of ['branding_logo_desktop_path', 'branding_logo_mobile_path']) {
    if (Object.hasOwn(settings, key)) {
      settings[key] = imageStorage.resolveLegacyImagePath(settings[key], 'branding');
    }
  }

  return settings;
}

export async function getAllSettingsDetailed() {
  const rows = await execute(
    'SELECT id, setting_key, setting_value, value_type, is_public, updated_at FROM store_settings ORDER BY id ASC'
  );
  return rows.map((row) => ({
    key: row.setting_key,
    value: parseSettingValue(row.setting_value, row.value_type),
    valueType: row.value_type,
    isPublic: Boolean(row.is_public),
    updatedAt: row.updated_at,
  }));
}

export async function updateSettings(entries, { adminUserId = null, ipAddress = null } = {}) {
  if (!entries || typeof entries !== 'object' || Object.keys(entries).length === 0) {
    throw AppError.validation('At least one setting key must be provided');
  }

  return withTransaction(async (conn) => {
    const [existingRows] = await conn.execute(
      'SELECT setting_key, value_type, is_public FROM store_settings'
    );
    const existingMap = new Map(existingRows.map((row) => [row.setting_key, row]));

    const updatedKeys = [];
    for (const [key, rawInput] of Object.entries(entries)) {
      const existing = existingMap.get(key);
      if (existing) {
        const serialized = serializeSettingValue(rawInput, existing.value_type);
        await conn.execute(
          'UPDATE store_settings SET setting_value = ? WHERE setting_key = ?',
          [serialized, key]
        );
        updatedKeys.push(key);
      } else if (rawInput && typeof rawInput === 'object' && 'value' in rawInput) {
        const valueType = rawInput.valueType || 'string';
        const isPublic = rawInput.isPublic ? 1 : 0;
        const serialized = serializeSettingValue(rawInput.value, valueType);
        await conn.execute(
          'INSERT INTO store_settings (setting_key, setting_value, value_type, is_public) VALUES (?, ?, ?, ?)',
          [key, serialized, valueType, isPublic]
        );
        updatedKeys.push(key);
      } else {
        throw AppError.badRequest(`Unknown store setting key: ${key}`, null, 'UNKNOWN_SETTING');
      }
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: 'settings.update',
      entityType: 'store_settings',
      details: { updatedKeys },
      ipAddress,
    });

    const [refreshed] = await conn.execute(
      'SELECT setting_key, setting_value, value_type, is_public, updated_at FROM store_settings ORDER BY id ASC'
    );
    return refreshed.map((row) => ({
      key: row.setting_key,
      value: parseSettingValue(row.setting_value, row.value_type),
      valueType: row.value_type,
      isPublic: Boolean(row.is_public),
      updatedAt: row.updated_at,
    }));
  });
}
