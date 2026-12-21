import { describe, expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';

import { CreateBucketCommand, DeleteBucketCommand, S3Client } from '@aws-sdk/client-s3';

import { DOWNLOAD_URL_TTL_SECONDS } from '../domain/attachment.model';

import { S3ObjectStorage } from './s3-object-storage';

describe('S3ObjectStorage real MinIO integration', () => {
  test('presigns upload, verifies object metadata, and issues expiring private download URL against real MinIO', async () => {
    const endpoint = process.env['TEST_S3_ENDPOINT'];
    if (!endpoint) {
      return;
    }

    const accessKeyId = process.env['TEST_S3_ACCESS_KEY'] ?? 'c3-local';
    const secretAccessKey = process.env['TEST_S3_SECRET_KEY'] ?? 'c3-local-secret';
    const region = process.env['TEST_S3_REGION'] ?? 'us-east-1';
    const bucket = `c3-test-${randomBytes(6).toString('hex')}`;

    const adminClient = new S3Client({
      endpoint,
      region,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    });

    await adminClient.send(new CreateBucketCommand({ Bucket: bucket }));

    const storage = new S3ObjectStorage({
      endpoint,
      region,
      bucket,
      accessKeyId,
      secretAccessKey,
      forcePathStyle: true,
    });

    const key = `attachments/test-note/${randomBytes(8).toString('hex')}`;
    const payload = new TextEncoder().encode('Hello from real MinIO integration test!');

    try {
      // 1. Missing object returns undefined on headObject.
      expect(await storage.headObject({ key })).toBeUndefined();

      // 2. Presign PUT and upload directly over HTTP.
      const upload = await storage.presignUpload({
        key,
        contentType: 'text/plain',
        sizeBytes: payload.byteLength,
        expiresInSeconds: 300,
      });
      expect(upload.method).toBe('PUT');
      expect(upload.headers['Content-Type']).toBe('text/plain');

      // Attempting to upload a different size than signed must be rejected by S3/MinIO.
      const wrongSizePut = await fetch(upload.url, {
        method: 'PUT',
        headers: { 'Content-Type': 'text/plain' },
        body: new TextEncoder().encode('wrong'),
      });
      expect(wrongSizePut.ok).toBe(false);

      // Uploading the exact declared bytes succeeds.
      const putRes = await fetch(upload.url, {
        method: 'PUT',
        headers: upload.headers,
        body: payload,
      });
      expect(putRes.status).toBe(200);

      // 3. headObject reports the real size and content type stored in MinIO.
      const meta = await storage.headObject({ key });
      expect(meta).toEqual({
        sizeBytes: payload.byteLength,
        contentType: 'text/plain',
      });

      // 4. Bare object URL without signature is private (403 Forbidden).
      const bareUrl = `${endpoint.replace(/\/+$/, '')}/${bucket}/${key}`;
      const unauthRes = await fetch(bareUrl);
      expect(unauthRes.status).toBe(403);

      // 5. Presigned download URL (5 minutes) serves the object with inline Content-Disposition.
      const download = await storage.presignDownload({
        key,
        filename: 'hello.txt',
        contentType: 'text/plain',
        expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS,
      });
      expect(download.url).toContain('X-Amz-Expires=300');

      const getRes = await fetch(download.url);
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get('content-type')).toContain('text/plain');
      expect(getRes.headers.get('content-disposition')).toContain('inline');
      expect(getRes.headers.get('content-disposition')).toContain('hello.txt');
      expect(await getRes.text()).toBe('Hello from real MinIO integration test!');

      // 6. Delete cleans up the stored object.
      await storage.deleteObject({ key });
      expect(await storage.headObject({ key })).toBeUndefined();
    } finally {
      await storage.deleteObject({ key }).catch(() => {});
      storage.destroy();
      await adminClient.send(new DeleteBucketCommand({ Bucket: bucket })).catch(() => {});
      adminClient.destroy();
    }
  });
});
