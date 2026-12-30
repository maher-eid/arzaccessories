import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { withTransaction } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from '../utils/audit.js';

const PRODUCT_UPLOAD_DIR = path.resolve(env.uploadPath, 'products');
const CATEGORY_UPLOAD_DIR = path.resolve(env.uploadPath, 'categories');
const BRANDING_UPLOAD_DIR = path.resolve(env.uploadPath, 'branding');
const BANNER_UPLOAD_DIR = path.resolve(env.uploadPath, 'banners');

/**
 * Inspects actual binary magic bytes to verify the uploaded file is a genuine image.
 * Rejects executables, SVG/HTML scripts, spoofed extensions, and corrupted payloads.
 */
export function detectImageSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }

  // GIF87a or GIF89a
  const header6 = buffer.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return { ext: '.gif', mime: 'image/gif' };
  }

  return null;
}

function isExtensionCompatible(originalname, detectedExt) {
  const ext = path.extname(originalname || '').toLowerCase();
  if (detectedExt === '.jpg') {
    return ext === '.jpg' || ext === '.jpeg';
  }
  return ext === detectedExt;
}

function isMimeCompatible(declaredMime, detectedMime) {
  const normalized = String(declaredMime || '').toLowerCase();
  if (detectedMime === 'image/jpeg') {
    return normalized === 'image/jpeg' || normalized === 'image/jpg';
  }
  return normalized === detectedMime;
}

function formatImageRow(row) {
  return {
    id: Number(row.id),
    productId: Number(row.product_id),
    variantId: row.variant_id ? Number(row.variant_id) : null,
    imagePath: row.image_path,
    altText: row.alt_text || null,
    sortOrder: Number(row.sort_order),
    isMain: Boolean(row.is_primary),
    isSecondary: Boolean(row.is_secondary),
    createdAt: row.created_at,
  };
}

async function safeUnlinkProductImage(imagePath) {
  if (!imagePath || typeof imagePath !== 'string') return;
  if (!imagePath.startsWith('/uploads/products/')) return;
  const filename = path.basename(imagePath);
  const fullPath = path.resolve(PRODUCT_UPLOAD_DIR, filename);
  if (!fullPath.startsWith(PRODUCT_UPLOAD_DIR + path.sep)) {
    return;
  }
  try {
    await fs.unlink(fullPath);
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      throw err;
    }
  }
}

