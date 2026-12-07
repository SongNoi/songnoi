# ADR 0014 — Database-enforced single owner and immutable form versions

Status: Accepted · Date: 2026-12-07 · Work item: `003-owner-and-forms` (read by `005`, `008`,
`009`, Phase 3 roles)

## Context

Spec `003` R2 asks the database itself to guarantee one admin and one workspace, with racing
first sign-ups leaving exactly one winner and no orphan rows. R15 asks the database to reject
any `UPDATE` of a published `FormVersion` and any `DELETE` of a single version while its form
exists, even in direct SQL, while deleting the whole form must still remove its versions. ADR
0002's `count()` in `databaseHooks.user.create.before` is racy (its "known gap"), and ADR 0010
already decided that a unique guard inside one transaction replaces it.

Facts that shape the design (Better Auth 1.7.22, Prisma 7.10.1, Postgres 18):

- Better Auth runs email sign-up (user, credential account, session) inside
  `runWithTransaction`, but the Prisma adapter only opens a real transaction with
  `transaction: true` (default `false`).
- `databaseHooks.*.create.before` runs inside that transaction but receives no transaction
  client; `create.after` runs **after commit**. Better Auth's adapter refuses models it does not
  know, so a hook cannot write a `workspace` row in the same transaction without a plugin schema.
- Prisma's schema cannot express `CHECK` constraints, triggers or functions. They live in
  migration SQL only, and `prisma migrate diff` (our `db:check`) neither sees nor drops them.

## Decision

1. **One owner, enforced by a column guard on `admin_user`.** New column
   `"isOwner" BOOLEAN NOT NULL DEFAULT true`, `UNIQUE` (Prisma `@unique`), plus
   `CHECK ("isOwner")` in SQL. Every admin row must be the owner, and only one row may be. Better
   Auth never writes the column; the default fills it.
2. **The workspace is created by the database in the same statement.** An
   `AFTER INSERT ON admin_user` row trigger inserts `workspace (id, "ownerId")` with
   `gen_random_uuid()::text`. `workspace."ownerId"` is `UNIQUE NOT NULL`, `REFERENCES admin_user`
   `ON DELETE RESTRICT`. One admin at most implies one workspace at most.
3. **Better Auth only maps the outcome.** The admin Prisma adapter uses `transaction: true`, so
   user, credential, session and (through the trigger) workspace commit or roll back together.
   `hooks.before` on `/sign-up/email` validates the body (name not blank, email, password 8–128)
   and refuses with `403 ADMIN_SIGN_UP_CLOSED` when an owner already exists (a fast path that
   skips hashing, not the guard). `hooks.after` on the same path turns any failed sign-up into that
   `403` when an owner exists afterwards. This is the race loser, whose insert waited on the unique
   index and then failed. The `databaseHooks` count is removed.
4. **Published versions are guarded by a trigger.** A row trigger
   `BEFORE UPDATE OR DELETE ON form_version`: an `UPDATE` always raises. A `DELETE` raises while
   `EXISTS (SELECT 1 FROM form WHERE id = OLD."formId")`. The FK `form_version."formId"` is
   `ON DELETE CASCADE ON UPDATE RESTRICT`. The cascade runs after the parent row is deleted, so the
   check passes only for a whole-form delete.
5. **Upgrades check first.** The `003` migration opens with a `DO` block that raises, before any
   DDL, when `admin_user` has more than one row. Otherwise it backfills the workspace for the
   existing admin, if there is one.
6. **SQL-only invariants are named where readers look.** `schema.prisma` comments on `AdminUser`,
   `Workspace` and `FormVersion` point to the migration. Each invariant has an integration test on
   real Postgres, because `db:check` cannot see it.

## Consequences

- Concurrent first sign-ups: every insert after the first waits on the `isOwner` unique index,
  then fails once the winner commits. The loser's transaction rolls back before any credential or
  session row is written. No application read decides the outcome.
- Phase 3 lifts the limit with a migration: drop `CHECK ("isOwner")`, make non-owners `NULL` or
  `false` (Postgres ignores `NULL` in a unique index), and make the trigger create a workspace
  only for an owner. No existing row is rewritten.
- `FormVersion` rows are append-only for every database role that cannot disable triggers. The
  database owner can still bypass with `ALTER TABLE … DISABLE TRIGGER`,
  `session_replication_role = replica` or `TRUNCATE`; the self-hosted app runs as that owner.
  This protects against application bugs and accidental SQL, not a hostile DBA.
- `005` adds `Response → FormVersion` and must decide its own `ON DELETE` rule (spec `003`
  Flag 5). The trigger already allows a version to disappear only with its form.
- A failed upgrade check leaves Prisma's failed-migration record. The operator removes the extra
  admins, runs `prisma migrate resolve --rolled-back <migration>` and restarts (`009`
  documents it).
- Known noise: each race loser logs one expected Prisma `P2002` unique-violation line to stderr
  (in tests and in production logs) before it is mapped to the "sign-up closed" `403`. It is not
  an error to act on.
- Better Auth upgrades may change hook or transaction behaviour; the `003` integration tests (race,
  second sign-up, no orphan rows) catch that.

## Alternatives rejected

- **Application `count()` in a hook** (ADR 0002): racy; this is the gap being closed.
- **Advisory lock in the hook:** the hook gets no transaction client, so the lock would live on
  another connection and serialise nothing.
- **Better Auth plugin schema for `workspace`:** ties a domain table to the auth adapter's model
  layer.
- **Prisma client extension rewriting `adminUser.create` into a nested workspace create:**
  implicit behaviour hidden in the client type, and it does not cover inserts made outside it.
- **Own owner sign-up Server Action around `auth.api.signUpEmail`:** needs a `"public"` action
  that writes user data and a second, transaction-bound auth instance. It also loses the HTTP
  rate limiter, and the auth endpoint would still have to be closed separately.
- **Expression index `ON admin_user ((true))`:** same effect, but Prisma cannot model it and its
  drift behaviour is unverified. A real column is visible in `schema.prisma`.
- **App-only immutability, or `REVOKE UPDATE` with a second database role:** the first fails R15
  (direct SQL). The second adds a role to the one-command self-host for little gain over the
  trigger.

## Change log

- 2026-12-07 — first version, Proposed (`003-owner-and-forms` `/impl-plan`).
- 2026-12-07 — accepted: owner approved `003-owner-and-forms/plan.md`.
