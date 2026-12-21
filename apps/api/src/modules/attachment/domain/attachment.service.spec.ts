import { describe, expect, test } from 'bun:test';

import type { NoteEvent } from '../../note/domain/note-event';
import { InMemoryNoteEventBus } from '../../note/domain/note-event.bus';
import { NoteNotFoundError, parseOwnerId } from '../../note/domain/note.model';
import { MemoryNoteRepository } from '../../note/domain/note.repository';
import { NoteService } from '../../note/domain/note.service';

import {
  ALLOWED_ATTACHMENT_CONTENT_TYPES,
  AttachmentLimitExceededError,
  AttachmentNotFoundError,
  AttachmentObjectInvalidError,
  AttachmentObjectMissingError,
  DOWNLOAD_URL_TTL_SECONDS,
  InvalidAttachmentContentTypeError,
  InvalidAttachmentFilenameError,
  InvalidAttachmentSizeError,
  MAX_ATTACHMENT_SIZE_BYTES,
  MAX_ATTACHMENTS_PER_NOTE,
} from './attachment.model';
import { MemoryAttachmentRepository } from './attachment.repository';
import { AttachmentService } from './attachment.service';
import { MemoryObjectStorage } from './object-storage.port';

function createFixture() {
  const noteRepo = new MemoryNoteRepository();
  const events = new InMemoryNoteEventBus();
  const noteService = new NoteService({ repo: noteRepo, events });
  const attachmentRepo = new MemoryAttachmentRepository();
  const storage = new MemoryObjectStorage();
  const service = new AttachmentService({ attachmentRepo, noteRepo, storage, events });
  return { noteRepo, noteService, attachmentRepo, storage, events, service };
}

