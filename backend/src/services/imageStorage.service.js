import fs from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '../config/env.js';

export const IMAGE_STORAGE_CATEGORIES = Object.freeze([
  'products',
  'categories',
  'branding',
  'banners',
]);
export const IMAGE_CONTENT_TYPES = Object.freeze({
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
});
const IMAGE_CATEGORIES = new Set(IMAGE_STORAGE_CATEGORIES);
const R2_CONFIGURATION_KEYS = [
  'accountId',
  'accessKeyId',
  'secretAccessKey',
  'bucketName',
  'endpoint',
  'publicUrl',
];

export function createImageStorage({
  uploadPath = env.uploadPath,
  r2 = env.r2,
  client,
} = {}) {
  const configuredKeys = R2_CONFIGURATION_KEYS.filter((key) => Boolean(r2?.[key]));
  if (configuredKeys.length > 0 && configuredKeys.length !== R2_CONFIGURATION_KEYS.length) {
    throw new Error('R2 storage requires all six R2 environment variables');
  }

  const r2Enabled = configuredKeys.length === R2_CONFIGURATION_KEYS.length;
  const publicBaseUrl = r2Enabled ? r2.publicUrl.replace(/\/+$/, '') : '';
  const s3Client = r2Enabled
    ? client || new S3Client({
        region: 'auto',
        endpoint: r2.endpoint,
        credentials: {
          accessKeyId: r2.accessKeyId,
          secretAccessKey: r2.secretAccessKey,
        },
      })
    : null;

  async function saveImageFile(category, filename, buffer, contentType) {
    if (!IMAGE_CATEGORIES.has(category)) {
      throw new Error(`Unsupported image category: ${category}`);
    }
    if (!filename || path.basename(filename) !== filename) {
      throw new Error('Image filename must be a single path segment');
    }

    if (s3Client) {
      const key = `${category}/${filename}`;
      await s3Client.send(
        new PutObjectCommand({
          Bucket: r2.bucketName,
          Key: key,
          Body: buffer,
          ContentType: contentType,
          CacheControl: 'public, max-age=31536000, immutable',
        })
      );

      return {
        targetPath: null,
        publicPath: `${publicBaseUrl}/${key.split('/').map(encodeURIComponent).join('/')}`,
      };
    }

    const categoryDirectory = path.resolve(uploadPath, category);
    const targetPath = path.resolve(categoryDirectory, filename);
    if (!targetPath.startsWith(`${categoryDirectory}${path.sep}`)) {
      throw new Error('Image path must remain inside its upload category');
    }
    await fs.mkdir(categoryDirectory, { recursive: true });
    await fs.writeFile(targetPath, buffer, { flag: 'wx' });

    return {
      targetPath,
      publicPath: `/uploads/${category}/${filename}`,
    };
  }

  async function removeImageFile(imagePath, category) {
    if (!imagePath || typeof imagePath !== 'string' || !IMAGE_CATEGORIES.has(category)) {
      return;
    }

    if (s3Client && imagePath.startsWith(`${publicBaseUrl}/`)) {
      const key = imagePath.slice(publicBaseUrl.length + 1);
      if (
        key.startsWith(`${category}/`) &&
        path.posix.basename(key) === key.slice(category.length + 1)
      ) {
        await s3Client.send(new DeleteObjectCommand({ Bucket: r2.bucketName, Key: key }));
      }
      return;
    }

    if (!imagePath.startsWith(`/uploads/${category}/`)) {
      return;
    }
    const filename = path.posix.basename(imagePath);
    const categoryDirectory = path.resolve(uploadPath, category);
    const targetPath = path.resolve(categoryDirectory, filename);
    if (
      path.basename(imagePath) !== filename ||
      !targetPath.startsWith(`${categoryDirectory}${path.sep}`)
    ) {
      return;
    }

    try {
      await fs.unlink(targetPath);
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        throw error;
      }
    }
  }

  function getLegacyImagePublicUrl(category, filename) {
    if (
      !s3Client ||
      !IMAGE_CATEGORIES.has(category) ||
      typeof filename !== 'string' ||
      filename.length === 0 ||
      filename.startsWith('.') ||
      filename.includes('/') ||
      filename.includes('\\') ||
      !IMAGE_CONTENT_TYPES[path.extname(filename).toLowerCase()]
    ) {
      return null;
    }

    try {
      return `${publicBaseUrl}/${encodeURIComponent(category)}/${encodeURIComponent(filename)}`;
    } catch (error) {
      if (error instanceof URIError) {
        return null;
      }
      throw error;
    }
  }

  function resolveLegacyImagePath(imagePath, category) {
    if (typeof imagePath !== 'string') {
      return imagePath ?? null;
    }

    const prefix = `/uploads/${category}/`;
    if (!imagePath.startsWith(prefix)) {
      return imagePath;
    }

    const filename = imagePath.slice(prefix.length);
    return getLegacyImagePublicUrl(category, filename) || imagePath;
  }

  return {
    saveImageFile,
    removeImageFile,
    getLegacyImagePublicUrl,
    resolveLegacyImagePath,
  };
}

export const imageStorage = createImageStorage();
