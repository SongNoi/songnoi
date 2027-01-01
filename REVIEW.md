# Review checklist

Product passes for SongNoi. `/code-review` runs them on top of int's review checklist (override
in `.claude/rules/int.md`), against the diff, its plan in `.claude/plans/` (and PRD in
`.claude/prds/`, if any) and `docs/constitution.md`.

## 1. Acceptance criteria

- Every R# of the plan (and every acceptance criterion of the PRD) is implemented **and** proven
  by the story's isolated test.
- Bug fixes include a regression test; no test was weakened to make it pass.
- Every `[x]` story in the plan is actually done in the diff.
- No work from a later roadmap phase than the plan's Intent states.

## 2. Constitution and brief violations (`docs/constitution.md`, brief §2, §6, §11)

- Schema is the source of truth; built-in fields go through public `defineField`.
- `Response` references `FormVersion`; published versions immutable; Response + Answer in one
  transaction; applied migrations untouched.
- Clean architecture boundaries hold; mutations are `defineAction` Server Actions; route
  handlers only on allow-listed paths (ADR 0005).
- UI text comes from `apps/web/messages/{en,th}.json`, or from a published package's own
  `en`/`th` tables with tested key parity (ADR 0003); no hard-coded user-facing strings.
- No in-house BI (pivot tables, custom formulas, drag-drop dashboards), no custom condition
  language (use JSON Logic).

## 3. Security

- Admin and respondent auth stay separate: no shared sessions, roles or routes that let a
  respondent reach admin data or actions.
- No data or files leave the user's machine: no third-party telemetry, CDNs for user content,
  or external storage beyond the self-hosted S3/MinIO.
- No secrets, tokens or `.env` values in the diff.
