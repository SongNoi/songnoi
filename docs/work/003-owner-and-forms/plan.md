# 003 — Owner and forms: implementation plan

Input: [spec.md](spec.md) (19 requirements, 20 ACs, 0 open markers), [intent.md](intent.md).
Roadmap: MVP, ADR 0006 M2 (depends on 001 and 002, both done). Binding: ADR 0010, 0009, 0012,
0005, 0002, 0003. New ADR:
[ADR 0014](../../adr/0014-database-enforced-owner-and-immutable-versions.md) (Accepted). Amended
in this step through their change logs, in effect since plan approval: ADR 0002 (spec Flag 1) and
ADR 0009 (spec Flag 4).

Approval: owner approved this plan on 2026-12-07, including all 12 "Decisions to approve" and
ADR 0014 (now Accepted). The worker-decided spec items (R11 name rule, R15 delete rule, Flag 9
additions) are confirmed by this approval.

Revisions after approval (2026-12-07, /analyze fixes the owner instructed; no design change):
sign-up owner check runs before body validation; titles are stored trimmed and NFC; slug
insert makes 3 attempts, then `INTERNAL`; e2e uses a per-context `x-forwarded-for`;
`version_unreadable` blocks publish (disabled button, placeholder title in the version list,
status compared with the latest version's stored data); "applied migration" means merged to
`main`; password length counts UTF-16 units (R1).

`@songnoi/schema` and `@songnoi/renderer` are **not touched**, so no changeset is needed. The
route allow-list and `eslint/architecture.mjs` are **unchanged**.

## Constitution check

| #   | Principle                      | Result | Why                                                                                                                                                                                                                                                                                                    |
| --- | ------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Schema is the hero (MUST)      | ✅     | Every stored draft and version is read only through `parseFormSchema(raw, createFieldRegistry(builtInFields))`. Versions store the parsed draft. Publish uses `checkVersionHistory`, slugs use `generateId`, titles use `countGraphemes`. Types come from `FormSchema`/`Issue`. No Form Schema change. |
| 2   | Dogfood the plugin API (MUST)  | ✅     | The registry is built from the public `builtInFields` array, exactly as a plugin host would build it. No special-cased type.                                                                                                                                                                           |
| 3   | Self-host first (MUST)         | ✅     | Postgres triggers and constraints only, no SMTP and no external call. Times are formatted by the browser's `Intl`.                                                                                                                                                                                     |
| 4   | Two separate worlds (MUST)     | ✅     | All changes are on the admin side: the admin Better Auth instance, `admin_user`, `requireAdmin`, `app/(admin)`. Respondent code and tables are untouched. `auth-isolation.test.ts` stays green.                                                                                                        |
| 5   | No in-house BI (MUST)          | ✅     | None.                                                                                                                                                                                                                                                                                                  |
| 7   | Small scope (MUST)             | ✅     | MVP 003 only. No builder, response, share link, roles or password reset. Seams for 004/005 are named, not built.                                                                                                                                                                                       |
| 8   | Response integrity (MUST)      | ✅     | `FormVersion` is append-only at the DB level: a trigger rejects `UPDATE`, and `DELETE` except by form cascade (ADR 0014). The new migration is added; `20261104141718_auth` is not edited. Real delete versus constitution 8 is spec Flag 5, left for 005 to decide.                                   |
| 9   | Clean architecture (MUST)      | ✅     | New `modules/forms/{domain,application,infrastructure,actions.ts,queries.ts}`. Reads go through `queries.ts` (CQRS-lite, no pass-through). `modules/owner/actions.ts` alone is like the existing `modules/preferences`. No new layer edge.                                                             |
| 10  | Server Actions (MUST)          | ✅     | create, rename, delete, publish and sign-out are `defineAction({ auth: "admin" })`. Sign-up and sign-in post to the existing allow-listed `api/auth/admin/[...all]`. No new route handler.                                                                                                             |
| 11  | Test first (MUST)              | ✅     | Every AC maps to a test (Proof). DB invariants (race, immutability, slug, upgrade) are integration tests on real Postgres. Domain and use cases are unit tests.                                                                                                                                        |
| 12  | Type safety (MUST)             | ✅     | Prisma `Json` enters the domain as `unknown` and leaves only through `parseFormSchema`. No `any`.                                                                                                                                                                                                      |
| 13  | Multilingual (MUST)            | ✅     | All new text is in `messages/{en,th}.json` (parity test). Publish issue codes have their own keys, with a test. Thai titles carry `lang`, wrap without truncation and use line height 1.75.                                                                                                            |
| 14  | Server Components (SHOULD)     | ✅     | Pages are Server Components. Client leaves: the sign-up and sign-in forms, create, rename, publish, the delete dialog, the sign-out button and `LocalTime`.                                                                                                                                            |
| 15  | Accessible and usable (SHOULD) | ⚠️ ok  | WCAG 2.1 AA via labels, `aria-describedby` errors, a native `<dialog>` and axe in `en`/`th`. Four Nielsen findings are accepted with reasons (UI → Nielsen).                                                                                                                                           |
| 16  | Spec-driven (MUST)             | ✅     | Code starts after approval and a clean `/analyze`.                                                                                                                                                                                                                                                     |
| 17  | Independent review (MUST)      | ✅     | `spec-reviewer` at `/review`.                                                                                                                                                                                                                                                                          |
| 18  | Artifacts stay true (MUST)     | ✅     | Any divergence updates this plan in the same commit.                                                                                                                                                                                                                                                   |

6 (JSON Logic) is not exercised.

## Design

### Decisions to approve (owner)

1. **Bootstrap guard (ADR 0014):**
   - `admin_user."isOwner"` is `UNIQUE` with `CHECK ("isOwner")`, so there is one admin.
   - An `AFTER INSERT ON admin_user` trigger creates the workspace in the same statement.
   - Better Auth's Prisma adapter runs with `transaction: true`, so user, credential, session and
     workspace commit together.
   - Better Auth endpoint hooks check for an owner first (`403` whatever the body holds, R3), then
     validate the body, and map a race loser's failure to `403`. The `count()` hook is removed.
2. **Immutability trigger (ADR 0014):** `UPDATE` on `form_version` always fails. `DELETE` fails
   while the parent `form` row exists. The database owner role can still bypass it by disabling
   triggers; this guards against app bugs and stray SQL, not a hostile DBA.
3. **Sign-up and sign-in use Better Auth's HTTP endpoints** through its browser client. These are
   the allow-listed auth route, not Server Actions, so the Better Auth rate limiter applies and the
   UI hits the same guard as a direct request. Sign-out is a Server Action (R17).
4. **Rate limit = Better Auth's built-in rule:** 3 requests per 10 s per client IP on
   `/sign-in/*` and `/sign-up/*`, production only. It counts all attempts, not only failed ones.
   By default the admin instance reads no forwarding header (`advanced.ipAddress.ipAddressHeaders:
[]`), because a client can send any `X-Forwarded-For` and get a fresh bucket per request
   (review 1, T041). With no IP, Better Auth keys the limiter on one shared bucket per path
   (`no-trusted-ip`; `127.0.0.1` in dev/test); `disableIpTracking` is not used, since it skips
   limiting entirely. `TRUST_PROXY_HEADERS=true` (env, `createAdminAuth` option
   `trustProxyHeaders`) restores per-client buckets from `x-forwarded-for`; set it only behind a
   reverse proxy that overwrites that header. E2E runs the production build with the limiter on
   and opts in, its per-context header standing in for such a proxy (see Tests and tools); no
   test-only bypass exists.
5. **Publish is disabled, with a visible reason,** for "no questions" and "cannot be read" too,
   not only for "no changes" (R14). The server still refuses each case.
6. **Publish is refused when an earlier version cannot be read** (`version_unreadable`): the
   history check cannot run (R12, AC14). The button is disabled with the reason
   `publish.blocked.versionUnreadable` (`publishBlocked: "version_unreadable"`), and the version
   list shows the placeholder title for that version (R16).
7. **Create and rename are inline forms; delete is a native `<dialog>`** (`showModal()`, which
   gives focus in, Escape, and focus back to the trigger).
8. **Upgrade with two or more admins** stops with a message. Prisma then records the migration as
   failed. Recovery: delete the extra admins, `prisma migrate resolve --rolled-back <name>`,
   restart. 009 documents it.
9. **Times** are formatted in the browser (`LocalTime`, viewer's zone, UI locale; `th` gives
   Buddhist Era years). Server HTML carries a `<time dateTime>` UTC fallback.
10. **E2E gets its own database** `songnoi_e2e`, migrated and emptied in global setup. The locale
    smoke tests become independent of whether an owner exists.
11. The spec's remaining worker decisions (Flag 9 additions; R11 name rule; R15 delete rule) are
    confirmed by approving this plan.
12. **Brief proposal (owner action, spec Flag 3):** show `Workspace` and the form timestamps in
    brief §6. Claude does not edit the brief.

### Data flow

```
/sign-up (client form, sign-up Zod check)
  └─POST /api/auth/admin/sign-up/email──▶ adminAuth
       hooks.before: owner exists → 403 ADMIN_SIGN_UP_CLOSED (any body) · body invalid → 400
       prisma.$transaction: INSERT admin_user ─trigger▶ INSERT workspace
                            INSERT admin_account · INSERT admin_session   (+ Set-Cookie)
       hooks.after: failed and owner exists → 403 ADMIN_SIGN_UP_CLOSED   (race loser)
(admin) pages ─▶ requireAdminPage() ─▶ forms/queries.ts ─▶ Prisma ─▶ parseFormSchema ─▶ view model
client forms ─▶ forms/actions.ts defineAction(auth "admin") ─▶ composition useCases.forms.*
             ─▶ application (rules, parse, checkVersionHistory) ─▶ FormRepository ─▶ Prisma
```

### Data model and migration (R2, R4, R7, R13, R15; brief §6)

`schema.prisma` (`AdminUser` gains two lines; three new models):

```prisma
model AdminUser {
  // … existing Better Auth fields …
  /// MVP: every admin is the owner. UNIQUE here + CHECK ("isOwner") in SQL = one admin (ADR 0014).
  isOwner   Boolean    @unique @default(true)
  workspace Workspace?
}

/// Created only by the admin_user insert trigger (ADR 0014); one per owner.
model Workspace {
  id        String    @id
  ownerId   String    @unique
  owner     AdminUser @relation(fields: [ownerId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  createdAt DateTime  @default(now())
  forms     Form[]
  @@map("workspace")
}

model Form {
  id          String        @id @default(cuid())
  workspaceId String
  workspace   Workspace     @relation(fields: [workspaceId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  slug        String        @unique   // generateId(), never changed in MVP (R7)
  draftSchema Json                    // read only through parseFormSchema (R8); 004 writes it
  createdAt   DateTime      @default(now())
  updatedAt   DateTime      @updatedAt // set by rename and by publish (R9)
  versions    FormVersion[]
  @@map("form")
}

/// Append-only: a trigger rejects UPDATE, and DELETE unless the form is gone (ADR 0014).
model FormVersion {
  id          String   @id @default(cuid())
  formId      String
  form        Form     @relation(fields: [formId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  version     Int
  schema      Json     // the parsed draft at publish time (ADR 0012 decision 1)
  publishedAt DateTime @default(now())
  @@unique([formId, version]) // R13: no duplicate number under concurrency
  @@map("form_version")
}
```

Seams: 004 updates `Form.draftSchema` and calls `useCases.forms.publish`. 005 adds
`Response.formVersionId → FormVersion.id` and serves `Form.slug`. No `Response`/`Answer` here.

New migration `prisma/migrations/<timestamp>_owner_and_forms/migration.sql`, written **once**
(the protect-files hook blocks edits to an existing migration file). Statements in order:

1. **R4 check:** a `DO $$ … $$` block that runs
   `IF (SELECT count(*) FROM admin_user) > 1 THEN RAISE EXCEPTION …`. The message says
   "SongNoi upgrade stopped: N admin accounts exist … Nothing was changed." and how to recover. It
   comes before any DDL, so a refusal changes nothing.
2. **Prisma DDL**, generated by `prisma migrate diff` (from the migrations folder to
   `schema.prisma`, with `--script`), so that `db:check` stays clean.
3. `ALTER TABLE "admin_user" ADD CONSTRAINT "admin_user_is_owner_check" CHECK ("isOwner");`
4. **R4 backfill:** copy each `admin_user.id` into `workspace."ownerId"` with
   `gen_random_uuid()::text` as `id` (`INSERT … SELECT`). That inserts 0 or 1 row.
5. `songnoi_create_owner_workspace()` plus an `AFTER INSERT ON admin_user FOR EACH ROW` trigger:
   `INSERT INTO workspace (id, "ownerId") VALUES (gen_random_uuid()::text, NEW.id)`.
6. `songnoi_guard_form_version()` plus a `BEFORE UPDATE OR DELETE ON form_version FOR EACH ROW`
   trigger:
   - `UPDATE`: always `RAISE`.
   - `DELETE`: `RAISE` if `EXISTS (SELECT 1 FROM form WHERE id = OLD."formId")`, else
     `RETURN OLD`.

### Owner bootstrap in the admin auth instance (R1–R5; ADR 0010, 0014)

Changes in `modules/auth/admin/instance.ts` (`createAdminAuth(db, env, { rateLimit? })`):

- `database: prismaAdapter(db, { provider: "postgresql", transaction: true })`.
- `emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128 }`. Auto
  sign-in stays on (R1).
- `hooks.before` (path `/sign-up/email`), in this order:
  - first `if (await hasOwner(db)) throw closed()`, before the body is looked at, so a valid,
    invalid or empty body all get the same `403` once an owner exists (R3, AC2);
  - then `ownerSignUpInput.safeParse(ctx.body)` (name trimmed not blank, email, password 8–128),
    else `APIError("BAD_REQUEST", { code: "VALIDATION_FAILED" })`.
- `hooks.after` (same path): if `ctx.context.returned` is an `APIError` and
  `await hasOwner(db)`, then return the closed `403` as a ready `Response`
  (`signUpClosedResponse()`). Built during T010: a thrown `APIError` in an after hook keeps the
  endpoint's original status (422), so it must be returned, not thrown. This covers race losers and also any error Better
  Auth raises on its own body checks, so no non-403 answer leaks once an owner exists.
- `closed()` = `APIError("FORBIDDEN", { code: "ADMIN_SIGN_UP_CLOSED", message })`, with the
  message "Admin sign-up is closed: this SongNoi instance already has an owner." It does not
  mention invitations; the UI shows `admin.auth.signUp.closed` by code.
- `databaseHooks` removed. `plugins: [nextCookies()]`, last, so sign-out from a Server Action
  clears the cookie.
- The `rateLimit` option is `undefined` by default (Better Auth: on in production). Tests pass
  `true` for AC6.
- `hasOwner(db = getDb())` is exported (one `findFirst`), for the hooks and for page routing.

Other auth files:

- `modules/auth/admin/sign-up-input.ts` (pure Zod, no `server-only`). The hook and the client
  form share it, so invalid input never spends a rate-limit slot.
- `modules/auth/admin/client.ts`: `createAuthClient({ basePath: "/api/auth/admin" })` from
  `better-auth/client`. `ADMIN_AUTH_BASE_PATH` moves to this file (`instance.ts` re-exports it), so the
  client never imports `server-only` code. It passes `customFetchImpl` that looks `fetch` up per call,
  because Better Auth otherwise captures the global `fetch` at import (the browser unit test mocks it).
- `modules/auth/admin/guard.ts` gains `signOutAdmin()`:
  `getAdminAuth().api.signOut({ headers: await headers() })`.

How the race resolves:

1. Every concurrent attempt passes `hooks.before`, because no owner is committed yet.
2. Each hashes its password and inserts into `admin_user` inside its own transaction.
3. The second and later inserts wait on the `isOwner` unique index.
4. The winner commits user, workspace, credential and session.
5. Each waiting insert raises `23505`, its transaction rolls back before any account or session
   row exists, Better Auth answers 422, and `hooks.after` rewrites that to `403`.

### Module layout (ADR 0005)

**`modules/forms/domain/form.ts`** (pure; imports `zod` and `@songnoi/schema` only):

- `fieldRegistry = createFieldRegistry(builtInFields)` and
  `readSchema(raw: unknown) = parseFormSchema(raw, fieldRegistry)`.
- `normalizeName(s) = s.trim().normalize("NFC")`. Create and rename store
  `normalizeName(input)` as `meta.title` (R6, R10); delete compares
  `normalizeName(typed) === normalizeName(confirmName)` (R11).
- `titleProblem(title): "blank" | "too_long" | undefined`: checked on `normalizeName(title)`, too
  long when `countGraphemes > 200`, so the length counts the stored title (R6, R10).
- `newDraft(title, language)` gives a v1 draft (`schemaVersion: CURRENT_SCHEMA_VERSION`,
  `meta: { title, language }`, `fields: []`).
- `withTitle(raw, title)` copies `raw` and replaces only `meta.title`. The draft stays as written;
  it is never replaced by the parsed output (spec schema section).
- `sameSchema(a, b)`: recursive JSON equality. `JSON.stringify` is unsafe here because jsonb
  reorders object keys.
- `formStatus(draft, latest)` gives `{ kind: "draft_only" }` or
  `{ kind: "published", version, changes: boolean | null }`; `changes` is `null` when the draft
  cannot be read (R9). A readable draft is compared with the latest version's stored data only.
  "Stored data" is the raw stored JSON of that version (recursive JSON equality via `sameSchema`),
  whether or not that version can be read; an unreadable earlier version does not change the
  status (spec N1). Because publish stores the parsed draft (ADR 0012 decision 1), the readable
  draft is compared as its parsed output, so the two sides have the same shape.
- `confirmationName(draft, versions, placeholder)` follows R11's order: draft title, else the
  latest readable version's title, else the placeholder.
- `PUBLISH_ISSUE_CODES`: every code `checkVersionHistory` can return (`field_type_changed`,
  `field_kind_changed`, `field_config_incompatible`, `unknown_field_type`, `invalid`,
  `duplicate`). `satisfies readonly IssueCode[]`.
- `PUBLISH_REFUSALS`: `draft_unreadable`, `no_questions`, `no_changes`, `version_unreadable`,
  `history`.
- `latestVersion(versions)` (highest number) and `publishReadiness(draft, versions)`: publish
  steps 2–5 below, giving the first refusal or the parsed draft plus every parsed version. The
  use case and `getFormPage`'s `publishBlocked` share it, so the button and the server cannot
  disagree. (Added during T035/T037.)

**`modules/forms/application/forms.ts`** (plain functions, injected port):

```ts
interface StoredForm { id: string; draftSchema: unknown;
  versions: { version: number; schema: unknown; publishedAt: Date }[] }
interface FormRepository {
  workspaceIdOf(ownerId: string): Promise<string>
  insert(f: { workspaceId: string; slug: string; draftSchema: unknown }): Promise<{ id: string } | "slug_taken">
  find(ownerId: string, formId: string): Promise<StoredForm | null>   // scoped by workspace.ownerId
  saveDraft(ownerId: string, formId: string, draftSchema: unknown): Promise<boolean>
  // FK cascade removes versions; onlyUnpublished keeps a form that has one → "published" (T042)
  remove(ownerId: string, formId: string, onlyUnpublished?: boolean): Promise<boolean | "published">
  addVersion(formId: string, version: number, schema: FormSchema, at: Date): Promise<"ok" | "conflict">
}
createForm({ ownerId, title, language }, { forms }) → { id }
renameForm({ ownerId, formId, title }, { forms })
deleteForm({ ownerId, formId, typedName, placeholder }, { forms })
publishForm({ ownerId, formId }, { forms }) → { version }
```

Errors are `AppException`s. The client picks i18n keys from `code` and `details`; the English
`message` is never shown.

- `NOT_FOUND`, "Form not found.", for an unknown or deleted form (R17).
- `VALIDATION_FAILED`, with `details`:
  - `{ field: "title", reason: "blank" | "too_long" }`;
  - `{ reason: "draft_unreadable" }` for rename or publish of a draft that cannot be read (R8);
  - `{ field: "confirmName", reason: "mismatch" }` when a form with versions gets a missing or
    wrong typed name (R11);
  - `{ reason: "no_questions" | "no_changes" | "version_unreadable" }` (R12, R14);
  - `{ reason: "history", issues: [{ code, params, label }] }`, where `label` comes from the
    draft field with that `fieldId` (R12). An issue with no `fieldId`, or one that matches no
    draft field (a form-level message), gets `label: null`; the UI then passes
    `admin.form.publish.issues.formLabel` ("this form" / "แบบฟอร์มนี้") as `{label}`.
- `CONFLICT` ("try again") for the publish race: `addVersion` sees unique violation `P2002` on
  `(formId, version)` (R13).

Create makes up to **3 insert attempts in total**, each with a fresh `generateId()`. A
`"slug_taken"` on attempt 1 or 2 is retried silently, so a collision never reaches the owner (R7).
Only if attempt 3 also collides does it throw `AppException` `INTERNAL` ("Could not create the
form."), which the client shows as `admin.errors.generic`; with 64^12 slugs this is practically
unreachable. Publish runs in this order, writing nothing until the last step:

1. read the form;
2. parse the draft;
3. refuse a draft with no fields;
4. parse every version;
5. refuse when the parsed draft equals the latest version's raw stored JSON (`sameSchema`, the same rule as the status);
6. run `checkVersionHistory(earlier, draft, fieldRegistry)`;
7. `addVersion(n + 1)`.

**`modules/forms/infrastructure/prisma-form-repository.ts`:**

- Implements the port; every query filters `workspace: { ownerId }`.
- `addVersion` writes with `$transaction([formVersion.create, form.update({ updatedAt: at })])`,
  so "updated" includes the publish (R9).
- `P2002` maps to `"slug_taken"` or `"conflict"` by the method that hit it: `insert`'s only
  client-supplied unique value is the slug (the `id` is a generated cuid), and `addVersion`'s is
  `(formId, version)`, so no target inspection is needed (Prisma 7 driver adapters do not fill
  `meta.target`).

**`modules/forms/actions.ts`** (`"use server"`): `createForm`, `renameForm`, `deleteForm`,
`publishForm`.

- Each is `defineAction({ auth: "admin", input: z.object({...}), handler })`.
- Each calls `useCases.forms.*` with `ctx.session.user.id`.
- `createForm` takes the language from `getLocale()` (`next-intl/server`).
- `deleteForm` passes the placeholder title from `getTranslations("admin.forms")`.
- Actions return data and never `redirect()`; the client navigates on `ok`. That keeps them
  testable outside Next.
- There is no action that removes or edits a single version (R15).

**`modules/forms/queries.ts`** (Prisma directly, CQRS-lite):

- `listForms(ownerId, placeholder)` reads forms with their latest version, ordered by
  `updatedAt desc`. Each row is `{ id, title, language, unreadable, status, updatedAt }`;
  `status` is `{ key, version? }` with `key` an `admin.forms.status.*` key. `language` is `null`
  for an unreadable draft (the placeholder is in the UI locale), and the page's `questionCount`
  is `null` then too.
- `getFormPage(ownerId, formId, placeholder)` adds:
  - `questionCount`;
  - `versions` (newest first: `{ version, title, language, publishedAt }`, title from the parsed version,
    or the placeholder when that version cannot be read);
  - `confirmName` with `confirmLanguage` (its schema's `meta.language`, null for the placeholder) and `hasVersions`; each `versions[]` entry also carries `language` (null when unreadable), rendered as `lang` (R19, T040);
  - `publishBlocked`: `null | "draft_unreadable" | "no_questions" | "version_unreadable" |
"no_changes"`. When several apply, the first in the publish step order above wins:
    `draft_unreadable` > `no_questions` > `version_unreadable` > `no_changes`.

  It returns `null` when the form is not found, and the page calls `notFound()`.

- View models never carry raw JSON (R8).

**`modules/owner/actions.ts`:**

- `signOut = defineAction({ auth: "admin", input: z.undefined(), handler })`, where the handler
  calls `useCases.owner.signOut()`. (Implemented with `z.undefined()`, not `z.object({})`: callers and
  T013 call `signOut(undefined)`.)
- No domain/application files, because there is no rule to hold. This follows the
  `modules/preferences` precedent.

**`composition.ts`:**

- `forms: { create, rename, delete, publish }` bound to `prismaFormRepository(getDb())`, built
  lazily per call so `next build` needs no database.
- `owner: { signOut: signOutAdmin }` (composition may import `auth`).

### Auth worlds (ADR 0002, R5, R17)

Everything here is the admin world:

- `api/auth/admin/[...all]` serves sign-up and sign-in. Its hooks live in the admin instance.
- `requireAdmin()` runs through `defineAction` for every new action.
- `requireAdminPage()` in `app/(admin)/require-admin-page.ts` protects pages:
  - with a session, it returns the session;
  - otherwise it calls `redirect(await hasOwner() ? "/sign-in" : "/sign-up")`.
- `/sign-up` redirects to `/sign-in` once an owner exists, and to `/` when signed in.
- `/sign-in` redirects to `/sign-up` while no owner exists, and to `/` when signed in.

The respondent world gets nothing new. A respondent cookie fails `requireAdmin` (separate secret).

### UI (R1, R5, R6, R8–R12, R14, R16, R18, R19)

Routes, all under `app/(admin)`; the root layout and locale switcher stay:

- `sign-up/page.tsx` with `sign-up-form.tsx` (client): name, email and password, each labelled,
  with the 8–128 hint.
  - Errors appear per field (`aria-invalid` plus `aria-describedby`) and in a `role="alert"`
    summary.
  - A `403` shows "sign-up closed" with a link to sign-in (a plain `<a>`: `next/link` needs the Next
    runtime, which the browser unit test lacks). On success the form calls `router.replace("/")`.
  - Both auth forms share `app/(admin)/auth-field.tsx` (labelled input with hint/error ids, and the
    always-present `role="alert"` summary).
- `sign-in/page.tsx` with `sign-in-form.tsx` (client): `401` shows the single "email or password
  is wrong" text, and `429` shows "too many attempts, wait N s" (`X-Retry-After`). Client checks
  (valid email, non-empty password) run first, as on sign-up.
- `(signed-in)/layout.tsx`: a nav with the app name, a link to forms and `sign-out-button.tsx`
  (client, calls `signOut`, then `/sign-in`).
- `(signed-in)/page.tsx` replaces the old welcome page and shows the form list.
  - Each row shows the title (or "cannot be read" plus the placeholder), the status text and
    `LocalTime`, and links to the form page.
  - With no forms, it shows an empty state.
  - The inline create form is `create-form.tsx`; it goes to `/forms/{id}` on success.
- `(signed-in)/forms/[formId]/page.tsx` shows the title, status, question count and the version
  list (`<ol>`, newest first, or "not published yet"), plus three client leaves:
  - `rename-form.tsx`: inline; read-only notice when the draft cannot be read;
    create and rename share the client `(signed-in)/title-form.tsx` (labelled title input, error
    tied to it, always-present `role="alert"`);
  - `publish-button.tsx`: disabled with the `publishBlocked` reason as visible text tied by
    `aria-describedby`; shows issues as a list on refusal;
  - `delete-form-dialog.tsx`: native `<dialog>` naming the form. When `hasVersions`, a typed-name
    input keeps Delete disabled until
    `typed.trim().normalize("NFC") === confirmName.trim().normalize("NFC")`, the same
    normalisation as `normalizeName` (inlined, as UI does not import `domain`). The server checks
    again.
- `local-time.tsx` (client): `Intl.DateTimeFormat` with the UI locale (`dateStyle` medium,
  `timeStyle` short) in the browser's zone, read through `useSyncExternalStore`, so the server snapshot is
  the ISO fallback and there is no hydration mismatch.

**i18n keys** (`messages/{en,th}.json`; `admin.home.*` removed):

- `admin.auth.{signUp,signIn,signOut}.*`, including `signUp.closed`,
  `signIn.invalidCredentials`, `signIn.rateLimited` (`{seconds}`) and the field errors
  `nameRequired`, `emailInvalid`, `passwordLength`; sign-in adds `emailInvalid` and `passwordRequired`.
- `admin.nav.label` (nav landmark name), `admin.forms.title` and `admin.forms.empty.{title,body}`.
- `admin.forms.*`: list, empty state, create, `titleErrors.{blank,tooLong}`,
  `status.{draftOnly,published,publishedChanges,draftUnreadable,publishedDraftUnreadable}`
  (`{version}`; the last two are "draft cannot be read" / "อ่านฉบับร่างไม่ได้" and "published
  v{version}, draft cannot be read" / "เผยแพร่ v{version} แล้ว, อ่านฉบับร่างไม่ได้", picked when the
  row is `unreadable`, R9), `unreadable`,
  `placeholderTitle`, `updated`, `listLabel`. (No separate `unreadable` key: the two "draft cannot
  be read" statuses already mark the row.)
- `admin.form.*`: `questions` (ICU plural), `rename.*`, `delete.*` (the dialog shows the name in
  its own element above `delete.body`, and the typed-name input is described by it, so no `{name}`
  parameter),
  `versions.{title,none,entry}`, `publish.{button,pending,blocked.*,refused.*,success,conflict}` (`blocked.*` and `refused.*` include
  `versionUnreadable`, en and th) and
  `publish.issues.<code>` for every `PUBLISH_ISSUE_CODES` entry, with ICU params `{label}`,
  `{version}`, `{previousType}`, `{type}`, `{previousStoreAs}`, `{storeAs}` and `{properties}`.
- `admin.errors.{generic,notFound}`.

**Thai:**

- Form titles and labels are rendered with `lang={meta.language}`, `break-words` and never
  `truncate`, so a cluster is never split.
- `globals.css` gains `:lang(th) { line-height: 1.75 }`, so a Thai title in an `en` UI gets Thai
  line height.
- `th` dates use Buddhist Era years (`Intl` with locale `th`).
- Buttons wrap; there are no fixed widths, so Thai copy fits.

#### Nielsen's 10 heuristics

| #   | Heuristic                | How the design meets it / finding → fix                                                                                                                                                          |
| --- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Visibility of status     | Status per form; busy buttons during actions; version list; "published vN" right after publish.                                                                                                  |
| 2   | Match the real world     | "Draft", "published", "version", plain-language refusals naming the question by its label; Buddhist Era dates in `th`.                                                                           |
| 3   | User control and freedom | Dialog cancel and Escape; inline rename can be undone by renaming back. **Finding A:** delete has no undo (spec Q1) → mitigated by confirm and typed name. Accepted.                             |
| 4   | Consistency              | One error pattern (field text plus alert); same status wording in list and page.                                                                                                                 |
| 5   | Error prevention         | Client-side sign-up checks; Publish disabled with a reason; typed name for published forms; title limit hint.                                                                                    |
| 6   | Recognition over recall  | The dialog shows the exact name to type; the password hint is visible.                                                                                                                           |
| 7   | Flexibility              | Every flow works by keyboard; Enter submits inline forms.                                                                                                                                        |
| 8   | Minimalist design        | One page per form, no settings sprawl.                                                                                                                                                           |
| 9   | Recover from errors      | Specific messages and a "try again" on conflict. **Finding B:** the rate limiter shares one bucket when no client IP is forwarded → message shows the wait time; 009 documents proxy headers.    |
| 10  | Help                     | **Finding C:** no password recovery until 009 (spec Flag 8) → none possible now. **Finding D:** "no questions" until 004 ships the builder → the reason text says the form has no questions yet. |

### Tests and tools

- **Integration harness:**
  - Action tests `vi.mock("next/headers")` with a mutable request state (cookie headers;
    `cookies().set` stub) and `vi.mock("next-intl/server")` (`getLocale`, `getTranslations`).
    Shared state lives in `test/integration/next-request.ts`.
  - Sessions come from real sign-up and sign-in through `adminAuth.handler`.
  - Each file truncates `admin_user … CASCADE`, which also clears `workspace`, `form` and
    `form_version`. `TRUNCATE` does not fire row triggers.
- **AC1 race:**
  - The test builds its own client (`PrismaClient` over `PrismaPg` with pool `max: 20`), extended
    with a `query.adminUser.create` barrier. Each insert waits until all N
    have arrived, or 2 s pass, then `query(args)` runs.
  - N handler calls are issued with `Promise.all` (N = 2 and N = 10). The test asserts all N
    reached the insert, which proves N open transactions met at the unique index.
  - It then asserts one `200`, N−1 `403 ADMIN_SIGN_UP_CLOSED`, and 1/1/1/1 rows in
    `admin_user`/`admin_account`/`admin_session`/`workspace`.
  - Each N repeats 3 rounds (truncate between rounds), so one lucky interleaving cannot pass it.
- **DB drift:** `test/integration/db-drift.test.ts` (T003) always runs both assertions: `pnpm
--filter @songnoi/web db:check` exits 0, and `pg_catalog` (`pg_constraint`, `pg_proc`,
  `pg_trigger`, `pg_indexes`, `pg_tables`) holds `admin_user_is_owner_check`, both `songnoi_*`
  functions, both triggers, the `isOwner` unique index and the `workspace`, `form`, `form_version`
  tables, so a regenerated migration that drops any of them fails. Reported drift for the CHECK or
  triggers fails the test: stop and revise ADR 0014.
- **AC5 upgrade:**
  - The test creates a `songnoi_upgrade_test` database if missing and resets `public` per case.
  - It runs the auth migration and then the new migration with
    `prisma db execute --file … ` (`DATABASE_URL` = scratch URL), seeding 0, 1 or 2 admins in
    between.
- **E2E:**
  - `e2e/global-setup.ts` creates and migrates `songnoi_e2e` and truncates it.
  - `admin.spec.ts` is serial (fresh instance → full flow in `th`) and seeds a question through a
    Prisma client on the e2e database.
  - The context uses `timezoneId: "Asia/Bangkok"`. Axe runs with `@axe-core/playwright` (already
    a dev dependency).
  - **Rate limit (production build, limiter on):** a Playwright fixture gives each test's browser
    context its own `extraHTTPHeaders: { "x-forwarded-for": "10.<worker>.<test>.1" }`. The e2e
    web server sets `TRUST_PROXY_HEADERS=true`, so Better Auth keys the limiter on that header and
    each test gets its own 3-per-10 s bucket; no test makes more than 3 auth posts. The first step-9
    task confirms `next start` passes a client-sent `x-forwarded-for` through: if it did not, all
    contexts would share one bucket and the serial flow would hit `429`, failing loudly.

## Files to touch

**apps/web**

- `prisma/schema.prisma` — `AdminUser.isOwner` and `workspace`; `Workspace`, `Form` and
  `FormVersion`; comments pointing at SQL-only invariants.
- `prisma/migrations/<timestamp>_owner_and_forms/migration.sql` — new: R4 check, DDL, CHECK,
  backfill, both triggers.
- `src/modules/auth/admin/instance.ts` — transaction mode, password limits, `hooks.before/after`,
  `nextCookies`, `rateLimit` option, `hasOwner`, new refusal; `databaseHooks` removed.
- `src/modules/auth/admin/guard.ts` — `signOutAdmin()`.
- `src/modules/auth/admin/sign-up-input.ts` — new, shared Zod rule.
- `src/modules/auth/admin/client.ts` — new, Better Auth browser client (holds the base path).
- `src/modules/forms/domain/form.ts` — new, pure rules and the registry.
- `src/modules/forms/application/forms.ts` — new, port and 4 use cases.
- `src/modules/forms/infrastructure/prisma-form-repository.ts` — new, Prisma adapter.
- `src/modules/forms/actions.ts` — new, 4 admin actions.
- `src/modules/forms/queries.ts` — new, list and page view models.
- `src/modules/owner/actions.ts` — new, `signOut`.
- `src/composition.ts` — wire `forms` and `owner`.
- `src/app/(admin)/page.tsx` — removed (moves into `(signed-in)`).
- `src/app/(admin)/require-admin-page.ts` — new, page guard and redirects.
- `src/app/(admin)/auth-field.tsx` — new, shared labelled auth input and alert summary.
- `src/app/(admin)/local-time.tsx` — new, client time formatting.
- `src/app/(admin)/sign-up/{page.tsx,sign-up-form.tsx}` — new.
- `src/app/(admin)/sign-in/{page.tsx,sign-in-form.tsx}` — new.
- `src/app/(admin)/(signed-in)/{layout.tsx,sign-out-button.tsx,page.tsx,create-form.tsx}` — new.
- `src/app/(admin)/(signed-in)/forms/[formId]/{page.tsx,rename-form.tsx,publish-button.tsx,delete-form-dialog.tsx}`
  — new.
- `src/app/globals.css` — `:lang(th)` line height for Thai titles in an `en` UI.
- `messages/en.json`, `messages/th.json` — new keys; `admin.home` removed.
- `test/integration/next-request.ts` — new mock state (helper, not a test).
- `test/integration/owner-bootstrap.test.ts` — AC1, AC2, AC6.
- `test/integration/upgrade-migration.test.ts` — AC5.
- `test/integration/form-version-guard.test.ts` — AC3, AC9 constraint, AC17.
- `test/integration/db-drift.test.ts` — new: `db:check` exit 0 plus `pg_catalog` objects (ADR 0014).
- `test/integration/forms-actions.test.ts` — AC7, AC8, AC9, AC10, AC12–AC17.
- `test/integration/forms-queries.test.ts` — AC10 list, AC11, AC12 status, AC14 and AC16 view
  (`publishBlocked`), AC18.
- `test/unit/auth-forms.test.tsx` (new component test, T016/T017) — sign-up and sign-in forms
  show `admin.errors.generic` on a mocked `500` (R18).
- `test/integration/auth-isolation.test.ts` — check only; expected unchanged (`TRUNCATE … CASCADE`
  already covers the new tables, and the second sign-up is still `403`).
- `test/unit/forms-domain.test.ts` — title graphemes, `sameSchema` with reordered keys, status,
  confirmation name, `withTitle`.
- `test/unit/forms-use-cases.test.ts` — fake repository: slug retry, publish order and refusals,
  conflict.
- `test/unit/publish-messages.test.ts` (T031) — every `PUBLISH_ISSUE_CODES` and refusal has
  `en`/`th` text that formats with its params and shows the label; exact texts of
  `blocked.versionUnreadable` (AC14, AC19).
- `e2e/global-setup.ts` — new (`songnoi_e2e`).
- `e2e/admin.spec.ts` — new, serial flow (AC4, AC10 UI, AC16 UI, AC18 UI, AC19, AC20).
- `e2e/smoke.spec.ts` — locale tests run on `/sign-in` and assert only `lang` and persistence;
  the 404 test stays.
- `playwright.config.ts` — `globalSetup`, `E2E_DATABASE_URL` (default `…/songnoi_e2e`),
  `timezoneId`.
- `e2e/fixtures.ts` — new: per-test `x-forwarded-for` context header (rate-limit buckets).

**Repo**

- `.github/workflows/ci.yml` — create `songnoi_e2e`; set `E2E_DATABASE_URL`.

**Docs (this step)**

- `docs/adr/0014-database-enforced-owner-and-immutable-versions.md` — new, Accepted on plan approval.
- `docs/adr/0002-separate-auth-instances.md`, `docs/adr/0009-form-versioning-and-stable-field-ids.md`
  — change-log entries (done).

## Order

Each step is one or two commits with its tests first. Estimate: **39 tasks**, inside ADR 0006's 40.

1. **Schema and migration** (6): models, migration written once (via `migrate diff --script` +
   SQL), `db:check`; `db-drift.test.ts`; `form-version-guard.test.ts` (AC3, AC17, AC9
   constraint); `upgrade-migration.test.ts` (AC5).
2. **Owner bootstrap** (5): `sign-up-input.ts`, instance changes, `signOutAdmin`, `hasOwner`;
   `owner-bootstrap.test.ts` (AC1 race N = 2 and N = 10, 3 rounds each; AC2 valid, invalid and
   empty bodies; AC6 credentials, limiter and sign-out);
   `auth-isolation.test.ts` green.
3. **Forms domain** (3): `form.ts` and `forms-domain.test.ts` (AC8 grapheme part).
4. **Use cases** (3): `forms.ts` and `forms-use-cases.test.ts` (slug retry, publish refusals and
   order, conflict).
5. **Adapter, composition, actions** (5): repository, `composition.ts`, `forms/actions.ts`,
   `owner/actions.ts`, `next-request.ts`; `forms-actions.test.ts` (AC7, AC8, AC10, AC12–AC16).
6. **Queries** (2): `queries.ts` and `forms-queries.test.ts` (AC10 list, AC11, AC16, AC18).
7. **Auth UI** (4): `client.ts`, sign-up and sign-in pages and forms, `require-admin-page.ts`,
   `(signed-in)` layout and sign-out, the `admin.auth.*` keys.
8. **Forms UI** (6): list, empty state and create; form page and version list; `LocalTime`;
   rename; publish with issues; delete dialog; `admin.forms.*` and `admin.form.*` keys; CSS;
   `publish-messages.test.ts` (AC14 message part, AC19; T031).
9. **E2E** (4): e2e database, global setup, CI and the per-test `x-forwarded-for` fixture; `admin.spec.ts` onboarding (AC4) and the `th`
   flow with BE year (AC19); axe and keyboard (AC20); smoke update.
10. **Close-out** (1): ADR 0014 status follows the owner's decision; plan and tasks divergence
    check.

**Slice fallback (intent constraint):** if `/tasks` exceeds 40, split into **003a onboarding**
and **003b forms and publish**.

- 003a covers R1–R5 and R17–R19 for its pages: steps 1 (owner part of the migration only), 2, 7
  and 9 (AC4).
- 003b covers R6–R16: the forms and version migration, and steps 3–6, 8 and 9 (rest).

## Risks

| Risk                                                                                                                                                                                                                                                                                                    | Detection / limit                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Delete racing a publish still in flight (review 2, Nit 1 and 2): under READ COMMITTED the version-free `deleteMany` can pass while a publish transaction commits, and the cascade then removes the new version; in the narrower case the dialog shows the typed-name mismatch text without a name field | Accepted for MVP: one owner, two tabs, a window as long as one publish transaction (ms). The earlier read-then-delete gap is closed (T042). Upgrade path if it ever matters: lock the form row (`SELECT … FOR UPDATE`) in both delete and `addVersion`, and refresh the page on a `published` refusal.                                                                                                                                            |
| Prisma `migrate diff` flags the CHECK or triggers as drift                                                                                                                                                                                                                                              | `db:check` in CI. Prisma does not model CHECK constraints, triggers or functions, so none is expected. If it does flag drift, stop and revise ADR 0014 (e.g. a guard table) before going on.                                                                                                                                                                                                                                                      |
| Prisma interactive transactions time out (5 s) or exhaust the pool under 10 concurrent sign-ups (hashing runs inside the transaction)                                                                                                                                                                   | AC1 with N = 10 and a barrier. The app pool is `pg` default 10, and one owner sign-up per instance is the real load. If CI is flaky, raise `timeout` through the adapter options and note it here.                                                                                                                                                                                                                                                |
| Better Auth upgrade changes hook order, the `returned` shape or the transaction behaviour                                                                                                                                                                                                               | AC1/AC2/AC6 assert status, code and exact row counts; Dependabot PRs run them.                                                                                                                                                                                                                                                                                                                                                                    |
| The trigger's "parent still exists" check misbehaves under cascade                                                                                                                                                                                                                                      | AC17 deletes a form with 2 versions (succeeds) and one version directly (rejected), on real Postgres.                                                                                                                                                                                                                                                                                                                                             |
| Race losers log Better Auth `Failed to create user` errors                                                                                                                                                                                                                                              | Expected noise at error level on a fresh instance only; documented in ADR 0014. The `hooks.before` fast path stops all later attempts before any insert.                                                                                                                                                                                                                                                                                          |
| The rate limiter shares one bucket without a client IP, so an attacker can make the owner wait 10 s windows                                                                                                                                                                                             | The default since T041 (a spoofable header would let attackers skip the limit). Better Auth logs a warning once; Nielsen B; `TRUST_PROXY_HEADERS` in `.env.example`, 009 documents the proxy setup. The respondent instance still reads `x-forwarded-for` by default; respondent sign-in arrives in 005, which must apply the same setting.                                                                                                       |
| E2E (production build, limiter on) trips the 3-per-10 s limit                                                                                                                                                                                                                                           | Each test's context sends its own `x-forwarded-for`, so each has its own bucket; the client Zod check keeps invalid input off the server; no test makes more than 3 auth posts.                                                                                                                                                                                                                                                                   |
| A failed R4 check blocks container start-up until resolved                                                                                                                                                                                                                                              | The message says what to do; decision 8; 009 docs. Pre-release instances very rarely have 2 admins.                                                                                                                                                                                                                                                                                                                                               |
| The migration file needs a fix after it is first written (the protect hook blocks edits)                                                                                                                                                                                                                | Generate the DDL with `migrate diff --script` and review the SQL before writing. A migration counts as **applied** only once merged to `main`; until then this branch's migration may be deleted and regenerated. Doing so requires `prisma migrate reset` on every local, integration (`songnoi_test`) and e2e (`songnoi_e2e`) database that ran the old file, else Prisma reports a checksum mismatch. `db-drift.test.ts` re-checks the result. |
| jsonb key order makes "unpublished changes" flicker                                                                                                                                                                                                                                                     | `sameSchema` compares parsed values structurally; unit test with reordered keys.                                                                                                                                                                                                                                                                                                                                                                  |
| E2E specs run in parallel against one database                                                                                                                                                                                                                                                          | One serial `admin.spec.ts` owns all state changes; the smoke tests assert nothing that depends on whether an owner exists.                                                                                                                                                                                                                                                                                                                        |
| Hydration mismatch or the wrong zone for times                                                                                                                                                                                                                                                          | `LocalTime` formats only on the client through `useSyncExternalStore`; e2e pins `Asia/Bangkok` and checks a BE year.                                                                                                                                                                                                                                                                                                                              |
| The auth router rejects a request with no content-type before the hooks run, so the owner check never fires (AC2 empty-body case)                                                                                                                                                                       | T009 decided: Better Auth answers 400 to a zero-length or untyped body before the hooks run. T010 added the fallback: `POST` in `/api/auth/admin/[...all]/route.ts` returns `signUpClosedResponse()` for `/sign-up/email` when `hasOwner()`, before Better Auth parses the request.                                                                                                                                                               |
| A database owner bypasses the triggers                                                                                                                                                                                                                                                                  | Residual and accepted in ADR 0014 (one-role self-host).                                                                                                                                                                                                                                                                                                                                                                                           |

## Proof

| AC   | Proof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC1  | `test/integration/owner-bootstrap.test.ts` "concurrent first sign-ups" (N = 2, N = 10, 3 rounds each; barrier proves all N reached the insert; one 200, N−1 403 `ADMIN_SIGN_UP_CLOSED`; 1 user, 1 account, 1 session, 1 workspace)                                                                                                                                                                                                                                                                                         |
| AC2  | `owner-bootstrap.test.ts` "second sign-up": raw `Request` to `/api/auth/admin/sign-up/email` with a valid, an invalid and an empty body each gives 403 `ADMIN_SIGN_UP_CLOSED` (never 400), the four counts are unchanged, the body text does not match `/invit/i`; respondent sign-up gives 200                                                                                                                                                                                                                            |
| AC3  | `test/integration/form-version-guard.test.ts` "UPDATE is rejected": `$executeRawUnsafe` `UPDATE` of `id`, `schema`, `version`, `publishedAt` and `formId`, each rejected; row equal before and after                                                                                                                                                                                                                                                                                                                       |
| AC4  | `e2e/admin.spec.ts` "onboarding": fresh instance; blank name, invalid email and 7-character password each show a message; sign-up lands on the empty list signed in; `/sign-up` then leads to `/sign-in`                                                                                                                                                                                                                                                                                                                   |
| AC5  | `test/integration/upgrade-migration.test.ts` (0 admins: tables, no workspace; 1: workspace for that admin; 2: the command fails with the message, `to_regclass('workspace') IS NULL`, both admins intact)                                                                                                                                                                                                                                                                                                                  |
| AC6  | `owner-bootstrap.test.ts` "sign-in": unknown email and wrong password give the same status, code and message; with `rateLimit: true` and `x-forwarded-for`, the 4th attempt in 10 s gives 429; `signOut` action ends the session and `requireAdminPage()` throws a redirect to `/sign-in`                                                                                                                                                                                                                                  |
| AC7  | `test/integration/forms-actions.test.ts` "auth boundary" (each of the 5 actions with no cookie and with a respondent cookie → `UNAUTHORIZED`, row counts unchanged; unknown id → `NOT_FOUND`); `test/unit/route-allowlist.test.ts` unchanged; `pnpm lint`                                                                                                                                                                                                                                                                  |
| AC8  | `forms-actions.test.ts` "create" (locale `th`: draft parses, title given as `"  <Thai NFD>  "` stored trimmed and NFC, `meta.language` `th`, no fields, workspace, 0 versions, slug `^[A-Za-z0-9_-]{12}$`); `test/unit/forms-domain.test.ts` (blank, 200 Thai graphemes accepted, 201 refused)                                                                                                                                                                                                                             |
| AC9  | `form-version-guard.test.ts` "slug unique" (raw insert with an existing slug rejected); `forms-actions.test.ts` slug unchanged after rename and publish; `test/unit/forms-use-cases.test.ts` "slug collision retried"                                                                                                                                                                                                                                                                                                      |
| AC10 | `forms-queries.test.ts` (T022) "unreadable draft" (listed with `unreadable: true`, placeholder, no raw JSON field; status `draftUnreadable` without versions and `publishedDraftUnreadable` with them; the same test reads `en.json` and `th.json` and asserts the status and `admin.errors` keys and the two `th` texts); `forms-actions.test.ts` (T021, T032) rename refused, publish refused with `draft_unreadable` and with `version_unreadable`, delete with the readable version's title, then with the placeholder |
| AC11 | `test/integration/forms-queries.test.ts` "statuses and order" (three seeded forms; `draft_only`, `published v2`, `published v1 + changes`; `updatedAt desc`; empty list)                                                                                                                                                                                                                                                                                                                                                   |
| AC12 | `forms-actions.test.ts` "rename" (only `meta.title` changes, stored trimmed and NFC; version titles unchanged); `forms-queries.test.ts` (T022: rename, then rename back with a padded NFD copy of the published title, status gains and then loses changes)                                                                                                                                                                                                                                                                |
| AC13 | `forms-actions.test.ts` "delete" (never-published removed without a name; published: missing or wrong name refused; `"  <Thai title NFD>  "` accepted, form and versions gone)                                                                                                                                                                                                                                                                                                                                             |
| AC14 | `forms-actions.test.ts` "publish refusals" (`no_questions`; `field_type_changed` with label; `version_unreadable`; 0 versions written); `test/unit/publish-messages.test.ts` (T031) renders that issue in `en` and `th` with the label and asserts the exact `blocked.versionUnreadable` texts; `forms-queries.test.ts` (T033) asserts `publishBlocked: "version_unreadable"` (value only)                                                                                                                                 |
| AC15 | `forms-actions.test.ts` "publish" (v1 then v2, `publishedAt` set, `schema` equals the parsed draft, draft unchanged; two concurrent `publishForm` use-case calls with a `formVersion.create` barrier, so both reach the insert → exactly one new version, the other exactly `CONFLICT`: the barrier makes both pass the `no_changes` check before either inserts, so `no_changes` cannot occur; 5 repeats)                                                                                                                 |
| AC16 | `forms-actions.test.ts` forced publish without changes refused, no row; `forms-queries.test.ts` `publishBlocked: "no_changes"`; `e2e/admin.spec.ts` button disabled with the reason visible                                                                                                                                                                                                                                                                                                                                |
| AC17 | `form-version-guard.test.ts` "single DELETE rejected" (raw SQL, row still there) and "form delete cascades" (versions gone); `forms-actions.test.ts` asserts the exported actions are exactly `createForm`, `renameForm`, `deleteForm`, `publishForm`                                                                                                                                                                                                                                                                      |
| AC18 | `forms-queries.test.ts` versions newest first with number, `publishedAt` and title, and "not published yet" as an empty list; `e2e/admin.spec.ts` time text in `Asia/Bangkok`                                                                                                                                                                                                                                                                                                                                              |
| AC19 | `test/unit/messages-parity.test.ts`; `publish-messages.test.ts` (every `PUBLISH_ISSUE_CODES` and refusal key in `en` and `th`); `e2e/admin.spec.ts` main flow in `th`, version date shows a BE year                                                                                                                                                                                                                                                                                                                        |
| AC20 | `e2e/admin.spec.ts` axe (`en`, `th`) on sign-up, sign-in, list, form page and open delete dialog; keyboard-only create, rename, publish and delete; focus returns to the Delete trigger after cancel                                                                                                                                                                                                                                                                                                                       |
