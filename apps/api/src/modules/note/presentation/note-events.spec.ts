import { afterEach, describe, expect, test } from 'bun:test';

import { LocalTokenManager } from '../../../platform/auth/local-token-manager';
import {
  createTestConfig,
  parseJsonResponse,
  type RunningTestServer,
  startTestServer,
} from '../../../test/http-test-helper';
import { InMemoryNoteEventBus } from '../domain/note-event.bus';

import { noteEventSchema, noteResponseSchema } from './note.dto';

interface ParsedSseEvent {
  readonly event: string | undefined;
  readonly data: string;
}

interface StreamReader {
  read(): Promise<{ readonly done: boolean; readonly value?: Uint8Array | undefined }>;
  cancel(): Promise<void>;
}

class SseTestClient {
  private readonly reader: StreamReader;
  private readonly decoder = new TextDecoder();
  private buffer = '';
  private readonly queue: ParsedSseEvent[] = [];

  constructor(
    readonly response: Response,
    private readonly abortController: AbortController,
  ) {
    if (!response.body) {
      throw new Error('SSE response has no body stream');
    }
    this.reader = response.body.getReader();
  }

  async nextEvent(timeoutMs = 3_000): Promise<ParsedSseEvent> {
    if (this.queue.length > 0) {
      const queued = this.queue.shift();
      if (queued) {
        return queued;
      }
    }

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const remaining = Math.max(1, deadline - Date.now());
      const readPromise = this.reader.read();
      const timeoutPromise = new Promise<'timeout'>((resolve) => {
        const timer = setTimeout(() => resolve('timeout'), remaining);
        timer.unref?.();
      });
      const result = await Promise.race([readPromise, timeoutPromise]);
      if (result === 'timeout') {
        break;
      }
      if (result.done) {
        throw new Error('SSE stream ended before expected event arrived');
      }
      this.buffer += this.decoder.decode(result.value, { stream: true }).replaceAll('\r\n', '\n');
      this.drainBuffer();
      if (this.queue.length > 0) {
        const next = this.queue.shift();
        if (next) {
          return next;
        }
      }
    }

    throw new Error(`Timed out waiting for SSE event after ${timeoutMs}ms`);
  }

  async expectNoEvent(durationMs = 200): Promise<void> {
    if (this.queue.length > 0) {
      throw new Error(`Unexpected queued SSE event: ${JSON.stringify(this.queue[0])}`);
    }
    const readPromise = this.reader.read().then((chunk) => {
      if (chunk.done) {
        return 'done' as const;
      }
      this.buffer += this.decoder.decode(chunk.value, { stream: true }).replaceAll('\r\n', '\n');
      this.drainBuffer();
      return this.queue.length > 0 ? ('event' as const) : ('comment' as const);
    });
    const timerPromise = new Promise<'quiet'>((resolve) => {
      const timer = setTimeout(() => resolve('quiet'), durationMs);
      timer.unref?.();
    });

    const outcome = await Promise.race([readPromise, timerPromise]);
    if (outcome === 'event') {
      throw new Error(`Unexpected SSE event delivered: ${JSON.stringify(this.queue[0])}`);
    }
  }

  async close(): Promise<void> {
    this.abortController.abort();
    await this.reader.cancel().catch(() => {});
  }

  private drainBuffer(): void {
    while (true) {
      const separatorIndex = this.buffer.indexOf('\n\n');
      if (separatorIndex === -1) {
        return;
      }
      const rawBlock = this.buffer.slice(0, separatorIndex);
      this.buffer = this.buffer.slice(separatorIndex + 2);

      let eventName: string | undefined;
      const dataLines: string[] = [];
      for (const line of rawBlock.split('\n')) {
        if (line === '' || line.startsWith(':')) {
          continue;
        }
        if (line.startsWith('event:')) {
          eventName = line.slice('event:'.length).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice('data:'.length).trimStart());
        }
      }
      if (dataLines.length > 0) {
        this.queue.push({ event: eventName, data: dataLines.join('\n') });
      }
    }
  }
}