describe('AttachmentService domain rules', () => {
  const alice = parseOwnerId('alice');
  const bob = parseOwnerId('bob');

  test('presigns, verifies stored object, confirms ready, and issues 5-minute download URL', async () => {
    const { noteService, storage, service } = createFixture();
    const note = await noteService.create({ ownerId: alice, title: 'Design doc', body: 'v1' });

    const { attachment, upload } = await service.presign({
      ownerId: alice,
      noteId: note.id,
      filename: 'diagram.png',
      contentType: 'image/png',
      sizeBytes: 4,
    });

    expect(attachment.status).toBe('pending');
    expect(attachment.confirmedAt).toBeNull();
    expect(upload.method).toBe('PUT');
    expect(upload.headers['Content-Type']).toBe('image/png');

    // Pending Attachment is not listed and cannot be viewed yet.
    expect(await service.listReady({ ownerId: alice, noteId: note.id })).toEqual([]);
    await expect(
      service.getDownloadUrl({ ownerId: alice, noteId: note.id, attachmentId: attachment.id }),
    ).rejects.toBeInstanceOf(AttachmentNotFoundError);

    // Simulate direct upload to storage.
    storage.putObject(attachment.storageKey, {
      body: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      contentType: 'image/png',
    });

    const ready = await service.confirm({
      ownerId: alice,
      noteId: note.id,
      attachmentId: attachment.id,
    });
    expect(ready.status).toBe('ready');
    expect(ready.confirmedAt).not.toBeNull();

    // Confirming again is idempotent.
    const confirmedAgain = await service.confirm({
      ownerId: alice,
      noteId: note.id,
      attachmentId: attachment.id,
    });
    expect(confirmedAgain.id).toBe(ready.id);
    expect(confirmedAgain.status).toBe('ready');

    // Ready Attachment is listed and produces a 5-minute download URL.
    const listed = await service.listReady({ ownerId: alice, noteId: note.id });
    expect(listed.map((item) => item.id)).toEqual([ready.id]);

    const download = await service.getDownloadUrl({
      ownerId: alice,
      noteId: note.id,
      attachmentId: ready.id,
    });
    expect(download.expiresInSeconds).toBe(DOWNLOAD_URL_TTL_SECONDS);
    expect(download.url).toContain(attachment.storageKey);

    // Note Version is untouched (ADR 0010).
    const afterNote = await noteService.get({ ownerId: alice, id: note.id });
    expect(afterNote.version).toBe(1);
  });

  test('allows every supported MIME type and rejects unsupported types, invalid filenames, and bad sizes', async () => {
    const { noteService, service } = createFixture();
    const note = await noteService.create({ ownerId: alice, title: 'Types' });

    for (const contentType of ALLOWED_ATTACHMENT_CONTENT_TYPES) {
      const { attachment } = await service.presign({
        ownerId: alice,
        noteId: note.id,
        filename: 'sample.bin',
        contentType,
        sizeBytes: 16,
      });
      expect(attachment.contentType).toBe(contentType);
    }

    await expect(
      service.presign({
        ownerId: alice,
        noteId: note.id,
        filename: 'script.js',
        contentType: 'application/javascript',
        sizeBytes: 10,
      }),
    ).rejects.toBeInstanceOf(InvalidAttachmentContentTypeError);

    await expect(
      service.presign({
        ownerId: alice,
        noteId: note.id,
        filename: '../secret.txt',
        contentType: 'text/plain',
        sizeBytes: 10,
      }),
    ).rejects.toBeInstanceOf(InvalidAttachmentFilenameError);

    await expect(
      service.presign({
        ownerId: alice,
        noteId: note.id,
        filename: 'empty.txt',
        contentType: 'text/plain',
        sizeBytes: 0,
      }),
    ).rejects.toBeInstanceOf(InvalidAttachmentSizeError);

    await expect(
      service.presign({
        ownerId: alice,
        noteId: note.id,
        filename: 'huge.pdf',
        contentType: 'application/pdf',
        sizeBytes: MAX_ATTACHMENT_SIZE_BYTES + 1,
      }),
    ).rejects.toBeInstanceOf(InvalidAttachmentSizeError);
  });

  test('checks stored object existence, size, content type, and 10-per-Note limit at confirm', async () => {
    const { noteService, storage, service } = createFixture();
    const note = await noteService.create({ ownerId: alice, title: 'Limits' });

    const missing = await service.presign({
      ownerId: alice,
      noteId: note.id,
      filename: 'missing.txt',
      contentType: 'text/plain',
      sizeBytes: 5,
    });
    await expect(
      service.confirm({ ownerId: alice, noteId: note.id, attachmentId: missing.attachment.id }),
    ).rejects.toBeInstanceOf(AttachmentObjectMissingError);

    // Mismatched size stored in object storage.
    storage.putObject(missing.attachment.storageKey, {
      body: new Uint8Array([1, 2, 3]),
      contentType: 'text/plain',
    });
    await expect(
      service.confirm({ ownerId: alice, noteId: note.id, attachmentId: missing.attachment.id }),
    ).rejects.toBeInstanceOf(AttachmentObjectInvalidError);

    // Mismatched content type stored in object storage.
    storage.putObject(missing.attachment.storageKey, {
      body: new Uint8Array([1, 2, 3, 4, 5]),
      contentType: 'text/html',
    });
    await expect(
      service.confirm({ ownerId: alice, noteId: note.id, attachmentId: missing.attachment.id }),
    ).rejects.toBeInstanceOf(AttachmentObjectInvalidError);

    // Presign 11 uploads concurrently before confirming any, then confirm 10: the 11th must fail at confirm.
    const presigned = [];
    for (let i = 0; i < MAX_ATTACHMENTS_PER_NOTE + 1; i += 1) {
      const result = await service.presign({
        ownerId: alice,
        noteId: note.id,
        filename: `file-${i}.txt`,
        contentType: 'text/plain',
        sizeBytes: 3,
      });
      storage.putObject(result.attachment.storageKey, {
        body: new Uint8Array([97, 98, 99]),
        contentType: 'text/plain',
      });
      presigned.push(result.attachment);
    }

    for (let i = 0; i < MAX_ATTACHMENTS_PER_NOTE; i += 1) {
      const att = presigned[i];
      if (!att) throw new Error('expected attachment');
      await service.confirm({ ownerId: alice, noteId: note.id, attachmentId: att.id });
    }

    const eleventh = presigned[MAX_ATTACHMENTS_PER_NOTE];
    if (!eleventh) throw new Error('expected eleventh attachment');
    await expect(
      service.confirm({ ownerId: alice, noteId: note.id, attachmentId: eleventh.id }),
    ).rejects.toBeInstanceOf(AttachmentLimitExceededError);

    // New presign also fails once 10 are ready.
    await expect(
      service.presign({
        ownerId: alice,
        noteId: note.id,
        filename: 'file-12.txt',
        contentType: 'text/plain',
        sizeBytes: 3,
      }),
    ).rejects.toBeInstanceOf(AttachmentLimitExceededError);
  });

  test('enforces Owner isolation across all attachment operations', async () => {
    const { noteService, storage, service } = createFixture();
    const note = await noteService.create({ ownerId: alice, title: 'Private' });
    const { attachment } = await service.presign({
      ownerId: alice,
      noteId: note.id,
      filename: 'secret.txt',
      contentType: 'text/plain',
      sizeBytes: 4,
    });
    storage.putObject(attachment.storageKey, {
      body: new TextEncoder().encode('data'),
      contentType: 'text/plain',
    });
    await service.confirm({ ownerId: alice, noteId: note.id, attachmentId: attachment.id });

    await expect(service.listReady({ ownerId: bob, noteId: note.id })).rejects.toBeInstanceOf(
      NoteNotFoundError,
    );
    await expect(
      service.presign({
        ownerId: bob,
        noteId: note.id,
        filename: 'x.txt',
        contentType: 'text/plain',
        sizeBytes: 1,
      }),
    ).rejects.toBeInstanceOf(NoteNotFoundError);
    await expect(
      service.confirm({ ownerId: bob, noteId: note.id, attachmentId: attachment.id }),
    ).rejects.toBeInstanceOf(NoteNotFoundError);
    await expect(
      service.getDownloadUrl({ ownerId: bob, noteId: note.id, attachmentId: attachment.id }),
    ).rejects.toBeInstanceOf(NoteNotFoundError);
  });

  test('publishes attachment.added only once when confirmed ready and never on presign', async () => {
    const { noteService, storage, events, service } = createFixture();
    const note = await noteService.create({ ownerId: alice, title: 'Evented Note' });

    const aliceEvents: NoteEvent[] = [];
    const bobEvents: NoteEvent[] = [];
    events.subscribe(alice, { onEvent: (event) => aliceEvents.push(event) });
    events.subscribe(bob, { onEvent: (event) => bobEvents.push(event) });

    // Presign creates a Pending Attachment -> must NOT emit attachment.added.
    const { attachment } = await service.presign({
      ownerId: alice,
      noteId: note.id,
      filename: 'diagram.png',
      contentType: 'image/png',
      sizeBytes: 4,
    });
    expect(aliceEvents).toEqual([]);

    // Confirm fails while object is missing -> must NOT emit attachment.added.
    await expect(
      service.confirm({ ownerId: alice, noteId: note.id, attachmentId: attachment.id }),
    ).rejects.toBeInstanceOf(AttachmentObjectMissingError);
    expect(aliceEvents).toEqual([]);

    // Upload object and confirm -> emits exactly one attachment.added event for Alice.
    storage.putObject(attachment.storageKey, {
      body: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      contentType: 'image/png',
    });
    const ready = await service.confirm({
      ownerId: alice,
      noteId: note.id,
      attachmentId: attachment.id,
    });
    expect(aliceEvents).toHaveLength(1);
    expect(aliceEvents[0]).toEqual({
      type: 'attachment.added',
      ownerId: alice,
      attachment: ready,
    });
    expect(bobEvents).toEqual([]);

    // Idempotent second confirm must NOT emit a duplicate attachment.added event.
    await service.confirm({ ownerId: alice, noteId: note.id, attachmentId: attachment.id });
    expect(aliceEvents).toHaveLength(1);

    // Note Version stays 1 (ADR 0010).
    expect((await noteService.get({ ownerId: alice, id: note.id })).version).toBe(1);
  });
});
