import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';

vi.mock('../src/config/env.js', () => ({
  env: {
    uploadPath: process.cwd(),
    r2: {},
  },
}));

import {
  migrateLegacyImagesToR2,
  parseMigrationArguments,
} from '../src/scripts/migrateLegacyImagesToR2.js';
import { IMAGE_STORAGE_CATEGORIES } from '../src/services/imageStorage.service.js';

const r2 = {
  accountId: 'account-id',
  accessKeyId: 'access-key',
  secretAccessKey: 'secret-key',
  bucketName: 'arz-product-images',
  endpoint: 'https://account-id.r2.cloudflarestorage.com',
  publicUrl: 'https://images.example.com',
};
let sourceDirectory;

function missingObjectError() {
  const error = new Error('Object not found');
  error.name = 'NotFound';
  error.$metadata = { httpStatusCode: 404 };
  return error;
}

function createFakeClient(existingObjects = new Map()) {
  const commands = [];
  const client = {
    objects: existingObjects,
    commands,
    async send(command) {
      commands.push(command);
      const { Bucket, Key } = command.input;
      expect(Bucket).toBe(r2.bucketName);

      if (command instanceof HeadObjectCommand) {
        const object = existingObjects.get(Key);
        if (!object) {
          throw missingObjectError();
        }
        return { ContentLength: object.length };
      }

      if (command instanceof GetObjectCommand) {
        const object = existingObjects.get(Key);
        if (!object) {
          throw missingObjectError();
        }
        return { Body: Readable.from([object]) };
      }

      if (command instanceof PutObjectCommand) {
        if (existingObjects.has(Key)) {
          throw new Error('Conditional write rejected an existing key');
        }
        existingObjects.set(Key, Buffer.from(command.input.Body));
        return {};
      }

      throw new Error(`Unexpected S3 command: ${command.constructor.name}`);
    },
  };
  return client;
}

beforeEach(async () => {
  sourceDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'arz-legacy-images-'));
  for (const category of IMAGE_STORAGE_CATEGORIES) {
    const directory = path.join(sourceDirectory, category);
    await fs.mkdir(directory);
    await fs.writeFile(
      path.join(directory, `legacy-${category}.png`),
      Buffer.from(`source:${category}`)
    );
  }
});

afterEach(async () => {
  if (sourceDirectory) {
    await fs.rm(sourceDirectory, { recursive: true, force: true });
  }
});

describe('legacy image R2 migration', () => {
  it('defaults to dry-run and does not upload objects', async () => {
    const options = await parseMigrationArguments([], sourceDirectory);
    const client = createFakeClient();
    const result = await migrateLegacyImagesToR2({
      ...options,
      r2,
      client,
    });

    expect(result).toEqual({
      mode: 'dry-run',
      sourceCount: IMAGE_STORAGE_CATEGORIES.length,
      alreadyMatching: 0,
      wouldUpload: IMAGE_STORAGE_CATEGORIES.length,
      files: expect.arrayContaining(
        IMAGE_STORAGE_CATEGORIES.map((category) =>
          expect.objectContaining({
            key: `${category}/legacy-${category}.png`,
            size: Buffer.byteLength(`source:${category}`),
            status: 'would-upload',
          })
        )
      ),
    });
    expect(client.commands.some((command) => command instanceof PutObjectCommand)).toBe(false);
  });

  it('rejects a mismatching existing object before uploading any files', async () => {
    const existing = new Map([
      ['products/legacy-products.png', Buffer.from('other!:products')],
    ]);
    const client = createFakeClient(existing);

    await expect(migrateLegacyImagesToR2({
      sourceDirectory,
      apply: true,
      r2,
      client,
    })).rejects.toThrow(/no uploads performed: products\/legacy-products\.png/);
    expect(client.commands.some((command) => command instanceof PutObjectCommand)).toBe(false);
    expect(existing.get('products/legacy-products.png').toString()).toBe('other!:products');
  });

  it('uploads with no-overwrite conditions, verifies hashes, and safely skips identical objects', async () => {
    const client = createFakeClient();
    const options = { sourceDirectory, apply: true, r2, client };

    const firstResult = await migrateLegacyImagesToR2(options);
    const putCommands = client.commands.filter((command) => command instanceof PutObjectCommand);

    expect(firstResult.uploadedAndVerified).toBe(IMAGE_STORAGE_CATEGORIES.length);
    expect(firstResult.files.every((file) => file.status === 'uploaded-and-verified')).toBe(true);
    expect(putCommands).toHaveLength(IMAGE_STORAGE_CATEGORIES.length);
    expect(putCommands.every((command) => command.input.IfNoneMatch === '*')).toBe(true);

    const secondResult = await migrateLegacyImagesToR2(options);
    expect(secondResult.alreadyMatching).toBe(IMAGE_STORAGE_CATEGORIES.length);
    expect(secondResult.uploadedAndVerified).toBe(0);
    expect(secondResult.files.every((file) => file.status === 'already-matching')).toBe(true);
    expect(client.commands.filter((command) => command instanceof PutObjectCommand)).toHaveLength(
      IMAGE_STORAGE_CATEGORIES.length
    );
  });

  it('rejects conflicting mode flags and missing source arguments', () => {
    expect(() => parseMigrationArguments(['--apply', '--dry-run'], sourceDirectory))
      .toThrow('Choose only one of --dry-run or --apply');
    expect(() => parseMigrationArguments(['--source'], sourceDirectory))
      .toThrow('--source requires a directory path');
  });
});
