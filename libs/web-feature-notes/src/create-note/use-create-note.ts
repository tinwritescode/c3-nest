import type { CursorNotePageResponseDto, NoteResponseDto } from '@c3/api-contract';
import { createNoteMutation, listNotesQueryKey } from '@c3/api-contract/react-query';
import { useApiClient } from '@c3/web-data-access/api-client';
import {
  type InfiniteData,
  type QueryKey,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';

type NoteListCache =
  | CursorNotePageResponseDto
  | InfiniteData<CursorNotePageResponseDto, string | undefined>;

interface OptimisticContext {
  readonly previous: readonly (readonly [QueryKey, NoteListCache | undefined])[];
  readonly optimisticId: string;
}

/**
 * Creates a Note with an `Idempotency-Key`, inserting it optimistically at the top of cached
 * Note lists (both single-page and infinite queries) and rolling back cleanly if the request fails.
 */
export function useCreateNote() {
  const client = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    ...createNoteMutation({ client }),
    onMutate: async (variables): Promise<OptimisticContext> => {
      const listKey = listNotesQueryKey({ client });
      await queryClient.cancelQueries({ queryKey: listKey });

      const previous = queryClient.getQueriesData<NoteListCache>({
        queryKey: listKey,
      });

      const keySuffix = variables.headers?.['Idempotency-Key'] ?? crypto.randomUUID();
      const optimisticId = `optimistic-${keySuffix}`;
      const now = new Date().toISOString();
      const optimisticNote: NoteResponseDto = {
        id: optimisticId,
        owner_id: '',
        title: variables.body.title.trim(),
        body: (variables.body.body ?? '').trim(),
        version: 1,
        created_at: now,
        updated_at: now,
      };

      queryClient.setQueriesData<NoteListCache>({ queryKey: listKey }, (current) =>
        prependNote(current, optimisticNote),
      );

      return { previous, optimisticId };
    },
    onError: (_error, _variables, context) => {
      for (const [queryKey, data] of context?.previous ?? []) {
        queryClient.setQueryData(queryKey, data);
      }
    },
    onSuccess: (created, _variables, context) => {
      const listKey = listNotesQueryKey({ client });
      queryClient.setQueriesData<NoteListCache>({ queryKey: listKey }, (current) =>
        replaceNote(current, context.optimisticId, created),
      );
      void queryClient.invalidateQueries({ queryKey: listKey });
    },
  });
}

function isInfiniteNotePages(
  value: NoteListCache,
): value is InfiniteData<CursorNotePageResponseDto, string | undefined> {
  return 'pages' in value;
}

function prependNote(
  current: NoteListCache | undefined,
  note: NoteResponseDto,
): NoteListCache | undefined {
  if (current === undefined) {
    return current;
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

function replaceNote(
  current: NoteListCache | undefined,
  optimisticId: string,
  created: NoteResponseDto,
): NoteListCache | undefined {
  if (current === undefined) {
    return current;
  }
  const keepItem = (item: NoteResponseDto) => item.id !== optimisticId && item.id !== created.id;
  if (isInfiniteNotePages(current)) {
    const [firstPage, ...restPages] = current.pages;
    if (firstPage === undefined) {
      return current;
    }
    const nextPages: CursorNotePageResponseDto[] = [
      { ...firstPage, items: [created, ...firstPage.items.filter(keepItem)] },
    ];
    for (const page of restPages) {
      nextPages.push({ ...page, items: page.items.filter(keepItem) });
    }
    return {
      ...current,
      pages: nextPages,
    };
  }
  return { ...current, items: [created, ...current.items.filter(keepItem)] };
}
