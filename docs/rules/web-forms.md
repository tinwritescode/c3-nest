---
title: Web forms and mutations
description: Generated schemas with code point limits, 422 field mapping, idempotent creates, optimistic rollback and Draft persistence.
---

Forms live in `libs/web-feature-*`, validate with TanStack Form and the generated Zod schemas from `@c3/api-contract/zod`, and turn every mutation failure into an `ApiFailure`.

## generated-form-schema

Validate forms with TanStack Form and the generated schema from `@c3/api-contract/zod` (which counts string limits in Unicode code points via `maxCodePoints`). Never write a second schema by hand or set HTML `maxLength` on text inputs.

**Reason:** HTML `maxLength` and Zod's `.max()` count UTF-16 code units, so they reject emoji titles the API accepts. A hand-written schema drifts when the API changes.

**Enforcer:** `oxlint:c3/no-hand-written-contract`, `test:libs/web-feature-notes/src/create-note/create-note-form.spec.tsx#counts title and body limits in Unicode code points like the API`

**Bad**

```tsx
<Input maxLength={120} />
```

**Good**

```tsx
import { zCreateNoteBody } from '@c3/api-contract/zod';
import { revalidateLogic, useForm } from '@tanstack/react-form';

const form = useForm({
  defaultValues: { title: '', body: '' },
  validationLogic: revalidateLogic(),
  validators: { onDynamic: zCreateNoteBody },
});
```

## map-field-errors

When `apiFailure(error)` has `kind === 'invalid'`, map `failure.fields` (`body.<field>`) onto the matching form fields with `mapFieldErrors`, and show any unmapped entries at the top of the form. Clear a field's server error as soon as the Owner edits it.

**Reason:** Field errors belong next to the field the Owner must fix, and an error whose location does not match a field must never be silently dropped.

**Enforcer:** `test:libs/web-feature-notes/src/create-note/create-note-form.spec.tsx#maps 422 problem details to the matching fields`

**Bad**

```tsx
if (failure?.kind === 'invalid') {
  setBanner(failure.detail);
}
```

**Good**

```tsx
if (failure?.kind === 'invalid') {
  const mapped = mapFieldErrors(failure.fields, ['title', 'body'] as const);
  for (const [field, messages] of Object.entries(mapped.fields)) {
    form.setFieldMeta(field, (prev) => ({
      ...prev,
      errorMap: { ...prev.errorMap, onServer: messages },
    }));
  }
}
```

## idempotent-creates

Send an `Idempotency-Key` header on every create mutation. Reuse the same key when retrying unchanged input, and rotate to a new key whenever the Owner edits the Draft or after the create succeeds.

**Reason:** A retried or double-clicked save then replays the first Note instead of creating a duplicate, while an edited retry never collides with a different payload hash (`422`).

**Enforcer:** `test:apps/web-e2e/src/notes/create-note.spec.ts#a double-clicked or retried save sends one Idempotency-Key and creates only one Note`, `test:libs/web-feature-notes/src/create-note/create-note-form.spec.tsx#reuses the same Idempotency-Key on retry and rotates it after an edit`

**Bad**

```tsx
// Generates a new key on every click, so a retry creates a duplicate Note.
await createNote.mutateAsync({ body: value, headers: { 'Idempotency-Key': crypto.randomUUID() } });
```

**Good**

```tsx
const idempotencyKey = idempotencyKeyRef.current ?? crypto.randomUUID();
idempotencyKeyRef.current = idempotencyKey;
await createNote.mutateAsync({ body: value, headers: { 'Idempotency-Key': idempotencyKey } });
```

## optimistic-rollback

In an optimistic mutation, cancel and snapshot the affected queries in `onMutate`, restore every snapshot in `onError`, and tell the Owner why the save failed (with the request id when they cannot fix it, and never the API's `detail`). Keep the Draft in the form until `onSuccess`.

**Reason:** If a save fails, the screen must never leave behind a phantom Note or wipe out what the Owner typed.

**Enforcer:** `test:libs/web-feature-notes/src/create-note/create-note-form.spec.tsx#rolls back the optimistic Note and explains the failure with the request id on a 5xx`

**Bad**

```tsx
onMutate: (variables) => {
  form.reset();
  queryClient.setQueriesData({ queryKey: listNotesQueryKey({ client }) }, prepend(variables));
},
```

**Good**

```tsx
onMutate: async (variables) => {
  const listKey = listNotesQueryKey({ client });
  await queryClient.cancelQueries({ queryKey: listKey });
  const previous = queryClient.getQueriesData<NoteListCache>({ queryKey: listKey });
  queryClient.setQueriesData<NoteListCache>({ queryKey: listKey }, (current) =>
    prependNote(current, optimisticNote),
  );
  return { previous };
},
onError: (_error, _variables, context) => {
  for (const [queryKey, data] of context?.previous ?? []) {
    queryClient.setQueryData(queryKey, data);
  }
},
```

## persist-draft

Persist unsaved form values as a Draft on the device, parse what comes back from storage with Zod, restore it in an effect after mount (never during the initial render), and clear it once the save succeeds.

**Reason:** Reading `localStorage` during the first render causes a hydration mismatch with the server-rendered HTML, and unvalidated JSON from storage can crash the form.

**Enforcer:** `test:apps/web-e2e/src/notes/create-note.spec.ts#a Draft survives leaving and returning to the form, then clears once saved`

**Bad**

```tsx
const form = useForm({
  defaultValues: JSON.parse(localStorage.getItem('draft') ?? '{}'),
});
```

**Good**

```tsx
useEffect(() => {
  const saved = loadNoteDraft(draftKey);
  if (saved !== undefined) {
    form.reset({ title: saved.title, body: saved.body });
  }
}, [draftKey, form]);
```
