# 003 — Owner and forms: owner onboarding, workspace, `Form` and publish

Roadmap: brief §10 MVP, ADR 0006 milestone M2 (item 003, depends on 001 and 002, both done).
Binding decisions: ADR 0010 (identity), ADR 0009 (versioning), ADR 0012 (Form Schema v1),
ADR 0005 (Server Actions), ADR 0002 (separate auth instances), ADR 0003 (en + th).
Decisions marked * are worker-decided, owner to confirm at plan approval.

## Problem

- Nothing in `apps/web` lets a person own an instance or hold a form. The admin Better Auth
  instance exists (ADR 0002), but its "first admin only" guard is a `count()` in a
  `databaseHooks.user.create.before` hook (`apps/web/src/modules/auth/admin/instance.ts`), which
  is racy: two simultaneous first sign-ups can both pass. ADR 0002 records this as a known gap.
- There is no `Workspace`, `Form` or `FormVersion` table. The Builder (004), respond flow (005)
  and analytics (008) all need a stored form and an immutable published version to point at.
- ADR 0009 requires that a published version never changes and that stable `fieldId`s are checked
  against earlier versions. No code enforces this yet, and no layer below the app prevents an
  update to a published row.

## Outcome

- Owner onboarding (ADR 0010):
  - sign-up (name, email, password) is offered only while no admin exists; the check, user
    insert and workspace creation run in one transaction with a unique guard, so two simultaneous
    first sign-ups cannot both win;
  - once an owner exists the sign-up page is not offered and the server rejects any further admin
    sign-up; sign-in and sign-out work.
- One implicit workspace is created with the owner; every `Form` carries `workspaceId`.
- `Form` model: `id`, `workspaceId`, `slug`, `draftSchema` (Form Schema v1, read only through
  `parseFormSchema`), and its versions.
- Admin can list, create, rename and delete forms:
  - create asks for a title; language defaults to the current UI locale (en or th);
  - rename edits `draftSchema.meta.title` only; published versions keep their title until the
    next publish;
  - list shows title, status (draft only, published vN, unpublished changes) and updated time;
  - delete is a real delete after a confirm dialog; a form that was ever published also needs the
    owner to type the form title to confirm; no trash.*
  - `slug` is a random 12-character URL-safe string from `generateId`, set at creation and never
    changed in MVP; 005's share link uses it.*
- Publish validates the draft with `@songnoi/schema`, including `checkVersionHistory` against the
  earlier versions, then creates `FormVersion` n+1 with `publishedAt`. Earlier versions are never
  updated, and the database rejects an update to a published version.
  - Publishing a form with zero questions is refused with a clear message.* The Publish button and
    a version list ship here; tests seed questions directly; it is useful in practice once 004's
    builder lands.*
- All admin UI text exists in en and th. Every mutation is a Server Action built with
  `defineAction` with auth `"admin"`; no new route handlers.
- Exit check (ADR 0006): integration tests for the owner bootstrap race, a second admin sign-up
  rejected, and a published version that cannot be updated.
- Seams left open: 004 edits `draftSchema` and calls publish; 005 adds `Response` and `Answer`
  tables and the share link, joining Answer to Response to FormVersion (no denormalised
  `formId`, no brief change*); 006 files; 007 export and webhook; 008 analytics.

## Users

- **Admin (the owner; the only user of this item)**: signs up once on a fresh instance, then
  signs in to manage forms in Thai or English. There is exactly one admin account in MVP.
- **Respondents**: not touched. The respondent auth instance and any respond UI belong to 005.

## Constraints

- Roadmap phase: MVP. No invitations, roles or multiple workspaces (Phase 3). No password reset
  (ADR 0010: a CLI or Compose command, documented in 009). Do not pull in work from 004 to 009.
- The bootstrap guard must be atomic at the database level (a unique constraint plus one
  transaction), not an application `count()`; it replaces the hook in ADR 0002 and must stay
  inside the admin Better Auth instance.
- Admin and respondent auth stay separate (brief §2 rule 4); this item changes only the admin side.
- Immutability of published versions is enforced in the database, not only in the use case.
- `draftSchema` is read only through `parseFormSchema`; the app never trusts raw JSON from the
  database. Clean-architecture boundaries and `defineAction` follow ADR 0005 and `docs/standards.md`.
- Integration tests run against real Postgres (`pnpm test:integration`); the race test must
  issue concurrent sign-ups, not sequential ones.
- Sizing check: one item, one roadmap row, 3 or fewer user stories (onboarding, form CRUD,
  publish). It should fit in 20 requirements and 40 tasks, so no split is proposed. If the plan
  pushes past that, split at "onboarding" versus "forms and publish".

## Open questions

- Delete* (worker-decided): real delete after a confirm dialog, with a typed-title check once the
  form was ever published, and no trash. Owner to confirm; the alternative is soft delete.
- ADR 0009 `Answer.formId`* (worker-decided): no denormalised column; 005 and 008 join Answer to
  Response to FormVersion. Owner to confirm; no brief change is needed.
- Slug* (worker-decided): random 12-character slug at creation, immutable in MVP. Owner to confirm
  that a custom or editable slug can wait.
- Publish UI* (worker-decided): ship the Publish button and version list now, refuse zero-question
  forms, and rely on seeded questions in tests until 004. Owner to confirm.
- Does a form whose draft equals the latest published version still allow Publish (no new
  version)? Proposed: no, the button is disabled when there are no unpublished changes. Decide in
  the spec.
- After sign-up, is the owner signed in straight away (no email verification in MVP)? Proposed:
  yes. Decide in the spec.
