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
});
