# Spec quality checklist — 002-renderer

Built-in, **author-owned** checklist for [spec.md](../spec.md): written by `/spec`, re-evaluated by
`/clarify`. `[x]` means the author's own evaluation found the item satisfied; `[ ]` items say why
not. Reviewer-owned checklists (`/checklist`) are separate files and are never ticked here.

Re-evaluated: 2026-12-06 after the clarify write-back (three answers, Claude decisions with the
owner unavailable). Still 20 / 20 requirements and 28 acceptance criteria. The unticked items are
unchanged.

Evaluated: 2026-12-06, first draft of spec.md, written after the owner answered intent decisions
1–4 the same day (1A, 2A, 4A as drafted; 3 changed to 3B, Buddhist Era date entry), logged under
`## Clarifications` → `### Session 2026-12-06`.

## Content quality

- [x] No implementation details: no file paths, libraries or code structure. The only API names
      used are the ones ADR 0007 and intent.md already fix (`defineFieldUI`,
      `createFieldUIRegistry`, `<FormRenderer>`, `Render`, `Settings`, `Chart`, `onSubmit`,
      `upload`, `locale`) and the public `@songnoi/schema` names the behaviour depends on
      (`validateResponse`, `countGraphemes`, `generateId`, `idSchema`, `issueSchema`,
      `parseFormSchema`). Kanit and axe are named because ADR 0003 and ADR 0006 name them. How
      styles reach consumers (intent open question 1) is left to the plan.
- [x] Each part says what and why; "how" is deferred to `/impl-plan`.
- [x] Sections are in the required order, with schema impact first ("No change"). `##
Clarifications` follows `## Flags`.
- [x] Both worlds considered. The respondent sees `<FormRenderer>`, and the admin sees `Settings`
      through 004. What must not cross is covered in Edge cases (Permission): `Settings` is
      mounted only in the admin world, admin-written text is rendered as plain text, answers and
      file IDs are untrusted, and the dev page is absent from production.
- [x] Written in English; the user-facing strings it introduces are required in `en` and `th`
      (R15).

## Requirement completeness

- [x] No `[NEEDS CLARIFICATION]` markers: **0 used**. Points intent.md did not settle are marked
      **(Claude decision, owner unavailable 2026-12-06)**, for the owner to confirm at plan
      approval: - R3 (unsupported-field notice plus a development warning); - R12 (years below
      2400 BE refused in Thai forms); - R14 (MB = 1,000,000 bytes); - R18 (dev route absent in
      production); - the R7 refinement (blur on an untouched field shows nothing); - Flag 5
      (manual screen-reader pass is a release check, not a 002 blocker).
- [x] Owner answers are written into the sections they affect (R7, R12, R13, R15, Edge cases, AC15,
      AC16, Flags 1 and 5) and logged under `## Clarifications`. The "BE not supported in MVP"
      flag is removed per decision 3B.
- [x] Requirements are numbered, testable, and each is tagged with at least one user story.
- [x] Requirement count within the ADR 0006 limit: **20 / 20**, plus **28** acceptance criteria.
      Fitted at family grain, with one per-type table, so the 002a/002b split is not triggered.
      The fallback split is stated in Flag 6.
- [x] Every user story has a priority, who / want / so that, and an "Independent test" line.
- [x] Every story is independently demonstrable: - US1 with the fixture field; - US2 with one `text` field plus the fixture field; - US3 per field family; - US4 per `Settings` panel; - US5 with axe, the keyboard run and the parity test; - US6 with the dev route.
- [x] Edge cases cover empty, failure, permission, i18n (en/th) and limit cases, including every
      case the intent names: - Thai digits and grouping; - the date-time offset, plus the daylight-saving gap; - the grapheme counter, with no cutting at `maxLength`; - blank "Other" text; - `maxFiles`, `maxSize` and `allowedTypes`; - an upload that is missing, rejected or pending; - a missing UI binding and a plugin `Render` that throws; - locale and form language that differ; - a Gregorian year typed into a Thai form.
- [x] Scope is bounded: - `Chart` (008), Builder layout and drag-and-drop (004), the server submit and locale wiring
      (005), and the real upload (006) are named seams only (R20); - label, help and required editing belong to 004; - no conditional logic or theme.
- [x] Intent open questions handled: - 1 → plan, named in R19; - 2 → R18 (Claude decision); - 3 → not triggered, fallback in Flag 6; - 4 → Flags 2 and 3; - 5 → owner answered 2026-12-06 (Clarifications).

