import type { NoteResponseDto } from '@c3/api-contract';
import { createNoteMutation, listNotesQueryKey } from '@c3/api-contract/react-query';
import { useApiClient } from '@c3/web-data-access/api-client';
import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';

import { type NoteListCache, prependNoteToList, replaceOptimisticNoteInList } from '../note-cache';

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
        prependNoteToList(current, optimisticNote),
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
        replaceOptimisticNoteInList(current, context.optimisticId, created),
      );
      void queryClient.invalidateQueries({ queryKey: listKey });
    },
  });
}
