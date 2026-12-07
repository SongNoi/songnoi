# 003 — Owner and forms: tasks

Inputs: [spec.md](./spec.md) (US1–US3, R1–R19, AC1–AC20), [plan.md](./plan.md) (approved
2026-12-07; ADR 0014 Accepted, ADR 0002 and 0009 amended). Paths are relative to the repo root;
`W` = `apps/web`. 39 tasks (limit 40, ADR 0006), so the plan's 003a/003b slice fallback is not
needed. There is one task of slack. `@songnoi/schema` and `@songnoi/renderer` are not touched, so
there is no changeset.

Conventions for every task:

- A test task is written first and must fail for the right reason before the implementation task
  after it. It names the criterion it proves.
- Integration tests run on real Postgres (`docker compose up -d postgres`,
  `pnpm test:integration`); unit tests with `pnpm test`; e2e with `pnpm --filter @songnoi/web e2e`
  after `pnpm build`.
- The migration file is written **once** (the protect-files hook blocks edits to an existing
  migration). While unmerged, delete and recreate it instead of editing it.
- Every new admin text is added to `W/messages/en.json` and `W/messages/th.json` in the same task
  that renders it. `test/unit/messages-parity.test.ts` stays green.
- If the build diverges from `plan.md` or this file, update them in the same commit
  (constitution 18).
- Each phase ends green on `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`,
  `pnpm test:integration`.

## Phase 1 — Setup

- [ ] T001 [P] Add the e2e database: `global-setup.ts` creates and migrates `songnoi_e2e` and truncates it; Playwright config gets `globalSetup`, `E2E_DATABASE_URL` (default `…/songnoi_e2e`) and `timezoneId: "Asia/Bangkok"`; CI creates the database and sets the variable. The existing smoke tests stay green — `W/e2e/global-setup.ts`, `W/playwright.config.ts`, `.github/workflows/ci.yml`
- [ ] T002 [P] Add the integration request harness: mutable mock state for `next/headers` (cookie headers, `cookies().set` stub) and `next-intl/server` (`getLocale`, `getTranslations`), with a helper that signs up or signs in through `adminAuth.handler` and returns the cookie — `W/test/integration/next-request.ts`

## Phase 2 — Foundational

Blocking for every story: the migration, the database-enforced owner guard, and the pure form
rules. The two reliability checks the owner asked for come first: T003 (drift) and T008 (race).

