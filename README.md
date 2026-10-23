# Ekayu

A private health and life record that works offline and never loses a write.
Live at [ekayu.vercel.app](https://ekayu.vercel.app) (sign-in required).

Built solo as a TypeScript monorepo on PostgreSQL and Supabase. The internal
codename is **NaitikOS**, which is why the packages are scoped `@naitikos/*`.

## Design decisions

- **Append-only data.** Edits add corrections instead of overwriting, so any
  past state stays queryable.
- **Offline first.** Writes go to a durable device-side outbox, ordered by a
  logical clock, and drain when the connection returns. A failed drain never
  discards a write. See [`docs/offline.md`](docs/offline.md).
- **Idempotent writes.** Every write carries an idempotency key, so a retried
  request never logs the same dose or workout twice.
- **Closed by default.** Row-level security is forced with zero policies, so the
  public API key reaches nothing; a dedicated test suite checks it.

The full reasoning, including rejected alternatives, is in
[`docs/BLUEPRINT.md`](docs/BLUEPRINT.md), with individual decisions recorded in
[`docs/adr/`](docs/adr).

## Layout

| Package | Role |
| --- | --- |
| `apps/web` | The PWA (Next.js). Routing in `app/`; the application lives in `features/`. |
| `packages/core` | Domain model, invariants and statistics. No framework imports. |
| `packages/db` | Drizzle schema, migrations and repositories. |
| `packages/api` | Zod contracts shared by client and server, error mapping, guards. |
| `packages/ai` | Schemas, guardrails and context assembly for AI features. |
| `packages/design-system` | Tokens, primitives and components. Domain-agnostic. |
| `packages/shared` | Framework-free utilities. |
| `packages/config` | Shared build, lint and test configuration. |

**Stack:** TypeScript, Next.js, React, PostgreSQL, Supabase, Drizzle, TanStack
Query, Turborepo, Vitest.

## Running locally

Requires Node 24+, pnpm 11+ and Docker.

```bash
pnpm install
cp .env.example .env      # fill in the values it documents
pnpm db:up                # Postgres in Docker
pnpm db:migrate
pnpm dev
```

`pnpm verify` runs typecheck, lint, tests and build across every package.

---

A personal project by [Naitik Jasani](https://naitik-jasani.vercel.app). Not open
for contributions.
