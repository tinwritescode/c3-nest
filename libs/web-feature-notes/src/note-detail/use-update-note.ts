import { type NoteResponseDto, updateNote } from '@c3/api-contract';
import { getNoteQueryKey, listNotesQueryKey } from '@c3/api-contract/react-query';
import { useApiClient } from '@c3/web-data-access/api-client';
import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';

import { type NoteListCache, updateNoteInList } from '../note-cache';

export interface UpdateNoteVariables {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  /** Required RFC 9110 `If-Match` precondition: strong ETag (e.g. `"1"`) or `"*"` after Overwrite confirmation. */
  readonly ifMatch: string;
}

interface UpdateOptimisticContext {
  readonly noteKey: QueryKey;
  readonly previousNote: NoteResponseDto | undefined;
  readonly previousLists: readonly (readonly [QueryKey, NoteListCache | undefined])[];
}

/**
 * Updates a Note with a mandatory `If-Match` header, applying optimistic cache updates across
 * the detail view and Note lists and rolling back every snapshot on failure (including 412/409/404).
 */
export function useUpdateNote() {
  const client = useApiClient();
  const queryClient = useQueryClient();

  return useMutation<NoteResponseDto, Error, UpdateNoteVariables, UpdateOptimisticContext>({
    mutationFn: async ({ id, title, body, ifMatch }) => {
      const { data } = await updateNote({
        client,
        path: { id },
        body: { title, body },
        headers: { 'If-Match': ifMatch },
        throwOnError: true,
      });
      return data;
    },
    onMutate: async (variables): Promise<UpdateOptimisticContext> => {
      const noteKey = getNoteQueryKey({ client, path: { id: variables.id } });
      const listKey = listNotesQueryKey({ client });

      await Promise.all([
        queryClient.cancelQueries({ queryKey: noteKey }),
        queryClient.cancelQueries({ queryKey: listKey }),
      ]);

      const previousNote = queryClient.getQueryData<NoteResponseDto>(noteKey);
      const previousLists = queryClient.getQueriesData<NoteListCache>({ queryKey: listKey });

      if (previousNote !== undefined) {
        const optimisticNote: NoteResponseDto = {
          ...previousNote,
          title: variables.title.trim(),
          body: variables.body.trim(),
        };
        queryClient.setQueryData<NoteResponseDto>(noteKey, optimisticNote);
        queryClient.setQueriesData<NoteListCache>({ queryKey: listKey }, (current) =>
          updateNoteInList(current, optimisticNote),
        );
      }

      return { noteKey, previousNote, previousLists };
    },
    onError: (_error, _variables, context) => {
      if (context === undefined) {
        return;
      }
      queryClient.setQueryData(context.noteKey, context.previousNote);
      for (const [queryKey, data] of context.previousLists) {
        queryClient.setQueryData(queryKey, data);
      }
    },
    onSuccess: (updated) => {
      const noteKey = getNoteQueryKey({ client, path: { id: updated.id } });
      const listKey = listNotesQueryKey({ client });
      queryClient.setQueryData<NoteResponseDto>(noteKey, updated);
      queryClient.setQueriesData<NoteListCache>({ queryKey: listKey }, (current) =>
        updateNoteInList(current, updated),
      );
      void queryClient.invalidateQueries({ queryKey: listKey });
    },
  });
}