- [ ] T003 [P] Write the drift test: run `pnpm --filter @songnoi/web db:check` (exit 0 means no drift) and query `pg_catalog` for the `admin_user_is_owner_check` CHECK, both trigger functions, both triggers, the `isOwner` unique index and the `workspace`, `form`, `form_version` tables. If Prisma cannot express the CHECK or triggers and `db:check` reports drift, STOP and revise ADR 0014 (plan Risks); the catalog assertions are then the recorded drift guard for these objects (proves AC: R2/R15 schema objects exist, no `db:check` drift) — `W/test/integration/db-drift.test.ts`
- [ ] T004 [P] Write the version-guard tests against raw SQL, bypassing all app code: `UPDATE` of `schema`, `version`, `publishedAt` and `formId` is each rejected and the row is unchanged (proves AC: AC3); a second form with an existing slug is rejected (proves AC: AC9, constraint part); `DELETE` of one version while its form exists is rejected, and deleting a form with 2 versions removes both (proves AC: AC17, database part); a second `admin_user` insert is rejected — `W/test/integration/form-version-guard.test.ts`
- [ ] T005 [P] Write the upgrade test on the scratch database `songnoi_upgrade_test` (created if missing, `public` reset per case): run the auth migration, seed 0, 1 or 2 admins, run the new migration with `prisma db execute`. 0 admins: tables exist and no workspace. 1 admin: one workspace owned by that admin. 2 admins: the run fails with the "upgrade stopped" message, `to_regclass('workspace') IS NULL`, both admins intact (proves AC: AC5) — `W/test/integration/upgrade-migration.test.ts`
- [ ] T006 Make T003–T005 pass. Edit the models (`AdminUser.isOwner @unique @default(true)` and `workspace`; `Workspace`, `Form`, `FormVersion`). Generate the DDL with `prisma migrate diff --script`, review it, then write the migration once in plan order: R4 `DO $$` check, DDL, `CHECK ("isOwner")`, backfill, `songnoi_create_owner_workspace()` with its `AFTER INSERT` trigger, `songnoi_guard_form_version()` with its `BEFORE UPDATE OR DELETE` trigger. `20261104141718_auth` is not edited — `W/prisma/schema.prisma`, `W/prisma/migrations/<timestamp>_owner_and_forms/migration.sql`
- [ ] T007 Write the AC1 race test: build its own `PrismaClient` (`PrismaPg`, pool `max: 20`) with a `query.adminUser.create` barrier that waits until all N inserts have arrived, or 2 s pass; issue N sign-ups with `Promise.all` for N = 2 and N = 10; assert all N reached the insert, one `200`, N−1 `403 ADMIN_SIGN_UP_CLOSED`, and exactly 1 row each in `admin_user`, `admin_account`, `admin_session` and `workspace` (proves AC: AC1) — `W/test/integration/owner-bootstrap.test.ts`
- [ ] T008 Write the AC1 reliability test: the same race with a fresh truncated database per iteration, repeated 20 times for N = 10 and 20 times for N = 2 (`{ repeats: 20 }`), every iteration asserting the full T007 invariants and no orphan rows. Fails on any single bad iteration (proves AC: AC1, reliable under repetition) — `W/test/integration/owner-bootstrap.test.ts`
- [ ] T009 Write the closed sign-up and validation tests: with an owner present, a raw `Request` to `/api/auth/admin/sign-up/email` gives `403`, the admin, credential, session and workspace counts are unchanged and the body does not match `/invit/i`; respondent sign-up still gives `200` (proves AC: AC2); a blank name, an invalid email and a 7- or 129-character password give `400 VALIDATION_FAILED` and write nothing (supports AC: AC4, server part) — `W/test/integration/owner-bootstrap.test.ts`
- [ ] T010 Make T007–T009 pass. Add `sign-up-input.ts` (shared pure Zod rule). In `createAdminAuth(db, env, { rateLimit? })`: Prisma adapter with `transaction: true`, password 8–128, `hooks.before` on `/sign-up/email` (validate, then refuse when `hasOwner`), `hooks.after` (rewrite a failed insert to `403 ADMIN_SIGN_UP_CLOSED` when an owner now exists), the new closed message without "invitation", `nextCookies()` last, `databaseHooks` removed, `hasOwner(db)` exported. Run `auth-isolation.test.ts` unchanged and green, then run T007–T008 10 times in a row (`for i in $(seq 10)`) with no failure — `W/src/modules/auth/admin/sign-up-input.ts`, `W/src/modules/auth/admin/instance.ts`
- [ ] T011 [P] Write the forms domain tests: `titleProblem` (blank, 200 Thai graphemes accepted, 201 refused; proves AC: AC8, grapheme part); `newDraft` parses with `fields: []` and the given language; `withTitle` changes only `meta.title`; `sameSchema` equal for reordered keys (proves AC: AC12, draft-only part); `formStatus` (`draft_only`, `published`, changes, `null` for an unreadable draft; supports AC: AC11); `confirmationName` order and `normalizeName` NFC with a Thai title (supports AC: AC10, AC13); `PUBLISH_ISSUE_CODES` covers every code `checkVersionHistory` returns — `W/test/unit/forms-domain.test.ts`
- [ ] T012 Make T011 pass: `fieldRegistry`, `readSchema`, `titleProblem`, `newDraft`, `withTitle`, `sameSchema`, `formStatus`, `confirmationName`, `normalizeName`, `PUBLISH_ISSUE_CODES`, `PUBLISH_REFUSALS`. It imports only `zod` and `@songnoi/schema` (constitution 9) — `W/src/modules/forms/domain/form.ts`

## Phase 3 — Become the owner and sign in (P1)

Goal (US1): on an empty database, sign up and land signed in on the empty form list. Sign out, sign
in again. A second sign-up is refused. The backend guard (T010) is already in place.

