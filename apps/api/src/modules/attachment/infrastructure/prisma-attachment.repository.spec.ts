import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';

import { runMigrations } from '../../../platform/database/migrator';
import { PrismaService } from '../../../platform/database/prisma.service';
import { createSilentLogger } from '../../../platform/logger/logger';
import { parseOwnerId } from '../../note/domain/note.model';
import { NoteService } from '../../note/domain/note.service';
import { PrismaNoteRepository } from '../../note/infrastructure/prisma-note.repository';
import { AttachmentLimitExceededError, MAX_ATTACHMENTS_PER_NOTE } from '../domain/attachment.model';
import { AttachmentService } from '../domain/attachment.service';
import { MemoryObjectStorage } from '../domain/object-storage.port';

import { PrismaAttachmentRepository } from './prisma-attachment.repository';

describe('PrismaAttachmentRepository PostgreSQL integration', () => {
  test('persists pending/ready lifecycle, enforces atomic 10-per-Note cap, cascades on Note delete, and preserves Note Version', async () => {
    const dbUrl = process.env['TEST_DATABASE_URL'];
    if (!dbUrl) {
      return;
    }

    const prisma = new PrismaService({
      databaseUrl: dbUrl,
      dbMaxConns: 10,
      dbMinConns: 0,
      dbMaxConnLifetimeMs: 5 * 60 * 1000,
      dbMaxConnIdleTimeMs: 60 * 1000,
      dbConnectTimeoutMs: 5_000,
    });
    await prisma.connect();

    try {
      const migrationsDir = resolve(process.cwd(), 'prisma', 'migrations');
      await runMigrations({ pool: prisma.pool, migrationsDir });

      const noteRepo = new PrismaNoteRepository(prisma);
      const noteService = new NoteService({ repo: noteRepo, log: createSilentLogger() });
      const attachmentRepo = new PrismaAttachmentRepository(prisma);
      const storage = new MemoryObjectStorage();
      const attachmentService = new AttachmentService({
        attachmentRepo,
        noteRepo,
        storage,
        log: createSilentLogger(),
      });

      const owner = parseOwnerId(`pg-attach-${crypto.randomUUID()}`);
      const note = await noteService.create({
        ownerId: owner,
        title: 'Postgres Attachments',
        body: 'Verify table, constraints, and version isolation',
      });

      try {
        // Presign 11 attachments before confirming any.
        const presigned = [];
        for (let i = 0; i < MAX_ATTACHMENTS_PER_NOTE + 1; i += 1) {
          const result = await attachmentService.presign({
            ownerId: owner,
            noteId: note.id,
            filename: `item-${i}.txt`,
            contentType: 'text/plain',
            sizeBytes: 4,
          });
          storage.putObject(result.attachment.storageKey, {
            body: new TextEncoder().encode('test'),
            contentType: 'text/plain',
          });
          presigned.push(result.attachment);
        }

        // Pending attachments must not show up in listReady.
        expect(await attachmentService.listReady({ ownerId: owner, noteId: note.id })).toEqual([]);

        // Confirm all 11 concurrently to prove advisory-lock serialization caps ready rows at 10.
        const settled = await Promise.allSettled(
          presigned.map((att) =>
            attachmentService.confirm({
              ownerId: owner,
              noteId: note.id,
              attachmentId: att.id,
            }),
          ),
        );
        const fulfilled = settled.filter((r) => r.status === 'fulfilled');
        const rejected = settled.filter((r) => r.status === 'rejected');
        expect(fulfilled).toHaveLength(MAX_ATTACHMENTS_PER_NOTE);
        expect(rejected).toHaveLength(1);
        expect(rejected[0]?.reason).toBeInstanceOf(AttachmentLimitExceededError);

        const readyList = await attachmentService.listReady({ ownerId: owner, noteId: note.id });
        expect(readyList).toHaveLength(MAX_ATTACHMENTS_PER_NOTE);

        // Confirming 10 attachments must never increment Note Version (ADR 0010).
        const noteAfter = await noteService.get({ ownerId: owner, id: note.id });
        expect(noteAfter.version).toBe(1);

        // Deleting the Note via C3 Core API cascades its Attachment rows cleanly.
        await noteService.delete({ ownerId: owner, id: note.id });
        const remaining = await prisma.pool.query<{ count: string }>(
          'SELECT COUNT(*)::text AS count FROM attachments WHERE note_id = $1::uuid',
          [note.id],
        );
        expect(Number(remaining.rows[0]?.count ?? '-1')).toBe(0);
      } finally {
        await prisma.pool.query('DELETE FROM notes WHERE owner_id = $1', [owner]);
      }
    } finally {
      await prisma.disconnect();
    }
  });
});
