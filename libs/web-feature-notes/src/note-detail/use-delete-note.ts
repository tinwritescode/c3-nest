import { deleteNoteMutation, listNotesQueryKey } from '@c3/api-contract/react-query';
import { useApiClient } from '@c3/web-data-access/api-client';
import { apiFailure } from '@c3/web-data-access/errors';
import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';

import { type NoteListCache, removeNoteFromList } from '../note-cache';

interface DeleteOptimisticContext {
  readonly previousLists: readonly (readonly [QueryKey, NoteListCache | undefined])[];
}

/**
 * Deletes a Note and removes it optimistically from cached Note lists, rolling back if the
 * server rejects the request (unless the Note was already deleted elsewhere with 404).
 */
export function useDeleteNote() {
  const client = useApiClient();
  const queryClient = useQueryClient();

  return useMutation({
    ...deleteNoteMutation({ client }),
    onMutate: async (variables): Promise<DeleteOptimisticContext> => {
      const listKey = listNotesQueryKey({ client });
      await queryClient.cancelQueries({ queryKey: listKey });

      const previousLists = queryClient.getQueriesData<NoteListCache>({ queryKey: listKey });

      queryClient.setQueriesData<NoteListCache>({ queryKey: listKey }, (current) =>
        removeNoteFromList(current, variables.path.id),
      );

      return { previousLists };
    },
    onError: (error, _variables, context) => {
      const listKey = listNotesQueryKey({ client });
      // If the Note is already gone on the server (404), keep it removed from cached lists.
      if (apiFailure(error)?.kind === 'not-found') {
        void queryClient.invalidateQueries({ queryKey: listKey });
        return;
      }
      for (const [queryKey, data] of context?.previousLists ?? []) {
        queryClient.setQueryData(queryKey, data);
      }
    },
    onSuccess: () => {
      const listKey = listNotesQueryKey({ client });
      void queryClient.invalidateQueries({ queryKey: listKey });
    },
  });
}
