---
title: API attachments
description: Object storage port boundaries, presign-then-confirm verification, version isolation and private expiring links.
---

Attachments are a C3 TS Extension (ADR 0007). File bytes move directly between the browser and S3-compatible object storage (ADR 0008), and Attachments never change the Note Version (ADR 0010).

## object-storage-port

Keep S3 SDK imports (`@aws-sdk/*`) inside `infrastructure/` behind the domain-owned `ObjectStoragePort` interface, with `MemoryObjectStorage` for fast tests and `S3ObjectStorage` for MinIO and production S3/R2.

**Reason:** Domain rules and HTTP tests run in milliseconds with zero network or SDK mocks, while the real S3 adapter is verified directly against MinIO.

**Enforcer:** `oxlint:c3/slice-layers`, `test:apps/api/src/modules/attachment/infrastructure/s3-object-storage.spec.ts#presigns upload, verifies object metadata, and issues expiring private download URL against real MinIO`

**Bad**

```ts
// modules/attachment/domain/attachment.service.ts
import { S3Client } from '@aws-sdk/client-s3';
```

**Good**

```ts
// modules/attachment/domain/attachment.service.ts
import type { ObjectStoragePort } from './object-storage.port';
```

## presign-then-confirm

Issue a presigned `PUT` URL for a declared filename, size and MIME type, and never mark an Attachment `ready` until `headObject` verifies the stored object exists and satisfies the 10 MB, 10-per-Note and `png/jpeg/webp/gif/pdf/txt` limits at both presign and confirm.

**Reason:** Checking limits only on presign lets a client skip upload or upload a different object; re-checking at confirm guarantees every ready Attachment matches its stored object and enforces the per-Note cap under concurrency.

**Enforcer:** `test:apps/api/src/modules/attachment/presentation/attachment.controller.spec.ts#enforces 10 MB size, allowed types, and 10 attachments per note at presign and confirm`, `test:apps/api/src/modules/attachment/presentation/attachment.controller.spec.ts#rejects confirm when object is missing or violates limits`

**Bad**

```ts
// Marking an Attachment ready during presign without checking storage
const attachment = await repo.createReady({ ownerId, noteId, filename, contentType, sizeBytes });
```

**Good**

```ts
const stored = await this.storage.headObject({ key: attachment.storageKey, signal: cmd.signal });
if (!stored) {
  throw new AttachmentObjectMissingError();
}
```

## attachments-preserve-note-version

Adding or confirming an Attachment must never increment the Note Version (ADR 0010).

**Reason:** Attaching a file on one device must not cause an Edit Conflict for someone editing the Note's text on another device.

**Enforcer:** `test:apps/api/src/modules/attachment/presentation/attachment.controller.spec.ts#adding an Attachment does not change the Note Version`

**Bad**

```sql
UPDATE notes SET version = version + 1 WHERE id = $1;
```

**Good**

```sql
UPDATE attachments SET status = 'ready', confirmed_at = $2, updated_at = $2 WHERE id = $1;
```

## private-expiring-downloads

Keep object storage buckets private and serve ready Attachments only through presigned download URLs valid for 5 minutes (300 seconds) with `Cache-Control: no-store`.

**Reason:** Private buckets prevent unauthenticated access by URL guessing, and short-lived non-cached presigned URLs limit exposure if a link is shared.

**Enforcer:** `test:apps/api/src/modules/attachment/presentation/attachment.controller.spec.ts#issues a 5-minute presigned download URL only for ready Attachments`

**Bad**

```ts
return { url: `https://bucket.example.com/${attachment.storageKey}` };
```

**Good**

```ts
safeSetHeader({ res, req, name: 'Cache-Control', value: 'no-store' });
return this.storage.presignDownload({
  key: attachment.storageKey,
  filename: attachment.filename,
  contentType: attachment.contentType,
  expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS,
});
```
