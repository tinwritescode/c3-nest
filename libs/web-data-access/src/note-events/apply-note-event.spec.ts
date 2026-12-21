import type { CursorNotePageResponseDto, NoteResponseDto } from '@c3/api-contract';
import {
  getNoteOptions,
  getNoteQueryKey,
  listNotesInfiniteQueryKey,
  listNotesQueryKey,
} from '@c3/api-contract/react-query';
import { type InfiniteData, QueryObserver } from '@tanstack/react-query';
import { describe, expect, test } from 'vitest';

import { aNote, aNotePage } from '../testing/notes';
import { createTestClients } from '../testing/test-clients';

import { applyNoteEvent } from './apply-note-event';

describe('applyNoteEvent', () => {
  test('applies note.created to cached lists and ignores duplicate ids at the same or older Note Version', () => {
    const { api, queryClient } = createTestClients();
    const existing = aNote({ title: 'Existing', version: 1 });
    const incoming = aNote({ title: 'Created on phone', version: 1 });

    const listKey = listNotesInfiniteQueryKey({ client: api });
    const initialPages: InfiniteData<CursorNotePageResponseDto, string | undefined> = {
      pages: [aNotePage([existing])],
      pageParams: [undefined],
    };
    queryClient.setQueryData(listKey, initialPages);

    applyNoteEvent(queryClient, api, { type: 'note.created', note: incoming });

    const afterCreate = queryClient.getQueryData<typeof initialPages>(listKey);
    expect(afterCreate?.pages[0]?.items.map((item) => item.id)).toEqual([incoming.id, existing.id]);
    expect(
      queryClient.getQueryData<NoteResponseDto>(
        getNoteQueryKey({ client: api, path: { id: incoming.id } }),
      ),
    ).toEqual(incoming);

    // Echoed note.created for an already-cached Note Version is ignored (preserves reference).
    applyNoteEvent(queryClient, api, { type: 'note.created', note: incoming });
    expect(queryClient.getQueryData<typeof initialPages>(listKey)).toBe(afterCreate);
  });

  test('ignores note.updated events whose Note Version is already in the cache', () => {
    const { api, queryClient } = createTestClients();
    const noteV2 = aNote({ title: 'Current title (v2)', body: 'v2 body', version: 2 });
    const listKey = listNotesInfiniteQueryKey({ client: api });
    const detailKey = getNoteQueryKey({ client: api, path: { id: noteV2.id } });

    const initialList: InfiniteData<CursorNotePageResponseDto, string | undefined> = {
      pages: [aNotePage([noteV2])],
      pageParams: [undefined],
    };
    queryClient.setQueryData(listKey, initialList);
    queryClient.setQueryData(detailKey, noteV2);

    // Same version (2) is ignored.
    applyNoteEvent(queryClient, api, {
      type: 'note.updated',
      note: { ...noteV2, title: 'Echoed v2' },
    });
    expect(queryClient.getQueryData<NoteResponseDto>(detailKey)).toBe(noteV2);
    expect(queryClient.getQueryData<typeof initialList>(listKey)).toBe(initialList);

    // Older version (1) is ignored.
    applyNoteEvent(queryClient, api, {
      type: 'note.updated',
      note: { ...noteV2, title: 'Stale v1', version: 1 },
    });
    expect(queryClient.getQueryData<NoteResponseDto>(detailKey)).toBe(noteV2);
    expect(queryClient.getQueryData<typeof initialList>(listKey)).toBe(initialList);

    // Newer version (3) is applied to both detail and list caches.
    const noteV3: NoteResponseDto = { ...noteV2, title: 'Newer v3', version: 3 };
    applyNoteEvent(queryClient, api, { type: 'note.updated', note: noteV3 });

    expect(queryClient.getQueryData<NoteResponseDto>(detailKey)).toEqual(noteV3);
    expect(queryClient.getQueryData<typeof initialList>(listKey)?.pages[0]?.items[0]).toEqual(
      noteV3,
    );
  });

  test('applies note.deleted to cached lists and removes unobserved detail caches without evicting active observers', () => {
    const { api, queryClient } = createTestClients();
    const unobserved = aNote({ title: 'Unobserved note' });
    const observed = aNote({ title: 'Observed note' });

    const singleListKey = listNotesQueryKey({ client: api });
    const unobservedKey = getNoteQueryKey({ client: api, path: { id: unobserved.id } });
    const observedKey = getNoteQueryKey({ client: api, path: { id: observed.id } });

    queryClient.setQueryData(singleListKey, aNotePage([unobserved, observed]));
    queryClient.setQueryData(unobservedKey, unobserved);
    queryClient.setQueryData(observedKey, observed);

    const observer = new QueryObserver(
      queryClient,
      getNoteOptions({ client: api, path: { id: observed.id } }),
    );
    const unsubscribe = observer.subscribe(() => {});

    try {
      applyNoteEvent(queryClient, api, { type: 'note.deleted', note_id: unobserved.id });
      applyNoteEvent(queryClient, api, { type: 'note.deleted', note_id: observed.id });

      expect(queryClient.getQueryData<CursorNotePageResponseDto>(singleListKey)?.items).toEqual([]);
      expect(queryClient.getQueryData(unobservedKey)).toBeUndefined();
      // Active detail observer keeps its cached data so an open Draft editor is not unmounted.
      expect(queryClient.getQueryData<NoteResponseDto>(observedKey)).toEqual(observed);
    } finally {
      unsubscribe();
    }
  });
});
