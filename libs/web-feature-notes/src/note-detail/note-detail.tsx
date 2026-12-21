import { getNoteOptions } from '@c3/api-contract/react-query';
import { useApiClient } from '@c3/web-data-access/api-client';
import { getLocale, m } from '@c3/web-i18n';
import { Skeleton } from '@c3/web-ui/skeleton';
import { useSuspenseQuery } from '@tanstack/react-query';

export interface NoteDetailProps {
  readonly noteId: string;
}

/** Displays a single Note loaded through the route loader and cached in TanStack Query. */
export function NoteDetail({ noteId }: NoteDetailProps) {
  const client = useApiClient();
  const locale = getLocale();
  const { data: note } = useSuspenseQuery(getNoteOptions({ client, path: { id: noteId } }));

  const dateFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const updatedText = formatTimestamp(note.updated_at, dateFormatter);
  const createdText = formatTimestamp(note.created_at, dateFormatter);

  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-col gap-2 border-b pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">{note.title}</h1>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span>{m.note_detail_version({ version: note.version })}</span>
          {updatedText ? (
            <time dateTime={note.updated_at}>{m.note_detail_updated({ date: updatedText })}</time>
          ) : null}
          {createdText && note.created_at !== note.updated_at ? (
            <time dateTime={note.created_at}>{m.note_detail_created({ date: createdText })}</time>
          ) : null}
        </div>
      </header>

      {note.body ? (
        <div className="text-sm/relaxed whitespace-pre-wrap">{note.body}</div>
      ) : (
        <p className="text-muted-foreground text-sm italic">{m.note_detail_empty_body()}</p>
      )}
    </article>
  );
}

/** Pending skeleton shown only when loading a Note exceeds the router's pending delay. */
export function NoteDetailPending() {
  return (
    <output aria-live="polite" aria-label={m.note_detail_loading()} className="flex flex-col gap-6">
      <span className="text-muted-foreground text-sm">{m.note_detail_loading()}</span>
      <div className="flex flex-col gap-2 border-b pb-4">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </output>
  );
}

function formatTimestamp(iso: string, formatter: Intl.DateTimeFormat): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : formatter.format(date);
}
