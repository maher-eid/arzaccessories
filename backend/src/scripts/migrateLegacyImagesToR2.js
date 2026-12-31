import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { env } from '../config/env.js';
import {
  IMAGE_CONTENT_TYPES,
  IMAGE_STORAGE_CATEGORIES,
} from '../services/imageStorage.service.js';

function getSha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

async function hashReadableBody(body) {
  if (!body || typeof body[Symbol.asyncIterator] !== 'function') {
    throw new Error('R2 returned an unreadable object body');
  }

  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of body) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;
    hash.update(buffer);
  }
  return { size, sha256: hash.digest('hex') };
}

function isMissingObjectError(error) {
  const code = error?.name || error?.Code || error?.code;
  if (code === 'NoSuchBucket') {
    return false;
  }
  return (
    code === 'NotFound' ||
    code === 'NoSuchKey' ||
    (error?.$metadata?.httpStatusCode === 404 && !code)
  );
}

function getR2Client(r2) {
  const requiredKeys = [
    'accountId',
    'accessKeyId',
    'secretAccessKey',
    'bucketName',
    'endpoint',
    'publicUrl',
  ];
  const missingKeys = requiredKeys.filter(
    (key) => typeof r2?.[key] !== 'string' || r2[key].trim() === ''
  );
  if (missingKeys.length > 0) {
    throw new Error(`R2 configuration is incomplete: ${missingKeys.join(', ')}`);
  }

  return new S3Client({
    region: 'auto',
    endpoint: r2.endpoint,
    credentials: {
      accessKeyId: r2.accessKeyId,
      secretAccessKey: r2.secretAccessKey,
    },
  });
}

async function collectSourceImages(sourceDirectory) {
  const sourceRoot = path.resolve(sourceDirectory);
  const images = [];

  for (const category of IMAGE_STORAGE_CATEGORIES) {
    const categoryDirectory = path.join(sourceRoot, category);
    const categoryStats = await fs.lstat(categoryDirectory);
    if (!categoryStats.isDirectory() || categoryStats.isSymbolicLink()) {
      throw new Error(`Image category path is not a regular directory: ${categoryDirectory}`);
    }

    const entries = await fs.readdir(categoryDirectory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === '.gitkeep' && entry.isFile()) {
        continue;
      }
      if (!entry.isFile()) {
        throw new Error(`Unsupported entry in image category: ${category}/${entry.name}`);
      }

      const contentType = IMAGE_CONTENT_TYPES[path.extname(entry.name).toLowerCase()];
      if (
        !contentType ||
        entry.name.startsWith('.') ||
        entry.name.includes('/') ||
        entry.name.includes('\\')
      ) {
        throw new Error(`Unsupported image file: ${category}/${entry.name}`);
      }

      const buffer = await fs.readFile(path.join(categoryDirectory, entry.name));
      if (buffer.length === 0) {
        throw new Error(`Image file is empty: ${category}/${entry.name}`);
      }

      images.push({
        category,
        filename: entry.name,
        key: `${category}/${entry.name}`,
        buffer,
        size: buffer.length,
        sha256: getSha256(buffer),
        contentType,
      });
    }
  }

  if (images.length === 0) {
    throw new Error(`No legacy images found under ${sourceRoot}`);
  }
  return images;
}

async function hasMatchingRemoteObject(client, bucket, image, head) {
  if (Number(head.ContentLength) !== image.size) {
    return false;
  }

  const remoteObject = await client.send(
    new GetObjectCommand({ Bucket: bucket, Key: image.key })
  );
  const remoteHash = await hashReadableBody(remoteObject.Body);
  return remoteHash.size === image.size && remoteHash.sha256 === image.sha256;
}

export function parseMigrationArguments(args, defaultSourceDirectory = env.uploadPath) {
  let sourceDirectory = defaultSourceDirectory;
  let apply = false;
  let modeWasSet = false;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--dry-run' || argument === '--apply') {
      if (modeWasSet) {
        throw new Error('Choose only one of --dry-run or --apply');
      }
      apply = argument === '--apply';
      modeWasSet = true;
      continue;
    }

    if (argument === '--source') {
      const next = args[index + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('--source requires a directory path');
      }
      sourceDirectory = next;
      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${argument}`);
  }

  return { sourceDirectory: path.resolve(sourceDirectory), apply };
}

export async function migrateLegacyImagesToR2({
  sourceDirectory = env.uploadPath,
  apply = false,
  r2 = env.r2,
  client,
} = {}) {
  const bucket = r2?.bucketName;
  if (typeof bucket !== 'string' || bucket.trim() === '') {
    throw new Error('R2 bucket name is required');
  }
  const s3Client = client || getR2Client(r2);
  const images = await collectSourceImages(sourceDirectory);
  const pendingUploads = [];
  const matchingObjects = [];
  const conflicts = [];

  for (const image of images) {
    let head;
    try {
      head = await s3Client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: image.key })
      );
    } catch (error) {
      if (!isMissingObjectError(error)) {
        throw error;
      }
      pendingUploads.push(image);
      continue;
    }

    if (await hasMatchingRemoteObject(s3Client, bucket, image, head)) {
      matchingObjects.push(image);
    } else {
      conflicts.push(image.key);
    }
  }

  if (conflicts.length > 0) {
    throw new Error(
      `Existing R2 objects differ from local files; no uploads performed: ${conflicts.join(', ')}`
    );
  }

  if (!apply) {
    return {
      mode: 'dry-run',
      sourceCount: images.length,
      alreadyMatching: matchingObjects.length,
      wouldUpload: pendingUploads.length,
      files: images.map((image) => ({
        key: image.key,
        size: image.size,
        sha256: image.sha256,
        status: matchingObjects.some((item) => item.key === image.key)
          ? 'already-matching'
          : 'would-upload',
      })),
    };
  }

  for (const image of pendingUploads) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: image.key,
        Body: image.buffer,
        ContentLength: image.size,
        ContentType: image.contentType,
        CacheControl: 'public, max-age=31536000, immutable',
        IfNoneMatch: '*',
      })
    );

    const uploadedObject = await s3Client.send(
      new GetObjectCommand({ Bucket: bucket, Key: image.key })
    );
    const uploadedHash = await hashReadableBody(uploadedObject.Body);
    if (uploadedHash.size !== image.size || uploadedHash.sha256 !== image.sha256) {
      throw new Error(`R2 verification failed for ${image.key}`);
    }
  }

  return {
    mode: 'apply',
    sourceCount: images.length,
    alreadyMatching: matchingObjects.length,
    uploadedAndVerified: pendingUploads.length,
    files: images.map((image) => ({
      key: image.key,
      size: image.size,
      sha256: image.sha256,
      status: matchingObjects.some((item) => item.key === image.key)
        ? 'already-matching'
        : 'uploaded-and-verified',
    })),
  };
}

async function main() {
  const options = await parseMigrationArguments(process.argv.slice(2));
  const result = await migrateLegacyImagesToR2(options);
  console.log(JSON.stringify(result, null, 2));
}

if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  main().catch((error) => {
    console.error('Legacy image migration failed:', error);
    process.exitCode = 1;
  });
}
