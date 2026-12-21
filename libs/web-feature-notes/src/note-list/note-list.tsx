import { listNotesOptions } from '@c3/api-contract/react-query';
import { useApiClient } from '@c3/web-data-access/api-client';
import { m } from '@c3/web-i18n';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@c3/web-ui/empty';
import { Item, ItemContent, ItemDescription, ItemGroup } from '@c3/web-ui/item';
import { useSuspenseQuery } from '@tanstack/react-query';

/** The first page of the Owner's Notes, in the order the API gives. */
export function NoteList() {
  const client = useApiClient();
  const { data } = useSuspenseQuery(listNotesOptions({ client }));

  if (data.items.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>{m.note_list_empty_title()}</EmptyTitle>
          <EmptyDescription>{m.note_list_empty_description()}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <ItemGroup className="gap-3">
      {data.items.map((note) => (
        <Item key={note.id} variant="outline" asChild>
          <li>
            <ItemContent>
              <h2 className="text-sm font-medium">{note.title}</h2>
              {note.body ? <ItemDescription>{note.body}</ItemDescription> : null}
            </ItemContent>
          </li>
        </Item>
      ))}
    </ItemGroup>
  );
}
