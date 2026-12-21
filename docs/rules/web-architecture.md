---
title: Web architecture
description: Routes compose, features own behaviour, loaders fill the query cache.
---

`apps/web` holds routes and what only a running app needs: environment, sign-in, error pages. Everything else is a library; `docs/rules/workspace.md` says which may import which.

## routes-compose

In `src/routes/`, a loader fills the query cache and the component renders features. Hooks, state, forms and requests belong in a `libs/web-feature-*` library.

**Reason:** A feature can then be tested without the router and placed on another page. Tickets that work side by side also change different files.

**Enforcer:** `oxlint:c3/route-files-compose`

**Bad**

```tsx
import { useState } from 'react';

function NotesPage() {
  const [filter, setFilter] = useState('');
  return <NoteTable filter={filter} onFilter={setFilter} />;
}
```

**Good**

```tsx
import { NoteList } from '@c3/web-feature-notes';
import { m } from '@c3/web-i18n';

function NotesPage() {
  return (
    <main>
      <h1>{m.notes_page_heading()}</h1>
      <NoteList />
    </main>
  );
}
```

## loader-fills-the-cache

Load what the page needs with the generated options and `staleTime: 'static'`. Read it in the feature with `useSuspenseQuery` and the same options.

**Reason:** The server then sends the page with its data, and the browser starts from that data without asking again. `'static'` keeps cached data on navigation, and the component refetches it when it is stale.

**Enforcer:** `test:apps/web-e2e/src/notes/list-notes.spec.ts#the browser takes over without asking the API again, then keeps the list fresh`

**Bad**

```tsx
export const Route = createFileRoute('/notes/')({
  loader: async ({ context }) => ({ notes: await listNotes({ client: context.api }) }),
});
```

**Good**

```tsx
export const Route = createFileRoute('/notes/')({
  loader: async ({ context: { api, queryClient } }) => {
    await queryClient.query({ ...listNotesOptions({ client: api }), staleTime: 'static' });
  },
});
```
