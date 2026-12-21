---
title: Workspace
description: Project tags and import direction, AGENTS.md files, formatting and commit messages.
---

These rules apply to every project.

## project-tags

Give every project exactly one scope and one type, in its `package.json` `nx` field or its `project.json`.

| Tag                | A project that                                                   |
| ------------------ | ---------------------------------------------------------------- |
| `scope:web`        | runs only in the web app                                         |
| `scope:api`        | runs only in the API or the Go engine                            |
| `scope:shared`     | serves both sides, or the repo itself                            |
| `type:app`         | is run or deployed, including E2E projects                       |
| `type:feature`     | composes one use case: its components, forms and hooks           |
| `type:data-access` | talks to the API or storage: clients, query options, error types |
| `type:ui`          | shows what its props say, and fetches nothing                    |
| `type:util`        | holds pure helpers and config                                    |

Name a library's folder after its tags, and its package after the folder: `libs/web-feature-notes` is `@c3/web-feature-notes`, with `scope:web` and `type:feature`. Libraries sit directly in `libs/`, where Bun and the Dockerfiles look for them.

**Reason:** `module-boundaries` reads the tags. A project without them cannot import anything, and one with two types passes checks meant to stop it.

**Enforcer:** `test:tools/rules/test/workspace.spec.ts#every project has one scope and one type`

**Bad**

```json
{ "name": "@c3/web-ui", "nx": { "tags": ["ui"] } }
```

**Good**

```json
{ "name": "@c3/web-ui", "nx": { "tags": ["scope:web", "type:ui"] } }
```

## module-boundaries

Import another project only when both its scope and its type allow it. This table is the whole matrix; the enforcing test reads it from here.

| From               | May import                                                 |
| ------------------ | ---------------------------------------------------------- |
| `scope:web`        | `scope:web`, `scope:shared`                                |
| `scope:api`        | `scope:api`, `scope:shared`                                |
| `scope:shared`     | `scope:shared`                                             |
| `type:app`         | `type:feature`, `type:data-access`, `type:ui`, `type:util` |
| `type:feature`     | `type:data-access`, `type:ui`, `type:util`                 |
| `type:data-access` | `type:data-access`, `type:util`                            |
| `type:ui`          | `type:ui`, `type:util`                                     |
| `type:util`        | `type:util`                                                |

When two features meet on one screen, the route in the app composes them and passes one into the other as a prop. When a UI component needs data, the feature fetches it and passes it down.

Import a project by its package name; a relative path into another project fails too.

**Reason:** Code that only points downwards can be tested, reused and deleted one project at a time. The web app reaches the API over HTTP and the generated contract, never through its source.

**Enforcer:** `oxlint:@nx/enforce-module-boundaries`, `test:tools/oxc/test/module-boundaries.spec.ts#%s imports follow docs/rules/workspace.md`

**Bad**

```tsx
// libs/web-ui/src/note-list.tsx
import { listNotesOptions } from '@c3/api-contract/react-query';

export function NoteList() {
  const { data } = useQuery(listNotesOptions());
  return <List items={data?.items ?? []} />;
}
```

**Good**

```tsx
// libs/web-feature-notes/src/note-list.tsx
import { listNotesOptions } from '@c3/api-contract/react-query';
import { List } from '@c3/web-ui';

export function NoteList() {
  const { data } = useSuspenseQuery(listNotesOptions());
  return <List items={data.items} />;
}
```
