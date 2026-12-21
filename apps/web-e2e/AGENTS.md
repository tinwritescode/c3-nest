# Web E2E tests

Playwright against the built web app, the real API and an empty database. Read `docs/rules/web-testing.md` first.

- Run them with `TEST_DATABASE_URL=<PostgreSQL 16 URL> bunx nx run web-e2e:e2e`, which builds the web app first. Arguments pass through: `bunx nx run web-e2e:e2e --grep "try again"`.
- `src/global-setup.ts` boots the stack once for the whole run. Import `test`, `expect` and `seedNotes` from `src/harness`.
- A test that needs other limits or a failing server starts its own with `startApi` or `startWeb` from `src/stack` and stops it in `finally`. Each takes seconds on CI, so share the stack when you can.
- Every server listens on port 0 and every database has a random name: several worktrees run at once.
- After a failure, read `stack-logs/` for the servers and `test-results/` for the trace.
- "the Content Security Policy blocked something" at the end of a test: the lines below it name the directive and what it blocked. See `docs/rules/web-security.md`.
