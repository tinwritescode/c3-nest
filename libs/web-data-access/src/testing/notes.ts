import type { CursorNotePageResponseDto, NoteResponseDto } from '@c3/api-contract';

/** A Note as the API returns it; pass the fields the test is about. */
export function aNote(fields: Partial<NoteResponseDto> = {}): NoteResponseDto {
  return {
    id: crypto.randomUUID(),
    owner_id: 'owner-1',
    title: 'A Note',
    body: '',
    version: 1,
    created_at: '2026-01-01T09:00:00.000Z',
    updated_at: '2026-01-01T09:00:00.000Z',
    ...fields,
  };
}

/** One page of the Notes list; the last one unless `page` says there is more. */
export function aNotePage(
  items: NoteResponseDto[],
  page: Partial<CursorNotePageResponseDto> = {},
): CursorNotePageResponseDto {
  return { items, has_more: false, limit: 20, ...page };
}
