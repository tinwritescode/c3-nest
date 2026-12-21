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

## stop-polling-terminal-jobs

Poll a background job with a `refetchInterval` function that returns `false` once the job reaches a terminal state (`completed` or `failed`) or the query errors out, and invalidate affected lists when it completes.

**Reason:** A constant polling interval keeps calling the API after the job has finished or failed, wasting quota on idle tabs, and forgetting to invalidate leaves the Owner staring at a stale Note list.

**Enforcer:** `test:libs/web-feature-import/src/note-import/note-import.spec.tsx#polls until completed, stops polling, and refreshes the Note list`, `test:libs/web-feature-import/src/note-import/note-import.spec.tsx#shows the API reason when a Note Import Job fails and stops polling`

**Bad**

```ts
useQuery({
  ...getNoteImportJobOptions({ client, path: { id } }),
  refetchInterval: 1000,
});
```

**Good**

```ts
useQuery({
  ...getNoteImportJobOptions({ client, path: { id } }),
  // Stop polling once the Note Import Job completes, fails, or errors out.
  refetchInterval: (query) => nextImportPollInterval(query),
});
```

## resume-background-job

Persist the active background job id in browser storage and read it through an SSR-safe store (`useSyncExternalStore` with a `null` server snapshot) so leaving and returning to the page resumes tracking the same job without hydration mismatches.

**Reason:** Keeping the job id only in component state loses track of a running Note Import Job the moment the Owner navigates away or reloads; reading `localStorage` during render breaks SSR hydration.

**Enforcer:** `test:apps/web-e2e/src/notes/import-notes.spec.ts#returning to the import page resumes tracking the same job`

**Bad**

```tsx
const [jobId, setJobId] = useState<string | null>(() => localStorage.getItem('job-id'));
```

**Good**

```tsx
const storedJobId = useStoredImportJobId();
const activeJobId = initialJobId ?? storedJobId;
```

## stream-exports-without-buffering

Stream bulk exports with `parseAs: 'stream'` and write each chunk as it arrives to a disk-backed Origin Private File System sink (`FileSystemWritableFileStream`), falling back to a `Blob` only when OPFS is unavailable. Never buffer the full CSV in memory with `parseAs: 'text'` or `parseAs: 'blob'`.

**Reason:** Buffering a large Note Export in JavaScript memory spikes tab RAM and withholds progress until the entire file has finished downloading.

**Enforcer:** `test:libs/web-feature-export/src/note-export/stream-note-export.browser.spec.ts#streams chunks to the sink incrementally without buffering the whole CSV`, `test:libs/web-feature-export/src/note-export/note-export.spec.tsx#streams chunks with live progress and triggers a CSV download`

**Bad**

```ts
const { data } = await exportNotesCsv({ client, parseAs: 'text', throwOnError: true });
triggerFileDownload(new Blob([data], { type: 'text/csv' }), 'notes.csv');
```

**Good**

```ts
const { response } = await exportNotesCsv({
  client,
  parseAs: 'stream',
  signal,
  throwOnError: true,
});
const sink = await openExportFileSink();
```

## abort-cancelled-streams

Pass an `AbortSignal` into every streaming request and wire its `abort` event to cancel the active `ReadableStreamDefaultReader`, abort and delete any partial file on disk, and skip triggering a download.

**Reason:** Ignoring cancellation leaves the API and Go engine streaming rows after the Owner clicked Cancel and risks leaking partial temporary files in OPFS or saving a truncated CSV.

**Enforcer:** `test:libs/web-feature-export/src/note-export/note-export.spec.tsx#cancelling an in-flight export aborts the request and downloads nothing`

**Bad**

```ts
const { response } = await exportNotesCsv({ client, parseAs: 'stream', throwOnError: true });
// No AbortSignal passed; cancelling the UI leaves the HTTP stream running.
```

**Good**

```ts
const controller = new AbortController();
const result = await streamNoteExport({ client, signal: controller.signal });
// Clicking Cancel calls controller.abort(), which aborts fetch and deletes the partial OPFS file.
```
