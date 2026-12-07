# ADR 0016 — React Hook Form for admin forms

Status: Accepted · Date: 2026-12-07 · Work item: `.claude/plans/2026-12-07-int-dev-adoption.plan.md`
(M4, S13) · Read by: 004 `builder`

## Context

int-dev's forms rule (`.claude/rules/forms.md`, a SongNoi copy of int's `react-hook-form.md`)
uses React Hook Form (RHF) with a Zod resolver for forms that need it, and plain
`<form action>` forms otherwise. SongNoi's admin forms from 003 (`title-form.tsx` with
`create-form.tsx` and `rename-form.tsx`, and `delete-form-dialog.tsx`) are short and hand-wire
their state with `useState` + `useTransition`. 004 `builder` adds settings panels with many
controlled inputs, dependent fields and live validation, which is what RHF is for. The owner
chose to add RHF now and move the 003 admin forms onto it, so 004 starts from one pattern (plan
Gate 1 D5 = C, 2026-12-07).

## Decision

1. **Dependencies:** `react-hook-form` and `@hookform/resolvers` (its `zodResolver`) in
   `apps/web` only, pinned exact like every other dependency.
2. **Scope:** the admin (form creator) forms in `apps/web/src/app/(admin)/(signed-in)/`: the
   shared `TitleForm` (create and rename) and the delete confirmation. New admin forms use RHF.
3. **Not in scope:**
   - Sign-in and sign-up (`sign-in-form.tsx`, `sign-up-form.tsx`) stay as they are: they talk to
     Better Auth's client, not to Server Actions, already have field-error tests, and gain nothing
     from RHF today. Moving them is a later, separate change.
   - The respondent world: `@songnoi/renderer` validates answers with the Form Schema's own Zod
     schemas through its own engine (ADR 0007, 0013) and must not depend on RHF (it is a
     published package with no form library).
4. **Validation:** the Zod schema given to `zodResolver` is a UX check only (e.g. a blank title).
   The domain keeps every rule and the use case checks again (constitution §9, ADR 0005). Error
   messages are i18n keys (ADR 0003), translated when shown. ADR 0005 keeps `src/app/` from
   importing a module's `application/`, so the client schema lives next to the form that uses it.
5. **Server errors:** a Server Action's `VALIDATION_FAILED` for a field becomes
   `setError(<field>, …)` and focuses the field; other errors go to the form's `role="alert"`
   region. Actions and their inputs do not change.

## Consequences

- One form pattern for 004 and later admin screens; field errors are tied to their input
  (`aria-invalid` + `aria-describedby`) in one place.
- Two small dependencies (plus `@standard-schema/utils`, pulled in by the resolvers), bundled with
  the app, so self-host is unaffected (constitution §3).
- Admin forms and auth forms use different patterns until auth moves too.

## Alternatives rejected

- **Plain `<form action>` + `useActionState` for the admin forms** (plan option A): the rule's
  default for short forms, but 004 would introduce RHF anyway and the two patterns would meet in
  the same screens.
- **RHF everywhere, including sign-in, sign-up and the renderer:** churn in auth for no gain, and
  a form-library dependency in a published package.

## Change log

- 2026-12-07 — first version, Accepted (owner chose D5 = C at Gate 1 of the int adoption plan).