export async function uploadProductImages(
  productId,
  files,
  { variantId = null, altText = null, makeFirstMain = false, adminUserId = null, ipAddress = null } = {}
) {
  if (!files || files.length === 0) {
    throw AppError.validation('At least one image file is required');
  }

  const validatedFiles = [];
  for (const file of files) {
    const detected = detectImageSignature(file.buffer);
    if (!detected) {
      throw AppError.validation('Invalid image content detected; upload rejected', [
        { path: 'images', message: 'File binary content is not a supported image format' },
      ]);
    }
    if (!isMimeCompatible(file.mimetype, detected.mime) || !isExtensionCompatible(file.originalname, detected.ext)) {
      throw AppError.validation('File extension or MIME type does not match actual image content', [
        { path: 'images', message: 'Mismatched image file extension or content type' },
      ]);
    }
    const safeFilename = `${crypto.randomUUID()}${detected.ext}`;
    validatedFiles.push({
      buffer: file.buffer,
      safeFilename,
      publicPath: `/uploads/products/${safeFilename}`,
    });
  }

  await fs.mkdir(PRODUCT_UPLOAD_DIR, { recursive: true });
  const writtenPaths = [];

  try {
    for (const file of validatedFiles) {
      const targetPath = path.resolve(PRODUCT_UPLOAD_DIR, file.safeFilename);
      await fs.writeFile(targetPath, file.buffer, { flag: 'wx' });
      writtenPaths.push(targetPath);
    }

    return await withTransaction(async (conn) => {
      const [prodRows] = await conn.execute(
        'SELECT id FROM products WHERE id = ? AND deleted_at IS NULL LIMIT 1 FOR UPDATE',
        [productId]
      );
      if (prodRows.length === 0) {
        throw AppError.notFound('Product not found', 'PRODUCT_NOT_FOUND');
      }

      if (variantId !== null && variantId !== undefined) {
        const [varRows] = await conn.execute(
          'SELECT id FROM product_variants WHERE id = ? AND product_id = ? LIMIT 1',
          [variantId, productId]
        );
        if (varRows.length === 0) {
          throw AppError.badRequest(
            'Variant does not belong to the specified product',
            null,
            'INVALID_VARIANT'
          );
        }
      }

      const [existingStats] = await conn.execute(
        'SELECT COALESCE(MAX(sort_order), -1) AS max_order, SUM(CASE WHEN is_primary = 1 THEN 1 ELSE 0 END) AS main_count FROM product_images WHERE product_id = ?',
        [productId]
      );
      let nextOrder = Number(existingStats[0].max_order) + 1;
      const hasMain = Number(existingStats[0].main_count || 0) > 0;

      if (makeFirstMain && hasMain) {
        await conn.execute('UPDATE product_images SET is_primary = 0 WHERE product_id = ?', [
          productId,
        ]);
      }

      const insertedIds = [];
      for (let i = 0; i < validatedFiles.length; i += 1) {
        const isMain = (makeFirstMain && i === 0) || (!hasMain && i === 0) ? 1 : 0;
        const [ins] = await conn.execute(
          `INSERT INTO product_images (product_id, variant_id, image_path, alt_text, sort_order, is_primary)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            productId,
            variantId ?? null,
            validatedFiles[i].publicPath,
            altText ?? null,
            nextOrder,
            isMain,
          ]
        );
        insertedIds.push(Number(ins.insertId));
        nextOrder += 1;
      }

      await recordAuditLog(conn, {
        adminUserId,
        action: 'product_image.upload',
        entityType: 'products',
        entityId: productId,
        details: { uploadedCount: insertedIds.length, imageIds: insertedIds },
        ipAddress,
      });

      const [rows] = await conn.execute(
        'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC, id ASC',
        [productId]
      );
      return rows.map(formatImageRow);
    });
  } catch (error) {
    await Promise.all(writtenPaths.map((p) => fs.unlink(p).catch(() => {})));
    throw error;
  }
}

export async function setMainProductImage(
  productId,
  imageId,
  { adminUserId = null, ipAddress = null } = {}
) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT id, is_secondary FROM product_images WHERE id = ? AND product_id = ? LIMIT 1 FOR UPDATE',
      [imageId, productId]
    );
    if (rows.length === 0) {
      throw AppError.notFound('Product image not found', 'IMAGE_NOT_FOUND');
    }
    if (rows[0].is_secondary) {
      throw AppError.conflict(
        'An image cannot be both the primary and secondary product image',
        'PRODUCT_IMAGE_ROLE_CONFLICT'
      );
    }

    await conn.execute('UPDATE product_images SET is_primary = 0 WHERE product_id = ?', [productId]);
    await conn.execute('UPDATE product_images SET is_primary = 1 WHERE id = ? AND product_id = ?', [
      imageId,
      productId,
    ]);

    await recordAuditLog(conn, {
      adminUserId,
      action: 'product_image.set_main',
      entityType: 'products',
      entityId: productId,
      details: { imageId },
      ipAddress,
    });

    const [updated] = await conn.execute(
      'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC, id ASC',
      [productId]
    );
    return updated.map(formatImageRow);
  });
}

export async function setSecondaryProductImage(
  productId,
  imageId,
  { adminUserId = null, ipAddress = null } = {}
) {
  return withTransaction(async (conn) => {
    const [images] = await conn.execute(
      'SELECT id, is_primary FROM product_images WHERE product_id = ? FOR UPDATE',
      [productId]
    );
    if (imageId !== null && !images.some((image) => Number(image.id) === Number(imageId))) {
      throw AppError.notFound('Product image not found', 'IMAGE_NOT_FOUND');
    }
    if (imageId !== null && images.find((image) => Number(image.id) === Number(imageId))?.is_primary) {
      throw AppError.conflict(
        'An image cannot be both the primary and secondary product image',
        'PRODUCT_IMAGE_ROLE_CONFLICT'
      );
    }

    await conn.execute('UPDATE product_images SET is_secondary = 0 WHERE product_id = ?', [productId]);
    if (imageId !== null) {
      await conn.execute(
        'UPDATE product_images SET is_secondary = 1 WHERE id = ? AND product_id = ?',
        [imageId, productId]
      );
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: imageId === null ? 'product_image.remove_secondary' : 'product_image.set_secondary',
      entityType: 'products',
      entityId: productId,
      details: { imageId },
      ipAddress,
    });

    const [updated] = await conn.execute(
      'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC, id ASC',
      [productId]
    );
    return updated.map(formatImageRow);
  });
}

export async function reorderProductImages(
  productId,
  orderedImageIds,
  { adminUserId = null, ipAddress = null } = {}
) {
  return withTransaction(async (conn) => {
    const [existing] = await conn.execute(
      'SELECT id FROM product_images WHERE product_id = ? FOR UPDATE',
      [productId]
    );
    if (existing.length === 0) {
      throw AppError.notFound('No images found for this product', 'IMAGE_NOT_FOUND');
    }

    const validIds = new Set(existing.map((r) => Number(r.id)));
    for (const imgId of orderedImageIds) {
      if (!validIds.has(Number(imgId))) {
        throw AppError.badRequest(
          `Image ID ${imgId} does not belong to product ${productId}`,
          null,
          'INVALID_IMAGE_ID'
        );
      }
    }

    for (let idx = 0; idx < orderedImageIds.length; idx += 1) {
      await conn.execute(
        'UPDATE product_images SET sort_order = ? WHERE id = ? AND product_id = ?',
        [idx, orderedImageIds[idx], productId]
      );
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: 'product_image.reorder',
      entityType: 'products',
      entityId: productId,
      details: { orderedImageIds },
      ipAddress,
    });

    const [updated] = await conn.execute(
      'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC, id ASC',
      [productId]
    );
    return updated.map(formatImageRow);
  });
}

export async function deleteProductImage(
  productId,
  imageId,
  { adminUserId = null, ipAddress = null } = {}
) {
  let pathToDelete = null;

  const images = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT * FROM product_images WHERE id = ? AND product_id = ? LIMIT 1 FOR UPDATE',
      [imageId, productId]
    );
    if (rows.length === 0) {
      throw AppError.notFound('Product image not found', 'IMAGE_NOT_FOUND');
    }

    const target = rows[0];
    pathToDelete = target.image_path;

    await conn.execute('DELETE FROM product_images WHERE id = ? AND product_id = ?', [
      imageId,
      productId,
    ]);

    if (target.is_primary) {
      const [remaining] = await conn.execute(
        'SELECT id, is_secondary FROM product_images WHERE product_id = ? ORDER BY is_secondary ASC, sort_order ASC, id ASC LIMIT 1',
        [productId]
      );
      if (remaining.length > 0) {
        if (remaining[0].is_secondary) {
          await conn.execute('UPDATE product_images SET is_secondary = 0 WHERE id = ?', [remaining[0].id]);
        }
        await conn.execute('UPDATE product_images SET is_primary = 1 WHERE id = ?', [
          remaining[0].id,
        ]);
      }
    }

    await recordAuditLog(conn, {
      adminUserId,
      action: 'product_image.delete',
      entityType: 'products',
      entityId: productId,
      details: { imageId },
      ipAddress,
    });

    const [updated] = await conn.execute(
      'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC, id ASC',
      [productId]
    );
    return updated.map(formatImageRow);
  });

  await safeUnlinkProductImage(pathToDelete);
  return images;
}

export async function safeUnlinkCategoryImage(imagePath) {
  if (!imagePath || typeof imagePath !== 'string') return;
  if (!imagePath.startsWith('/uploads/categories/')) return;
  const filename = path.basename(imagePath);
  const fullPath = path.resolve(CATEGORY_UPLOAD_DIR, filename);
  if (!fullPath.startsWith(CATEGORY_UPLOAD_DIR + path.sep)) {
    return;
  }
  try {
    await fs.unlink(fullPath);
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      throw err;
    }
  }
}

export async function validateAndSaveCategoryImageFile(file) {
  if (!file || !file.buffer) {
    throw AppError.validation('An image file is required', [
      { path: 'image', message: 'Please select an image file to upload' },
    ]);
  }
  const detected = detectImageSignature(file.buffer);
  if (!detected) {
    throw AppError.validation('Invalid image content detected; upload rejected', [
      { path: 'image', message: 'File binary content is not a supported image format' },
    ]);
  }
  if (!isMimeCompatible(file.mimetype, detected.mime) || !isExtensionCompatible(file.originalname, detected.ext)) {
    throw AppError.validation('File extension or MIME type does not match actual image content', [
      { path: 'image', message: 'Mismatched image file extension or content type' },
    ]);
  }

  const safeFilename = `${crypto.randomUUID()}${detected.ext}`;
  await fs.mkdir(CATEGORY_UPLOAD_DIR, { recursive: true });
  const targetPath = path.resolve(CATEGORY_UPLOAD_DIR, safeFilename);
  await fs.writeFile(targetPath, file.buffer, { flag: 'wx' });

  return {
    targetPath,
    publicPath: `/uploads/categories/${safeFilename}`,
  };
}

export async function validateAndSaveBrandingImageFile(file) {
  if (!file || !file.buffer) {
    throw AppError.validation('An image file is required', [
      { path: 'image', message: 'Please select an image file to upload' },
    ]);
  }
  const detected = detectImageSignature(file.buffer);
  if (!detected) {
    throw AppError.validation('Invalid image content detected; upload rejected', [
      { path: 'image', message: 'File binary content is not a supported image format' },
    ]);
  }
  if (!isMimeCompatible(file.mimetype, detected.mime) || !isExtensionCompatible(file.originalname, detected.ext)) {
    throw AppError.validation('File extension or MIME type does not match actual image content', [
      { path: 'image', message: 'Mismatched image file extension or content type' },
    ]);
  }

  const safeFilename = `${crypto.randomUUID()}${detected.ext}`;
  await fs.mkdir(BRANDING_UPLOAD_DIR, { recursive: true });
  const targetPath = path.resolve(BRANDING_UPLOAD_DIR, safeFilename);
  await fs.writeFile(targetPath, file.buffer, { flag: 'wx' });

  return {
    targetPath,
    publicPath: `/uploads/branding/${safeFilename}`,
  };
}

export async function safeUnlinkBrandingImage(imagePath) {
  if (!imagePath || typeof imagePath !== 'string') return;
  if (!imagePath.startsWith('/uploads/branding/')) return;
  const filename = path.basename(imagePath);
  const fullPath = path.resolve(BRANDING_UPLOAD_DIR, filename);
  if (!fullPath.startsWith(BRANDING_UPLOAD_DIR + path.sep)) return;
  try {
    await fs.unlink(fullPath);
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
}

export async function validateAndSaveBannerImageFile(file) {
  if (!file || !file.buffer) {
    throw AppError.validation('A banner image is required', [
      { path: 'image', message: 'Please select an image file to upload' },
    ]);
  }
  const detected = detectImageSignature(file.buffer);
  if (
    !detected ||
    !isMimeCompatible(file.mimetype, detected.mime) ||
    !isExtensionCompatible(file.originalname, detected.ext)
  ) {
    throw AppError.validation('Banner image content does not match its file type', [
      { path: 'image', message: 'Upload a valid JPEG, PNG, WebP, or GIF image' },
    ]);
  }

  const safeFilename = `${crypto.randomUUID()}${detected.ext}`;
  await fs.mkdir(BANNER_UPLOAD_DIR, { recursive: true });
  const targetPath = path.resolve(BANNER_UPLOAD_DIR, safeFilename);
  await fs.writeFile(targetPath, file.buffer, { flag: 'wx' });
  return { targetPath, publicPath: `/uploads/banners/${safeFilename}` };
}

export async function safeUnlinkBannerImage(imagePath) {
  if (!imagePath || typeof imagePath !== 'string' || !imagePath.startsWith('/uploads/banners/')) return;
  const filename = path.basename(imagePath);
  const fullPath = path.resolve(BANNER_UPLOAD_DIR, filename);
  if (!fullPath.startsWith(BANNER_UPLOAD_DIR + path.sep)) return;
  try {
    await fs.unlink(fullPath);
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
}