- [ ] T013 [P] [US1] Add the sign-in tests: an unknown email and a wrong password give the same status, code and message; with `rateLimit: true` and an `x-forwarded-for` header, the 4th attempt in 10 s gives `429`; the `signOut` action ends the session and `requireAdminPage()` then throws a redirect to `/sign-in`, or to `/sign-up` while no admin exists (proves AC: AC6) — `W/test/integration/owner-bootstrap.test.ts`
- [ ] T014 [P] [US1] Write the onboarding e2e on the fresh `songnoi_e2e` instance: blank name, invalid email and a 7-character password each show a message and none reaches the server; a valid sign-up lands signed in on the empty form list; sign out and sign in again; `/sign-up` then leads to `/sign-in` (proves AC: AC4) — `W/e2e/admin.spec.ts`
- [ ] T015 [US1] Make T013 pass: `signOutAdmin()` in the admin guard; the `signOut` action (`defineAction({ auth: "admin" })`) with no domain or application files; `composition.ts` `owner: { signOut }`; `requireAdminPage()` redirecting to `/sign-in`, or to `/sign-up` while no owner exists — `W/src/modules/auth/admin/guard.ts`, `W/src/modules/owner/actions.ts`, `W/src/composition.ts`, `W/src/app/(admin)/require-admin-page.ts`
- [ ] T016 [US1] Build the sign-up page: the Better Auth browser client with `basePath: "/api/auth/admin"` (the base path moves out of `server-only` code), a sign-up page that redirects to `/sign-in` once an owner exists and to `/` when signed in, and a client form with labelled fields, the 8–128 hint, per-field errors (`aria-invalid`, `aria-describedby`), a `role="alert"` summary, the "sign-up closed" message for `403`, and `router.replace("/")` on success; `admin.auth.signUp.*` keys in `en` and `th` (R1, R3, R18, R19) — `W/src/modules/auth/admin/client.ts`, `W/src/app/(admin)/sign-up/page.tsx`, `W/src/app/(admin)/sign-up/sign-up-form.tsx`, `W/messages/en.json`, `W/messages/th.json`
- [ ] T017 [US1] Build the sign-in page: it redirects to `/sign-up` while no owner exists and to `/` when signed in; the client form shows one "email or password is wrong" text for `401` and "too many attempts, wait N s" for `429`; `admin.auth.signIn.*` keys in `en` and `th` (R5, R18, R19) — `W/src/app/(admin)/sign-in/page.tsx`, `W/src/app/(admin)/sign-in/sign-in-form.tsx`, `W/messages/en.json`, `W/messages/th.json`
- [ ] T018 [US1] Build the signed-in shell: `(signed-in)/layout.tsx` calls `requireAdminPage()` and shows the app name, a forms link and the sign-out button; `(signed-in)/page.tsx` replaces the old welcome page and for now renders only the empty state (T028 swaps in the real list); remove `(admin)/page.tsx` and the `admin.home` keys; add `admin.auth.signOut.*` and the empty-state keys. T014 passes after this task — `W/src/app/(admin)/(signed-in)/layout.tsx`, `W/src/app/(admin)/(signed-in)/sign-out-button.tsx`, `W/src/app/(admin)/(signed-in)/page.tsx`, `W/src/app/(admin)/page.tsx`, `W/messages/en.json`, `W/messages/th.json`
- [ ] T019 [US1] Make the locale smoke tests independent of whether an owner exists: run them on `/sign-in` and assert only `lang` and persistence; the 404 test stays (decision 10) — `W/e2e/smoke.spec.ts`

## Phase 4 — Manage forms (P1)

Goal (US2): signed in with the `th` UI, create a form, see it in the list as a Thai draft with no
versions, rename it, delete it after the confirm dialog (typed title when it has a version).

