import { getNoteOptions } from '@c3/api-contract/react-query';
import { apiFailure } from '@c3/web-data-access/errors';
import { NoteDetail, NoteDetailPending } from '@c3/web-feature-notes';
import { m } from '@c3/web-i18n';
import { Button } from '@c3/web-ui/button';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { z } from 'zod';

import { notePreview, pageHead } from '../../seo/page-head';

const noteIdSchema = z.uuid();

export const Route = createFileRoute('/notes/$noteId')({
  loader: async ({ context: { api, queryClient }, params: { noteId } }) => {
    if (!noteIdSchema.safeParse(noteId).success) {
      throw notFound();
    }
    try {
      return await queryClient.query({
        ...getNoteOptions({ client: api, path: { id: noteId } }),
        staleTime: 'static',
      });
    } catch (error) {
      const failure = apiFailure(error);
      if (failure?.kind === 'not-found' || failure?.kind === 'invalid') {
        throw notFound();
      }
      throw error;
    }
  },
  head: ({ loaderData }) =>
    pageHead({
      title: loaderData
        ? m.note_page_title({ title: loaderData.title })
        : m.note_page_not_found_title(),
      description: notePreview(loaderData?.body) || m.note_page_description(),
      type: 'article',
    }),
  pendingComponent: NotePagePending,
  component: NotePage,
});

function NotePage() {
  const { noteId } = Route.useParams();
  const navigate = Route.useNavigate();

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-10">
      <div>
        <Button asChild variant="link" className="h-auto px-0">
          <Link to="/notes">{m.note_page_back()}</Link>
        </Button>
      </div>
      <NoteDetail
        key={noteId}
        noteId={noteId}
        onDeleted={async () => {
          await navigate({ to: '/notes', replace: true });
        }}
        onSavedAsNewNote={async (created) => {
          await navigate({
            to: '/notes/$noteId',
            params: { noteId: created.id },
            replace: true,
          });
        }}
      />
    </main>
  );
}

function NotePagePending() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-10">
      <div>
        <Button asChild variant="link" className="h-auto px-0">
          <Link to="/notes">{m.note_page_back()}</Link>
        </Button>
      </div>
      <NoteDetailPending />
    </main>
  );
}
