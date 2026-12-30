import fs from 'node:fs/promises';
import { withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from '../utils/audit.js';
import {
  safeUnlinkBrandingImage,
  validateAndSaveBrandingImageFile,
} from './image.service.js';

function getLogoSettingKey(variant) {
  if (variant !== 'desktop' && variant !== 'mobile') {
    throw AppError.validation('Logo variant must be desktop or mobile');
  }
  return `branding_logo_${variant}_path`;
}

export async function uploadStoreLogo(variant, file, { adminUserId, ipAddress } = {}) {
  const settingKey = getLogoSettingKey(variant);
  const storedFile = await validateAndSaveBrandingImageFile(file);
  let previousPath;

  try {
    previousPath = await withTransaction(async (conn) => {
      const [rows] = await conn.execute(
        'SELECT setting_value FROM store_settings WHERE setting_key = ? LIMIT 1 FOR UPDATE',
        [settingKey]
      );
      if (rows.length === 0) {
        throw new AppError('Branding settings are missing. Run the database migrations first.');
      }

      await conn.execute(
        'UPDATE store_settings SET setting_value = ? WHERE setting_key = ?',
        [storedFile.publicPath, settingKey]
      );
      await recordAuditLog(conn, {
        adminUserId,
        action: 'branding.logo.upload',
        entityType: 'store_settings',
        details: { variant, settingKey },
        ipAddress,
      });
      return rows[0].setting_value;
    });

  } catch (error) {
    await fs.unlink(storedFile.targetPath).catch(() => {});
    throw error;
  }

  if (previousPath && previousPath !== storedFile.publicPath) {
    await safeUnlinkBrandingImage(previousPath);
  }
  return { variant, imagePath: storedFile.publicPath };
}

export async function removeStoreLogo(variant, { adminUserId, ipAddress } = {}) {
  const settingKey = getLogoSettingKey(variant);
  const previousPath = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT setting_value FROM store_settings WHERE setting_key = ? LIMIT 1 FOR UPDATE',
      [settingKey]
    );
    if (rows.length === 0) {
      throw new AppError('Branding settings are missing. Run the database migrations first.');
    }

    await conn.execute(
      'UPDATE store_settings SET setting_value = ? WHERE setting_key = ?',
      ['', settingKey]
    );
    await recordAuditLog(conn, {
      adminUserId,
      action: 'branding.logo.remove',
      entityType: 'store_settings',
      details: { variant, settingKey },
      ipAddress,
    });
    return rows[0].setting_value;
  });

  await safeUnlinkBrandingImage(previousPath);
  return { variant, imagePath: '' };
}