- [ ] T020 [P] [US2] Write the use-case unit tests with a fake `FormRepository`: create retries `generateId` on `"slug_taken"` up to 3 times then throws, and never changes a slug on rename (proves AC: AC9, retry part); blank and 201-grapheme titles give `VALIDATION_FAILED` with `field: "title"` (supports AC: AC8); rename of an unreadable draft gives `draft_unreadable` (supports AC: AC10); delete of a form with versions refuses a missing or wrong `typedName` with `confirmName` `mismatch` and accepts the NFC-normalised trimmed name; an unknown form gives `NOT_FOUND` (supports AC: AC7, AC13) — `W/test/unit/forms-use-cases.test.ts`
- [ ] T021 [P] [US2] Write the action tests on real Postgres (`next-request.ts` mocks): `createForm`, `renameForm`, `deleteForm` and `signOut` with no cookie and with a respondent cookie give `UNAUTHORIZED` and leave row counts unchanged, an unknown form ID gives `NOT_FOUND`, `pnpm lint` and `route-allowlist.test.ts` stay green (proves AC: AC7, non-publish part); create in locale `th` stores a draft that parses with the given title, `meta.language` `th`, no fields, the workspace, 0 versions and a slug matching `^[A-Za-z0-9_-]{12}$` (proves AC: AC8); rename changes only the draft `meta.title`, version titles are unchanged, the slug is unchanged (proves AC: AC12; AC9, rename part); a seeded unreadable draft refuses rename and delete succeeds with the latest readable version's title, then with the placeholder when no version reads (proves AC: AC10, actions part); a never-published form deletes with no name; a published form refuses a missing or wrong name, accepts `"  <Thai title>  "`, and removes the form and every version (proves AC: AC13) — `W/test/integration/forms-actions.test.ts`
- [ ] T022 [P] [US2] Write the list-query tests: three seeded forms (never published, v2 with no changes, v1 with a renamed draft) show `draft_only`, `published v2` and `published v1, unpublished changes` ordered by `updatedAt desc`; an empty workspace gives an empty list (proves AC: AC11); a seeded form with an unknown field type is listed `unreadable: true` with the placeholder title and no raw JSON field (proves AC: AC10, list part) — `W/test/integration/forms-queries.test.ts`
- [ ] T023 [P] [US2] Write the accessibility e2e: axe passes in `en` and `th` on the sign-up page, sign-in page, form list, form page and the open delete dialog; create, rename and delete work by keyboard alone; focus returns to the Delete trigger after cancel (proves AC: AC20; publish keyboard part is added in T034) — `W/e2e/admin.spec.ts`
- [ ] T024 [US2] Make T020 pass: the `FormRepository` port, `createForm`, `renameForm`, `deleteForm` as plain functions, `AppException` codes and `details` as in the plan, and the slug retry. The port's `addVersion` is added in T035 — `W/src/modules/forms/application/forms.ts`
- [ ] T025 [US2] Add the Prisma adapter for `workspaceIdOf`, `insert`, `find`, `saveDraft` and `remove`; every query filters `workspace: { ownerId }`; `P2002` on the slug maps to `"slug_taken"`; rename sets `updatedAt` — `W/src/modules/forms/infrastructure/prisma-form-repository.ts`
- [ ] T026 [US2] Add the three admin actions with `defineAction({ auth: "admin" })` and Zod input: `createForm` takes the language from `getLocale()`, `deleteForm` passes the placeholder from `getTranslations("admin.forms")`, actions return data and never `redirect()`; lazy `forms` wiring in `composition.ts`. No action edits or removes a single version. T021 passes after this task — `W/src/modules/forms/actions.ts`, `W/src/composition.ts`
- [ ] T027 [US2] Add `listForms` and `getFormPage` (title, status, `questionCount`, `confirmName`, `hasVersions`; `null` when not found) reading Prisma directly and parsing through `readSchema`; view models never carry raw JSON. `versions` and `publishBlocked` come in T037. T022 passes after this task — `W/src/modules/forms/queries.ts`
- [ ] T028 [US2] Build the list and create UI: the list replaces the T018 empty shell (title in `lang={meta.language}` with `break-words`, status, `LocalTime`, link to the form page, "cannot be read" rows), the empty state with a create action, the inline `create-form.tsx` (errors tied to the input, goes to `/forms/{id}` on success), `local-time.tsx` (client, `useSyncExternalStore`, `<time dateTime>` UTC fallback, viewer's zone, UI locale), the `:lang(th)` line height in `globals.css`, and the `admin.forms.*` keys in `en` and `th` (R6, R9, R18, R19) — `W/src/app/(admin)/(signed-in)/page.tsx`, `W/src/app/(admin)/(signed-in)/create-form.tsx`, `W/src/app/(admin)/local-time.tsx`, `W/src/app/globals.css`, `W/messages/en.json`, `W/messages/th.json`
- [ ] T029 [US2] Build the form page for rename and delete: title, status and question count; `rename-form.tsx` (inline, read-only notice for an unreadable draft); `delete-form-dialog.tsx` (native `<dialog>` with `showModal()`, names the form, typed-name input keeps Delete disabled when `hasVersions` until the NFC-trimmed text matches `confirmName`, focus returns to the trigger); the `admin.form.*` keys for these parts in `en` and `th`. T023's non-publish parts pass after this task (R6, R10, R11, R19) — `W/src/app/(admin)/(signed-in)/forms/[formId]/page.tsx`, `W/src/app/(admin)/(signed-in)/forms/[formId]/rename-form.tsx`, `W/src/app/(admin)/(signed-in)/forms/[formId]/delete-form-dialog.tsx`, `W/messages/en.json`, `W/messages/th.json`

## Phase 5 — Publish an immutable version (P2)

Goal (US3): seed a draft with one question and publish v1; Publish is then disabled; rename and
publish v2; a draft with no questions or a type change is refused; the version list shows both.

- [ ] T030 [P] [US3] Extend the use-case unit tests: publish runs read, parse draft, refuse no fields, parse every version, refuse draft equal to latest, `checkVersionHistory`, then `addVersion(n + 1)`, and writes nothing before the last step; `no_questions`, `no_changes`, `draft_unreadable` and `version_unreadable` refusals; a `field_type_changed` issue carries `code`, `params` and the draft `label`; `addVersion` returning `"conflict"` gives `CONFLICT` (proves AC: AC14, AC16, server part; supports AC: AC15) — `W/test/unit/forms-use-cases.test.ts`
- [ ] T031 [P] [US3] Write the publish text tests: every `PUBLISH_ISSUE_CODES` entry and every `PUBLISH_REFUSALS` entry has an `en` and a `th` key that formats with its ICU params; `field_type_changed` renders in both locales with the question label (proves AC: AC14, message part; AC19, issue-code part). The existing `messages-parity.test.ts` passes with the new keys (proves AC: AC19, parity part) — `W/test/unit/publish-messages.test.ts`
- [ ] T032 [P] [US3] Extend the action tests: `publishForm` with no cookie and with a respondent cookie gives `UNAUTHORIZED` and writes nothing, an unknown form gives `NOT_FOUND` (proves AC: AC7, publish part); a draft with no questions is refused, and a draft that changes a v1 question's type is refused with `field_type_changed`, in both cases with no version written (proves AC: AC14); v1 then v2, each with `publishedAt`, `schema` equal to the parsed draft and the draft unchanged; two concurrent `publishForm` calls on a changed draft create exactly one new version and the other gets `CONFLICT` or `no_changes` (proves AC: AC15); a forced publish with no changes is refused and no row is written (proves AC: AC16, server part); the slug is unchanged after publish (proves AC: AC9, publish part); the exported actions are exactly `createForm`, `renameForm`, `deleteForm`, `publishForm` (proves AC: AC17, app part) — `W/test/integration/forms-actions.test.ts`
- [ ] T033 [P] [US3] Extend the query tests: versions newest first, each with number, `publishedAt` and the title it was published with, and an empty list for a never-published form (proves AC: AC18, data part); `publishBlocked` is `"no_changes"` for a published form with no changes, `"no_questions"` and `"draft_unreadable"` for those drafts (proves AC: AC16, view part) — `W/test/integration/forms-queries.test.ts`
- [ ] T034 [P] [US3] Write the main-flow e2e in `th` with `timezoneId: "Asia/Bangkok"`: seed one question through a Prisma client on `songnoi_e2e`; Publish creates v1, then the button is disabled with its reason visible (proves AC: AC16, UI part); rename and publish v2; the version list shows both newest first with title and a time text containing a Buddhist Era year such as `2569` (proves AC: AC18, UI part; AC19, main-flow and BE-year part); publish works by keyboard alone (proves AC: AC20, publish part) — `W/e2e/admin.spec.ts`
- [ ] T035 [US3] Make T030 pass: `publishForm` with `PUBLISH_REFUSALS` details and the issue `label` lookup; add `addVersion` to the port and the Prisma adapter, written as `$transaction([formVersion.create, form.update({ updatedAt: at })])` with `P2002` on `(formId, version)` mapped to `"conflict"` — `W/src/modules/forms/application/forms.ts`, `W/src/modules/forms/infrastructure/prisma-form-repository.ts`
- [ ] T036 [US3] Add the `publishForm` action (`auth: "admin"`) and its `composition.ts` wiring. T032 passes after this task — `W/src/modules/forms/actions.ts`, `W/src/composition.ts`
- [ ] T037 [US3] Add `versions` (newest first, title from the parsed version) and `publishBlocked` to `getFormPage`. T033 passes after this task — `W/src/modules/forms/queries.ts`
- [ ] T038 [US3] Build the publish UI: `publish-button.tsx` (disabled with the `publishBlocked` reason as visible text tied by `aria-describedby`, refusal issues as a list naming the question label, "published vN" after success, "try again" on conflict), the version list as an `<ol>` with `LocalTime` or "not published yet", and the `admin.form.publish.*` and `admin.form.versions.*` keys with every `publish.issues.<code>` in `en` and `th`. T031 and T034 pass after this task (R12–R14, R16, R18, R19) — `W/src/app/(admin)/(signed-in)/forms/[formId]/page.tsx`, `W/src/app/(admin)/(signed-in)/forms/[formId]/publish-button.tsx`, `W/messages/en.json`, `W/messages/th.json`

## Phase 6 — Polish

- [ ] T039 Run the ADR 0006 exit check and close out: on real Postgres, the three named tests are green together (`pnpm vitest run --project integration owner-bootstrap form-version-guard`: owner bootstrap race AC1, second admin sign-up rejected AC2, published version cannot be updated AC3); then the full gate (`format:check`, `lint`, `typecheck`, `test`, `test:integration`, `build`, `e2e`). Check that `plan.md` and this file match what was built, that `docs/adr/0014-…` still reads Accepted with the "known noise" note, and that no changeset is needed — `docs/work/003-owner-and-forms/plan.md`, `docs/work/003-owner-and-forms/tasks.md`

## Dependencies

- Phase order: 1, 2, then 3, 4, 5, 6. Phase 3 (US1) needs T010. Phases 4 and 5 need T006 and T012;
  they also need Phase 3 for the signed-in shell and sign-in.
- T006 depends on T003–T005. T010 depends on T006–T009. T012 depends on T011.
- T008 depends on T007 and T009 on T008 (one file); T013 follows T009 for the same reason.
- T015 depends on T010. T016–T019 depend on T015. T014 passes after T018.
- T024 depends on T012. T025 depends on T024. T026 depends on T024, T025 and T015. T027 depends on
  T012. T028 and T029 depend on T026 and T027.
- T035 extends T024 and T025; T036 extends T026; T037 extends T027; T038 extends T029. T034 needs
  T028 (`LocalTime`) and T038.
- T039 depends on everything.
- Requirement coverage: R1 T009/T014/T016; R2 T007/T008/T010; R3 T009; R4 T005/T006; R5 T013/T017;
  R6–R7 T020/T021; R8 T021/T022; R9 T022/T028; R10 T021; R11 T021; R12 T030/T032; R13 T032/T035;
  R14 T032/T033; R15 T004; R16 T033/T034; R17 T021/T032; R18 T031/T034; R19 T023.

## Parallel opportunities

- Phase 1: T001 and T002.
- Phase 2: T003, T004, T005 (three test files), and T011 alongside any of T007–T009.
- Phase 3: T013 and T014 (tests); after T015, T016 and T017 can be drafted apart but both edit the
  message files, so merge them one at a time.
- Phase 4: T020, T021, T022 and T023 (four test files). After T026 and T027, the two UI tasks touch
  different files but both edit the message files.
- Phase 5: T030, T031, T032, T033 and T034.
