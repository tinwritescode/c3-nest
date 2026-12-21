import type { CursorNotePageResponseDto, NoteEventDto, NoteResponseDto } from '@c3/api-contract';
import { getNoteQueryKey, listNotesQueryKey } from '@c3/api-contract/react-query';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import type { ApiClient } from '../api-client';

type NoteListCache =
  | CursorNotePageResponseDto
  | InfiniteData<CursorNotePageResponseDto, string | undefined>;

function isInfiniteNotePages(
  value: NoteListCache,
): value is InfiniteData<CursorNotePageResponseDto, string | undefined> {
  return 'pages' in value;
}

function findNoteInList(current: NoteListCache, noteId: string): NoteResponseDto | undefined {
  if (isInfiniteNotePages(current)) {
    for (const page of current.pages) {
      const found = page.items.find((item) => item.id === noteId);
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  }
  return current.items.find((item) => item.id === noteId);
}

function applyCreatedToList(
  current: NoteListCache | undefined,
  note: NoteResponseDto,
): NoteListCache | undefined {
  if (current === undefined) {
    return current;
  }
  const existing = findNoteInList(current, note.id);
  if (existing !== undefined) {
    if (existing.version >= note.version) {
      return current;
    }
    return applyUpdatedToList(current, note);
  }
  if (isInfiniteNotePages(current)) {
    const [firstPage, ...restPages] = current.pages;
    if (firstPage === undefined) {
      return current;
    }
    return {
      ...current,
      pages: [{ ...firstPage, items: [note, ...firstPage.items] }, ...restPages],
    };
  }
  return { ...current, items: [note, ...current.items] };
}

function applyUpdatedToList(
  current: NoteListCache | undefined,
  note: NoteResponseDto,
): NoteListCache | undefined {
  if (current === undefined) {
    return current;
  }
  const existing = findNoteInList(current, note.id);
  if (existing === undefined || existing.version >= note.version) {
    return current;
  }
  const mapItem = (item: NoteResponseDto) => (item.id === note.id ? note : item);
  if (isInfiniteNotePages(current)) {
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        items: page.items.map(mapItem),
      })),
    };
  }
  return { ...current, items: current.items.map(mapItem) };
}

function applyDeletedToList(
  current: NoteListCache | undefined,
  noteId: string,
): NoteListCache | undefined {
  if (current === undefined) {
    return current;
  }
  if (findNoteInList(current, noteId) === undefined) {
    return current;
  }
  const keepItem = (item: NoteResponseDto) => item.id !== noteId;
  if (isInfiniteNotePages(current)) {
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        items: page.items.filter(keepItem),
      })),
    };
  }
  return { ...current, items: current.items.filter(keepItem) };
}

/**
 * Applies a live Note Event to cached Note list and detail queries.
 * Ignores events whose Note Version is already present in the cache so out-of-order
 * or echoed events from this device never overwrite newer data or trigger churn.
 */
export function applyNoteEvent(
  queryClient: QueryClient,
  client: ApiClient,
  event: NoteEventDto,
): void {
  const listKey = listNotesQueryKey({ client });

  switch (event.type) {
    case 'note.created': {
      queryClient.setQueriesData<NoteListCache>({ queryKey: listKey }, (current) =>
        applyCreatedToList(current, event.note),
      );
      const detailKey = getNoteQueryKey({ client, path: { id: event.note.id } });
      const existingDetail = queryClient.getQueryData<NoteResponseDto>(detailKey);
      if (existingDetail !== undefined && existingDetail.version < event.note.version) {
        queryClient.setQueryData<NoteResponseDto>(detailKey, event.note);
      }
      return;
    }

    case 'note.updated': {
      queryClient.setQueriesData<NoteListCache>({ queryKey: listKey }, (current) =>
        applyUpdatedToList(current, event.note),
      );
      const detailKey = getNoteQueryKey({ client, path: { id: event.note.id } });
      const existingDetail = queryClient.getQueryData<NoteResponseDto>(detailKey);
      if (existingDetail !== undefined && existingDetail.version < event.note.version) {
        queryClient.setQueryData<NoteResponseDto>(detailKey, event.note);
      }
      return;
    }

    case 'note.deleted': {
      queryClient.setQueriesData<NoteListCache>({ queryKey: listKey }, (current) =>
        applyDeletedToList(current, event.note_id),
      );
      const detailKey = getNoteQueryKey({ client, path: { id: event.note_id } });
      const detailQuery = queryClient.getQueryCache().find({ queryKey: detailKey, exact: true });
      // Only evict unobserved detail queries; an active detail view (e.g. an open Draft editor)
      // reacts via `useNoteEventListener` so we never unmount unsaved edits with a sudden 404.
      if (detailQuery !== undefined && detailQuery.getObserversCount() === 0) {
        queryClient.removeQueries({ queryKey: detailKey, exact: true });
      }
      return;
    }

    default: {
      const _exhaustive: never = event;
      throw new Error(`unhandled note event: ${String(_exhaustive)}`);
    }
  }
}
