import { OfflineSyncConflictHost } from '@c3/web-feature-notes';
import { createFileRoute, Outlet } from '@tanstack/react-router';

import { requireSignedIn } from '../../auth/route-guard';

export const Route = createFileRoute('/notes')({
  beforeLoad: ({ context, location }) => requireSignedIn({ context, location }),
  component: NotesLayout,
});

function NotesLayout() {
  const navigate = Route.useNavigate();

  return (
    <>
      <Outlet />
      <OfflineSyncConflictHost
        onOpenNote={async (noteId) => {
          await navigate({ to: '/notes/$noteId', params: { noteId } });
        }}
      />
    </>
  );
}
