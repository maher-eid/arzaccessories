import { execute, withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from '../utils/audit.js';
import { imageStorage } from './imageStorage.service.js';
import {
  safeUnlinkBannerImage,
  validateAndSaveBannerImageFile,
} from './image.service.js';
function formatBanner(row) {
  return {
    id: Number(row.id),
    title: row.title,
    subtitle: row.subtitle,
    imagePath: imageStorage.resolveLegacyImagePath(row.image_path, 'banners'),
    mobileImagePath: imageStorage.resolveLegacyImagePath(row.mobile_image_path, 'banners'),
    buttonText: row.button_text,
    buttonUrl: row.button_url,
    sortOrder: Number(row.sort_order),
  };
}

function formatAdminBanner(row) {
  return {
    ...formatBanner(row),
    isActive: Boolean(row.is_active),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    createdAt: row.created_at,
  };
}

export async function listStorefrontBanners() {
  const rows = await execute(
    `SELECT id, title, subtitle, image_path, mobile_image_path, button_text, button_url, sort_order
     FROM banners
     WHERE is_active = 1
       AND (starts_at IS NULL OR starts_at <= CURRENT_TIMESTAMP)
       AND (ends_at IS NULL OR ends_at > CURRENT_TIMESTAMP)
     ORDER BY sort_order ASC, id ASC`
  );
  return rows.map(formatBanner);
}

export async function listAdminBanners() {
  const rows = await execute(
    `SELECT id, title, subtitle, image_path, mobile_image_path, button_text, button_url,
            sort_order, starts_at, ends_at, is_active, created_at
     FROM banners
     ORDER BY sort_order ASC, id ASC`
  );
  return rows.map(formatAdminBanner);
}

export async function createBanner(input, file, { adminUserId, ipAddress } = {}) {
  const storedImage = await validateAndSaveBannerImageFile(file);
  try {
    return await withTransaction(async (conn) => {
      const [bannerRows] = await conn.execute('SELECT id FROM banners ORDER BY id ASC FOR UPDATE');
      if (bannerRows.length >= 4) {
        throw AppError.conflict('A maximum of four homepage banners is supported', 'BANNER_LIMIT_REACHED');
      }
      const [orderRows] = await conn.execute(
        'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM banners'
      );
      const [result] = await conn.execute(
        `INSERT INTO banners
          (title, subtitle, image_path, button_text, button_url, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          input.title || null,
          input.subtitle || null,
          storedImage.publicPath,
          input.buttonText || null,
          input.buttonUrl || null,
          Number(orderRows[0].max_order) + 1,
          input.isActive === false ? 0 : 1,
        ]
      );
      await recordAuditLog(conn, {
        adminUserId,
        action: 'banner.create',
        entityType: 'banners',
        entityId: Number(result.insertId),
        details: { imagePath: storedImage.publicPath },
        ipAddress,
      });
      const [rows] = await conn.execute('SELECT * FROM banners WHERE id = ? LIMIT 1', [
        result.insertId,
      ]);
      return formatAdminBanner(rows[0]);
    });
  } catch (error) {
    await safeUnlinkBannerImage(storedImage.publicPath);
    throw error;
  }
}

export async function updateBanner(id, input, file, { adminUserId, ipAddress } = {}) {
  const storedImage = file ? await validateAndSaveBannerImageFile(file) : null;
  let previousImagePath;
  let updated;
  try {
    updated = await withTransaction(async (conn) => {
      const [existingRows] = await conn.execute(
        'SELECT * FROM banners WHERE id = ? LIMIT 1 FOR UPDATE',
        [id]
      );
      if (existingRows.length === 0) throw AppError.notFound('Banner not found', 'BANNER_NOT_FOUND');
      const existing = existingRows[0];
      previousImagePath = existing.image_path;
      await conn.execute(
        `UPDATE banners
         SET title = ?, subtitle = ?, image_path = ?, button_text = ?, button_url = ?,
             is_active = ?, sort_order = ?
         WHERE id = ?`,
        [
          input.title === undefined ? existing.title : input.title,
          input.subtitle === undefined ? existing.subtitle : input.subtitle,
          storedImage?.publicPath || existing.image_path,
          input.buttonText === undefined ? existing.button_text : input.buttonText,
          input.buttonUrl === undefined ? existing.button_url : input.buttonUrl,
          input.isActive === undefined ? existing.is_active : Number(input.isActive),
          input.sortOrder === undefined ? existing.sort_order : input.sortOrder,
          id,
        ]
      );
      await recordAuditLog(conn, {
        adminUserId,
        action: 'banner.update',
        entityType: 'banners',
        entityId: id,
        details: { imageReplaced: Boolean(storedImage) },
        ipAddress,
      });
      const [rows] = await conn.execute('SELECT * FROM banners WHERE id = ? LIMIT 1', [id]);
      return formatAdminBanner(rows[0]);
    });
  } catch (error) {
    if (storedImage) await safeUnlinkBannerImage(storedImage.publicPath);
    throw error;
  }

  if (storedImage && previousImagePath !== storedImage.publicPath) {
    await safeUnlinkBannerImage(previousImagePath);
  }
  return updated;
}

export async function reorderBanners(orderedIds, { adminUserId, ipAddress } = {}) {
  return withTransaction(async (conn) => {
    const [existingRows] = await conn.execute('SELECT id FROM banners ORDER BY id ASC FOR UPDATE');
    const expectedIds = existingRows.map((row) => Number(row.id)).sort((a, b) => a - b);
    const receivedIds = orderedIds.map(Number).sort((a, b) => a - b);
    if (
      receivedIds.length !== expectedIds.length ||
      receivedIds.some((id, index) => id !== expectedIds[index])
    ) {
      throw AppError.validation('Reorder must include every banner exactly once');
    }
    for (let sortOrder = 0; sortOrder < orderedIds.length; sortOrder += 1) {
      await conn.execute('UPDATE banners SET sort_order = ? WHERE id = ?', [
        sortOrder,
        Number(orderedIds[sortOrder]),
      ]);
    }
    await recordAuditLog(conn, {
      adminUserId,
      action: 'banner.reorder',
      entityType: 'banners',
      details: { orderedIds },
      ipAddress,
    });
    return true;
  });
}

export async function deleteBanner(id, { adminUserId, ipAddress } = {}) {
  const imagePath = await withTransaction(async (conn) => {
    const [rows] = await conn.execute('SELECT image_path FROM banners WHERE id = ? LIMIT 1 FOR UPDATE', [
      id,
    ]);
    if (rows.length === 0) throw AppError.notFound('Banner not found', 'BANNER_NOT_FOUND');
    await conn.execute('DELETE FROM banners WHERE id = ?', [id]);
    await recordAuditLog(conn, {
      adminUserId,
      action: 'banner.delete',
      entityType: 'banners',
      entityId: id,
      details: null,
      ipAddress,
    });
    return rows[0].image_path;
  });
  await safeUnlinkBannerImage(imagePath);
  return true;
}
