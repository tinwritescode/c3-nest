import { listNotesOptions } from '@c3/api-contract/react-query';
import { NoteList } from '@c3/web-feature-notes';
import { m } from '@c3/web-i18n';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/notes/')({
  loader: async ({ context: { api, queryClient } }) => {
    await queryClient.query({ ...listNotesOptions({ client: api }), staleTime: 'static' });
  },
  head: () => ({ meta: [{ title: m.notes_page_title() }] }),
  component: NotesPage,
});

function NotesPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">{m.notes_page_heading()}</h1>
      <NoteList />
    </main>
  );
}
