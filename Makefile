.PHONY: e2e web up down db-tools hybrid-up docs docs-build prisma-gen prisma-check test typecheck fmt fmt-check lint ci affected run build parity go-run go-test go-vet go-build graph contract

NX = bunx nx

up:
	docker compose up -d

down:
	docker compose down

db-tools:
	docker compose --profile tools up -d

hybrid-up:
	docker compose --profile hybrid up -d --build

docs:
	$(NX) run docs:dev

docs-build:
	$(NX) run docs:build

prisma-gen:
	$(NX) run api:prisma:generate

prisma-check:
	$(NX) run api:prisma:validate

test:
	$(NX) run-many -t test

typecheck:
	$(NX) run-many -t typecheck

fmt:
	bun run fmt

fmt-check:
	bun run fmt:check

lint:
	$(NX) run-many -t lint lint:eslint

build:
	$(NX) run-many -t build

# Regenerate libs/api-contract after changing an endpoint or DTO.
contract:
	$(NX) run api-contract:generate

parity:
	$(NX) run api:prove:parity

web:
	$(NX) run web:dev

# The built web app against the real API and an empty database. Needs TEST_DATABASE_URL.
e2e:
	$(NX) run web-e2e:e2e

run:
	$(NX) run api:start

go-run:
	$(NX) run go-engine:serve

go-vet:
	$(NX) run go-engine:lint

go-test:
	$(NX) run go-engine:test

go-build:
	$(NX) run go-engine:build

graph:
	$(NX) graph

# Only the projects touched since origin/main (what CI runs).
affected:
	$(NX) affected -t generate:check lint lint:eslint typecheck test build budget:check

ci: fmt-check prisma-check
	$(NX) run rules:check
	$(NX) run-many -t generate:check lint lint:eslint typecheck test build budget:check