## Feature readiness

- [x] Roadmap phase stated (MVP) with a one-line reason.
- [x] Every acceptance criterion is provable by a type test, component test, unit test, Playwright
      e2e, axe run or build/lint check, with concrete inputs where conversions are involved (AC12
      number table, AC15 BE and offset cases, AC19 MB to bytes).
- [x] Every acceptance criterion cites the requirement(s) it proves.
- [x] Every requirement is proven by at least one acceptance criterion (trace below). The
      screen-reader behaviour of the custom date entry beyond axe and keyboard tests is a named
      residual risk, with a manual pass as a `v0.1.0-alpha.1` release check (Flag 5). It is not an
      AC. The Gregorian-year mis-entry risk is mitigated by R12 and proven by AC15.
- [x] ADR 0006 exit check is included: - AC25: the dev page shows every field in `en` and `th`; - AC11–AC18 and AC23: component tests per field; - AC24: axe.
- [x] Flags list every conflict found with the brief, the constitution and the ADRs: - Flag 1: ADR 0003 and the wording of constitution 13; - Flag 2: ADR 0011 is Proposed; - Flag 3: brief §5 and §10; - Flag 4: constitution 14; - Flag 5: the custom date entry; - Flag 7: no BI creep.
- [ ] Brief and ADR follow-ups resolved. Still open as known gaps: the brief §5/§10 amendment and
      ADR 0011 acceptance (owner actions), and the ADR 0003 amendment (made in the plan). None of
      them blocks `/impl-plan`.

## Constitution (principles relevant to this item)

- [x] 1 Schema is the hero: no schema change. The renderer reads parsed schemas and validates with
      the core (R5, R14).
- [x] 2 Dogfood the plugin API: built-ins are bound and registered only through public calls, and
      a fixture plugin proves it (R1, R2, AC2). Label, help and errors are wrapped around every
      field alike (R4).
- [x] 3 Self-host first: no third-party runtime requests and no font loading (R16, R19, AC27).
- [x] 4 Two separate worlds: not exercised (no auth surface). Host duties are stated under Edge
      cases (Permission).
- [x] 5 No in-house BI: no `Chart`, no aggregation (Flag 7).
- [x] 7 Small scope: MVP item 002 only. Later-item seams are described, not built (R20).
- [x] 11 Test first: every acceptance criterion maps to a test or check.
- [x] 12 Type safety: binding types derive from the core, proven by type tests (R1, AC1).
- [x] 13 Multilingual by default: `en`/`th` texts with key parity, every issue code mapped, Thai
      typography (R6, R15, R16). Wording vs. package-owned files is in Flag 1.
- [ ] 14 Server Components by default (SHOULD): the renderer is client-side by nature. The plan's
      Constitution check must justify it (Flag 4).
- [x] 15 Accessible and usable UI (SHOULD): WCAG 2.1 AA behaviours and the Nielsen check are
      required (R17), proven by AC16, AC23 and AC24.

## Traceability (requirement → acceptance criteria)

| Req | Proven by  | Req | Proven by        |
| --- | ---------- | --- | ---------------- |
| R1  | AC1        | R11 | AC14             |
| R2  | AC2, AC3   | R12 | AC15, AC16       |
| R3  | AC4        | R13 | AC17, AC18       |
| R4  | AC5        | R14 | AC19, AC20       |
| R5  | AC6        | R15 | AC21             |
| R6  | AC7        | R16 | AC22             |
| R7  | AC8, AC9   | R17 | AC16, AC23, AC24 |
| R8  | AC6, AC10  | R18 | AC24, AC25       |
| R9  | AC11       | R19 | AC26, AC27       |
| R10 | AC12, AC13 | R20 | AC1, AC28        |

## Story → requirements

| Story                               | Requirements                    |
| ----------------------------------- | ------------------------------- |
| US1 — Bind a field UI (P1)          | R1, R2, R3, R19, R20            |
| US2 — Fill in and submit (P1)       | R3, R4, R5, R6, R7, R8, R20     |
| US3 — Answer every built-in (P2)    | R5, R9, R10, R11, R12, R13, R17 |
| US4 — Configure each built-in (P2)  | R6, R14, R17                    |
| US5 — Thai/English, accessible (P2) | R6, R7, R12, R15, R16, R17, R19 |
| US6 — Dev page (P3)                 | R18                             |
