import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env';

const s3Client =
  env.storageDriver === 's3' && env.s3AccessKeyId && env.s3SecretAccessKey
    ? new S3Client({
        region: env.s3Region,
        endpoint: env.s3Endpoint || undefined,
        credentials: {
          accessKeyId: env.s3AccessKeyId,
          secretAccessKey: env.s3SecretAccessKey,
        },
        forcePathStyle: Boolean(env.s3Endpoint),
      })
    : null;

export function ensureLocalUploadDir(): string {
  const dir = path.resolve(env.localUploadDir);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export async function saveProductFile(
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string
): Promise<{ fileKey: string; fileSizeBytes: number }> {
  const ext = path.extname(originalName);
  const safeName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
  const fileKey = `products/${safeName}`;

  if (env.storageDriver === 's3' && s3Client && env.s3Bucket) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: env.s3Bucket,
        Key: fileKey,
        Body: fileBuffer,
        ContentType: mimeType,
      })
    );
    return { fileKey, fileSizeBytes: fileBuffer.length };
  }

  const baseDir = ensureLocalUploadDir();
  const productsDir = path.join(baseDir, 'products');
  if (!fs.existsSync(productsDir)) {
    fs.mkdirSync(productsDir, { recursive: true });
  }
  fs.writeFileSync(path.join(baseDir, fileKey), fileBuffer);
  return { fileKey, fileSizeBytes: fileBuffer.length };
}

export async function getSignedDownloadUrl(
  fileKey: string,
  fileName: string,
  baseApiUrl: string,
  orderItemId: string
): Promise<string> {
  if (env.storageDriver === 's3' && s3Client && env.s3Bucket) {
    const command = new GetObjectCommand({
      Bucket: env.s3Bucket,
      Key: fileKey,
      ResponseContentDisposition: `attachment; filename="${encodeURIComponent(fileName)}"`,
    });
    return getSignedUrl(s3Client, command, { expiresIn: 300 });
  }

  // Local signed download token valid for 5 minutes
  const exp = Date.now() + 5 * 60 * 1000;
  const sig = crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${orderItemId}:${fileKey}:${exp}`)
    .digest('hex');

  return `${baseApiUrl}/api/v1/orders/download-file?itemId=${encodeURIComponent(
    orderItemId
  )}&exp=${exp}&sig=${sig}`;
}

export function verifyLocalDownloadSignature(
  orderItemId: string,
  fileKey: string,
  exp: number,
  sig: string
): boolean {
  if (Date.now() > exp) return false;
  const expected = crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${orderItemId}:${fileKey}:${exp}`)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}
