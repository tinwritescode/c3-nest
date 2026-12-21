---
title: API over HTTP
description: Surface tags, wire parity with Go C3 and documented problem responses.
---

## surface-tag

Mark every operation with `@CoreApi()` or `@TsExtension()`, exactly one. The C3 Core API is frozen, so a new operation is a C3 TS Extension (ADR 0007).

**Reason:** The parity script compares only the C3 Core API. An untagged operation is checked by nobody, and a wrongly tagged one fails parity.

**Enforcer:** `test:apps/api/src/openapi-document.spec.ts#tags every operation as exactly one of C3 Core API and C3 TS Extension`

**Bad**

```ts
@Get('export.csv')
exportCsv() {}
```

**Good**

```ts
@Get('export.csv')
@TsExtension()
exportCsv() {}
```

## core-parity

Keep C3 Core API operations identical to Go C3 on the wire: status, headers, body and problem details. Put a new capability in a C3 TS Extension instead.

**Reason:** Clients can switch between the two servers. A change to the shared contract starts in Go C3.

**Enforcer:** `ci:parity#Compare the C3 Core API with Go C3`

**Bad**

```ts
// GET /api/v1/notes/{id} is a C3 Core API operation
return { ...toNoteJson(note), attachments };
```

**Good**

```ts
@Get(':id/attachments')
@TsExtension()
listAttachments() {}
```

## problem-responses

List the problem statuses a handler raises with `@ApiProblemResponses(...)`. Statuses every request can meet, such as 401, 429 and 500, are added for you. When you add a status, add a request that triggers it to the enforcing test.

**Reason:** The generated client types errors from this list. An undocumented status reaches the web app as an unknown error.

**Enforcer:** `test:apps/api/src/openapi-document.spec.ts#reads, writes and client errors`, `test:apps/api/src/openapi-document.spec.ts#server failures and timeouts`

**Bad**

```ts
@Get()
@CoreApi()
list() {
  throw new ProblemDetailsException({ status: HttpStatus.BAD_REQUEST, detail: 'invalid cursor' });
}
```

**Good**

```ts
@Get()
@CoreApi()
@ApiProblemResponses(HttpStatus.BAD_REQUEST)
list() {
  throw new ProblemDetailsException({ status: HttpStatus.BAD_REQUEST, detail: 'invalid cursor' });
}
```
