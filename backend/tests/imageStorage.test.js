import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { createImageStorage } from '../src/services/imageStorage.service.js';

const categories = ['products', 'categories', 'branding', 'banners'];
const r2 = {
  accountId: 'account-id',
  accessKeyId: 'access-key',
  secretAccessKey: 'secret-key',
  bucketName: 'arz-product-images',
  endpoint: 'https://account-id.r2.cloudflarestorage.com',
  publicUrl: 'https://images.example.com/',
};
const temporaryDirectories = [];

async function createUploadDirectory() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'arz-image-storage-'));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) =>
    fs.rm(directory, { recursive: true, force: true })
  ));
});

describe('image storage', () => {
  it('uploads all supported image categories to R2 and returns public URLs', async () => {
    const client = { send: vi.fn(async () => ({})) };
    const storage = createImageStorage({
      uploadPath: await createUploadDirectory(),
      r2,
      client,
    });
    const buffer = Buffer.from('image bytes');

    for (const category of categories) {
      const filename = `${category}.png`;
      const saved = await storage.saveImageFile(category, filename, buffer, 'image/png');

      expect(saved).toEqual({
        targetPath: null,
        publicPath: `https://images.example.com/${category}/${filename}`,
      });
    }

    expect(client.send).toHaveBeenCalledTimes(categories.length);
    for (const [index, category] of categories.entries()) {
      const command = client.send.mock.calls[index][0];
      expect(command).toBeInstanceOf(PutObjectCommand);
      expect(command.input).toMatchObject({
        Bucket: 'arz-product-images',
        Key: `${category}/${category}.png`,
        Body: buffer,
        ContentType: 'image/png',
      });
    }
  });

  it('writes to local category directories and returns /uploads URLs without R2 settings', async () => {
    const uploadPath = await createUploadDirectory();
    const storage = createImageStorage({ uploadPath, r2: {} });
    const buffer = Buffer.from('local image bytes');

    for (const category of categories) {
      const filename = `${category}.png`;
      const saved = await storage.saveImageFile(category, filename, buffer, 'image/png');

      expect(saved.publicPath).toBe(`/uploads/${category}/${filename}`);
      await expect(fs.readFile(path.resolve(uploadPath, category, filename))).resolves.toEqual(buffer);
    }
  });

  it('rejects partial R2 configuration instead of silently using local storage', () => {
    expect(() => createImageStorage({ r2: { bucketName: 'arz-product-images' } })).toThrow(
      'R2 storage requires all six R2 environment variables'
    );
  });

  it('creates encoded public URLs only for supported legacy image keys', () => {
    const storage = createImageStorage({ r2, client: { send: vi.fn() } });

    expect(storage.getLegacyImagePublicUrl('products', 'legacy image#1.png')).toBe(
      'https://images.example.com/products/legacy%20image%231.png'
    );
    expect(storage.getLegacyImagePublicUrl('unknown', 'image.png')).toBeNull();
    expect(storage.getLegacyImagePublicUrl('products', '../image.png')).toBeNull();
    expect(storage.getLegacyImagePublicUrl('products', 'folder\\image.png')).toBeNull();
    expect(storage.getLegacyImagePublicUrl('products', 'image.svg')).toBeNull();
    expect(createImageStorage({ r2: {} }).getLegacyImagePublicUrl('products', 'image.png')).toBeNull();
  });

  it('resolves legacy paths for every image category and preserves other values', () => {
    const storage = createImageStorage({ r2, client: { send: vi.fn() } });

    for (const category of categories) {
      expect(storage.resolveLegacyImagePath(`/uploads/${category}/legacy.png`, category)).toBe(
        `https://images.example.com/${category}/legacy.png`
      );
    }

    expect(
      storage.resolveLegacyImagePath(
        'https://cdn.example.com/image.png',
        'products'
      )
    ).toBe('https://cdn.example.com/image.png');
    expect(storage.resolveLegacyImagePath('/assets/image.png', 'products')).toBe(
      '/assets/image.png'
    );
    expect(storage.resolveLegacyImagePath(null, 'products')).toBeNull();
    expect(storage.resolveLegacyImagePath(undefined, 'products')).toBeNull();
    expect(storage.resolveLegacyImagePath('/uploads/products/../image.png', 'products')).toBe(
      '/uploads/products/../image.png'
    );
    expect(
      createImageStorage({ r2: {} }).resolveLegacyImagePath(
        '/uploads/products/legacy.png',
        'products'
      )
    ).toBe('/uploads/products/legacy.png');
  });

  it('does not throw when a legacy filename contains malformed Unicode', () => {
    const storage = createImageStorage({ r2, client: { send: vi.fn() } });

    expect(storage.getLegacyImagePublicUrl('products', '\ud800.png')).toBeNull();
  });
});
