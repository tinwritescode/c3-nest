# AGENTS.md

Rules for agents working in this repo. The full rule system (per-project AGENTS.md, `docs/rules/`) lands in a later ticket.

## Workspace

Nx 24 monorepo on Bun workspaces; local Nx cache only (no Nx Cloud).

- Projects: `api` (`apps/api`, NestJS + Prisma), `go-engine` (`apps/go-engine`, via `@nx-go/nx-go` and `go.work`), `docs` (`apps/docs`, Starlight), `oxc` (`tools/oxc`, local lint rules), `api-contract` (`libs/api-contract`, the web's generated API client). New libraries go under `libs/`.
- Tag every project by scope (`scope:web`, `scope:api`, `scope:shared`) and type (`type:app`, `type:feature`, `type:data-access`, `type:ui`, `type:util`), in its `package.json` `nx` field or `project.json`.
- Run work through Nx: `bunx nx run <project>:<target>`, `bunx nx affected -t lint typecheck test build` (what CI runs, plus `lint:eslint`). `bunx nx show project <name>` lists a project's targets.
- The API owns the contract (ADR 0003): after changing an endpoint or DTO, run `bunx nx run api-contract:generate` and commit the result. Never edit `libs/api-contract/src/generated`, and never write API types, API schemas or query keys by hand; see `libs/api-contract/README.md`.
- Tag every API operation with `@CoreApi()` (same wire behaviour as Go C3, compared by `api:prove:parity`) or `@TsExtension()` (ADR 0007), and declare the problem statuses its handler raises with `@ApiProblemResponses(...)`.
- Postgres-backed tests run when `TEST_DATABASE_URL` is set; use a throwaway Postgres 16 on a random free port.
- oxfmt formats (`bun run fmt`) and oxlint lints; add repo-specific rules and tests in `tools/oxc` (see its README). ESLint runs only the rules oxlint cannot.
- Every `tsconfig.json` gets its strictness from `tsconfig.base.json`. TypeScript stays on 6.x (ADR 0005).
- Commit messages follow Conventional Commits. Lefthook formats, lints and typechecks what a commit touches; `mise install` gives the pinned Bun, Node and Go.
- Vercel serves the API from the repo root: keep `api/index.ts`, `vercel.json` and the API compiler options in the root `tsconfig.json` (`apps/api/tsconfig.json` extends it).

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `tinwritescode/c3-nest`, managed with `gh`; blocking edges use GitHub's native issue dependencies. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root, created lazily. See `docs/agents/domain.md`.