async function openSse(
  baseUrl: string,
  token: string,
  extraHeaders: Record<string, string> = {},
): Promise<SseTestClient> {
  const abortController = new AbortController();
  const response = await fetch(`${baseUrl}/api/v1/notes/events`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'text/event-stream',
      ...extraHeaders,
    },
    signal: abortController.signal,
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toContain('text/event-stream');
  return new SseTestClient(response, abortController);
}

describe('GET /api/v1/notes/events (SSE Note Events)', () => {
  let server: RunningTestServer | undefined;
  const openClients: SseTestClient[] = [];

  afterEach(async () => {
    for (const client of openClients.splice(0)) {
      await client.close();
    }
    if (server) {
      await server.close();
      server = undefined;
    }
  });

  test('streams Note Events only to the authenticated Owner', async () => {
    const cfg = createTestConfig();
    const tokenManager = new LocalTokenManager({
      secret: cfg.jwtSecret,
      issuer: cfg.jwtIssuer,
      ttlMs: cfg.jwtTtlMs,
    });
    server = await startTestServer({ cfg, tokenManager });

    const ownerAToken = (await tokenManager.issue({ userId: 'owner-a' })).accessToken;
    const ownerBToken = (await tokenManager.issue({ userId: 'owner-b' })).accessToken;

    const ownerADevice1 = await openSse(server.baseUrl, ownerAToken);
    const ownerADevice2 = await openSse(server.baseUrl, ownerAToken);
    const ownerBDevice = await openSse(server.baseUrl, ownerBToken);
    openClients.push(ownerADevice1, ownerADevice2, ownerBDevice);

    // Owner A creates a Note -> both of Owner A's devices receive note.created; Owner B gets nothing.
    const createRes = await fetch(`${server.baseUrl}/api/v1/notes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerAToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Owner A private note', body: 'Initial body' }),
    });
    expect(createRes.status).toBe(201);
    const created = await parseJsonResponse(createRes, noteResponseSchema);

    const [createdA1, createdA2] = await Promise.all([
      ownerADevice1.nextEvent(),
      ownerADevice2.nextEvent(),
    ]);
    expect(createdA1.event).toBe('note.created');
    expect(createdA2.event).toBe('note.created');
    expect(noteEventSchema.parse(JSON.parse(createdA1.data))).toEqual({
      type: 'note.created',
      note: created,
    });
    expect(noteEventSchema.parse(JSON.parse(createdA2.data))).toEqual({
      type: 'note.created',
      note: created,
    });

    // Owner A updates the Note -> both of Owner A's devices receive note.updated with Version 2.
    const updateRes = await fetch(`${server.baseUrl}/api/v1/notes/${created.id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${ownerAToken}`,
        'Content-Type': 'application/json',
        'If-Match': '"1"',
      },
      body: JSON.stringify({ title: 'Owner A updated note', body: 'Updated body' }),
    });
    expect(updateRes.status).toBe(200);
    const updated = await parseJsonResponse(updateRes, noteResponseSchema);
    expect(updated.version).toBe(2);

    const [updatedA1, updatedA2] = await Promise.all([
      ownerADevice1.nextEvent(),
      ownerADevice2.nextEvent(),
    ]);
    expect(updatedA1.event).toBe('note.updated');
    expect(noteEventSchema.parse(JSON.parse(updatedA1.data))).toEqual({
      type: 'note.updated',
      note: updated,
    });
    expect(noteEventSchema.parse(JSON.parse(updatedA2.data))).toEqual({
      type: 'note.updated',
      note: updated,
    });

    // Owner A deletes the Note -> both of Owner A's devices receive note.deleted.
    const deleteRes = await fetch(`${server.baseUrl}/api/v1/notes/${created.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerAToken}` },
    });
    expect(deleteRes.status).toBe(204);

    const [deletedA1, deletedA2] = await Promise.all([
      ownerADevice1.nextEvent(),
      ownerADevice2.nextEvent(),
    ]);
    expect(deletedA1.event).toBe('note.deleted');
    expect(noteEventSchema.parse(JSON.parse(deletedA1.data))).toEqual({
      type: 'note.deleted',
      note_id: created.id,
    });
    expect(noteEventSchema.parse(JSON.parse(deletedA2.data))).toEqual({
      type: 'note.deleted',
      note_id: created.id,
    });

    // Owner B must never receive any of Owner A's Note Events.
    await ownerBDevice.expectNoEvent(150);

    // Conversely, Owner B's own mutation reaches Owner B and never Owner A.
    const ownerBCreateRes = await fetch(`${server.baseUrl}/api/v1/notes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ownerBToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Owner B note' }),
    });
    expect(ownerBCreateRes.status).toBe(201);
    const ownerBNote = await parseJsonResponse(ownerBCreateRes, noteResponseSchema);

    const eventB = await ownerBDevice.nextEvent();
    expect(noteEventSchema.parse(JSON.parse(eventB.data))).toEqual({
      type: 'note.created',
      note: ownerBNote,
    });
    await ownerADevice1.expectNoEvent(150);
  });

  test('rejects unauthenticated SSE connections with 401', async () => {
    server = await startTestServer();
    const res = await fetch(`${server.baseUrl}/api/v1/notes/events`, {
      headers: { Accept: 'text/event-stream' },
    });
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toContain('Bearer');
  });

  test('does not replay missed Note Events when reconnecting with Last-Event-ID', async () => {
    const cfg = createTestConfig();
    const tokenManager = new LocalTokenManager({
      secret: cfg.jwtSecret,
      issuer: cfg.jwtIssuer,
      ttlMs: cfg.jwtTtlMs,
    });
    server = await startTestServer({ cfg, tokenManager });
    const token = (await tokenManager.issue({ userId: 'owner-a' })).accessToken;

    // Create a Note while no SSE stream is connected.
    const createRes = await fetch(`${server.baseUrl}/api/v1/notes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Created while disconnected' }),
    });
    expect(createRes.status).toBe(201);

    // Reconnect with Last-Event-ID: server has no replay store and sends no historical events.
    const stream = await openSse(server.baseUrl, token, { 'Last-Event-ID': '1' });
    openClients.push(stream);
    await stream.expectNoEvent(150);
  });

  test('keeps SSE streams open beyond WRITE_TIMEOUT and unsubscribes on disconnect', async () => {
    const cfg = createTestConfig({ writeTimeoutMs: 120 });
    const tokenManager = new LocalTokenManager({
      secret: cfg.jwtSecret,
      issuer: cfg.jwtIssuer,
      ttlMs: cfg.jwtTtlMs,
    });
    const eventBus = new InMemoryNoteEventBus();
    server = await startTestServer({ cfg, tokenManager, noteEventBus: eventBus });
    const token = (await tokenManager.issue({ userId: 'owner-a' })).accessToken;

    const stream = await openSse(server.baseUrl, token);
    openClients.push(stream);
    expect(eventBus.subscriberCount()).toBe(1);

    // Wait longer than WRITE_TIMEOUT (120ms) and verify the stream is still alive and receiving events.
    await new Promise((resolve) => setTimeout(resolve, 200));

    const createRes = await fetch(`${server.baseUrl}/api/v1/notes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'After write timeout' }),
    });
    expect(createRes.status).toBe(201);
    const created = await parseJsonResponse(createRes, noteResponseSchema);

    const received = await stream.nextEvent();
    expect(noteEventSchema.parse(JSON.parse(received.data))).toEqual({
      type: 'note.created',
      note: created,
    });

    await stream.close();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(eventBus.subscriberCount()).toBe(0);
  });
});
