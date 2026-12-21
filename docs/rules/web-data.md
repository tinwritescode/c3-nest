---
title: Web data and errors
description: Query defaults, one error type, and what an error page shows.
---

The client, the error type and the query defaults live in `libs/web-data-access`.

## one-error-type

Turn a caught error into an `ApiFailure` with `apiFailure(error)`, and `switch` on its `kind`. Never read a status code or a problem body in a component.

**Reason:** Every failure of the API, a proxy or the network has one shape. A new kind breaks the build at each place that must handle it.

**Enforcer:** `oxlint:typescript/switch-exhaustiveness-check`, `test:libs/web-data-access/src/errors/api-error.browser.spec.ts#reads an HTML error from a proxy as a server failure`

**Bad**

```ts
if ((error as { status?: number }).status === 412) {
  showConflict();
}
```

**Good**

```ts
const failure = apiFailure(error);
if (failure?.kind === 'conflict') {
  showConflict();
}
```

## request-id-on-failure

When a request fails in a way the Owner cannot fix, show its request id. Do not show the API's `detail`.

**Reason:** The id leads straight to the API's log line. The detail is written for developers and may describe the inside of the system.

**Enforcer:** `test:apps/web/src/errors/route-error.spec.tsx#a 5xx shows the request id to report, and nothing the API said`

**Bad**

```tsx
<p>{failure.detail}</p>
```

**Good**

```tsx
<ErrorPage title={title} description={description} requestId={failure.requestId} />
```

## query-defaults

Set query defaults only in `createQueryClient`. A query that needs another value says why next to the override.

**Reason:** Stale time, retries and refetching decide how fresh every screen is and how hard a failing API is hit. The answer should be in one file.

**Enforcer:** `manual`

**Bad**

```ts
useSuspenseQuery({ ...listNotesOptions({ client }), staleTime: 0, retry: 10 });
```

**Good**

```ts
// The job changes every second while it runs.
useQuery({ ...getImportOptions({ client, path: { id } }), refetchInterval: 1000 });
```
