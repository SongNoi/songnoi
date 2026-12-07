# Spec quality checklist — 003-owner-and-forms

Built-in, **author-owned** checklist for [spec.md](../spec.md). `/spec` writes it and `/clarify`
re-evaluates it. `[x]` means the author's own evaluation found the item satisfied; each `[ ]` item
says why not. Reviewer-owned checklists (`/checklist`) are separate files and are never ticked here.

Evaluated: 2026-12-07, after `/clarify` session 2026-12-07. 19 / 20 requirements, 20 acceptance
criteria and 0 `[NEEDS CLARIFICATION]` markers.

## Content quality

- [x] No implementation details: no file paths, libraries or code structure. The only API names
      used are the public `@songnoi/schema` names the behaviour depends on (`parseFormSchema`,
      `checkVersionHistory`, `generateId`) and the issue code `field_type_changed`. How the
      bootstrap guard and the immutability rule are built is left to the plan.
- [x] Each part says what and why. "How" is deferred to `/impl-plan`.
- [x] Sections are in the required order, with the schema impact first ("No change to the Form
      Schema format", plus what this item stores). `## Clarifications` follows `## Flags`.
- [x] Both worlds considered. The admin world gets every new page and action. The respondent world
      gets nothing new. What must not cross is covered in Edge cases (Permission): respondent
      sessions and accounts never count as admin, and no public page serves a form.
- [x] Written in English. Every new user-facing string is required in `en` and `th` (R18).

## Requirement completeness

- [x] All `[NEEDS CLARIFICATION]` resolved: **0 open**. R15 now has the database refuse deleting a
      single version while its form exists, proven by AC17 (worker-decided, owner to confirm).
- [x] Intent Q1–Q4, the two accepted proposals and the R15 answer are logged under
      `## Clarifications` → Session 2026-12-07, with links to the requirements they shape.
- [x] Requirements are numbered and testable, and each is tagged with at least one user story.
- [x] Requirement count is within the ADR 0006 limit: **19 / 20**. Intent's fallback split
      (onboarding versus forms and publish) is not needed.
- [x] Every user story has a priority, who / want / so that, and an "Independent test" line.
- [x] Every story can be demonstrated on its own:
  - US1 on an empty database;
  - US2 with a signed-in owner and one seeded version;
  - US3 with a seeded one-question draft.
- [x] Edge cases cover empty, failure, permission, i18n (en/th) and limit cases, including the
      intent's race, a second sign-up, immutability, concurrent publish and an unreadable stored
      schema.
- [x] Scope is bounded:
  - no builder or draft editing beyond the title (004);
  - no `Response` or `Answer`, share link or public page (005);
  - no access modes, files, export, webhook or analytics (005–008);
  - no roles, invitations or multiple workspaces (Phase 3);
  - no password reset (009).

## Feature readiness

- [x] Roadmap phase stated (MVP) with a one-line reason.
- [x] Every acceptance criterion can be proven by an integration test, e2e test, unit or parity
      test, axe run, or lint / allow-list check.
- [x] Every acceptance criterion cites the requirement(s) it proves.
- [x] Every requirement is proven by at least one acceptance criterion (trace below).
- [x] ADR 0006 exit check included as integration tests on real Postgres:
  - AC1: bootstrap race, issued concurrently;
  - AC2: second admin sign-up rejected;
  - AC3: version update rejected by the database itself;
  - AC17: single-version delete rejected by the database itself.
- [x] Flags list every conflict found with the brief, the constitution and the ADRs:
  - Flag 1: ADR 0002;
  - Flags 2–3: brief §6 and §7;
  - Flag 4: ADR 0009;
  - Flag 5: constitution 8;
  - Flags 6–9: known limits and worker additions;
  - Flag 10: no BI creep.
- [ ] Brief and ADR follow-ups resolved. Still open:
  - the ADR 0002 and ADR 0009 change-log entries (made in the plan);
  - the optional brief §6 `Workspace` proposal (an owner action).

  None of them blocks `/impl-plan`.

## Constitution (principles relevant to this item)

- [x] 1 Schema is the hero: no format change. Every stored schema is read through
      `parseFormSchema`, and versions store the parsed draft (R8, R13).
- [x] 3 Self-host first: no external service. No email or SMTP is needed for sign-up (R1).
- [x] 4 Two separate worlds: the change is on the admin side only, and respondent identities never
      count as admin (R2, R3, R5, Edge cases).
- [x] 5 No in-house BI: none (Flag 10).
- [x] 7 Small scope: MVP item 003 only. Later items are named as seams, not built.
- [x] 8 Response integrity: versions cannot be updated or singly deleted at the database level
      (R15, AC3, AC17). Reading real delete against this principle is Flag 5.
- [x] 10 Server actions for mutations: R17, AC7.
- [x] 11 Test first: every acceptance criterion maps to a test or check. Database behaviour is
      tested against real Postgres (AC1–AC3, AC5, AC9, AC15, AC17).
- [x] 13 Multilingual by default: R18, AC19.
- [x] 15 Accessible and usable UI (SHOULD): R19, AC20.

## Traceability (requirement → acceptance criteria)

| Req | Proven by | Req | Proven by        |
| --- | --------- | --- | ---------------- |
| R1  | AC4       | R11 | AC10, AC13, AC17 |
| R2  | AC1       | R12 | AC14             |
| R3  | AC2, AC4  | R13 | AC15             |
| R4  | AC5       | R14 | AC16             |
| R5  | AC6, AC7  | R15 | AC3, AC17        |
| R6  | AC8       | R16 | AC18             |
| R7  | AC8, AC9  | R17 | AC7              |
| R8  | AC10      | R18 | AC14, AC18, AC19 |
| R9  | AC4, AC11 | R19 | AC20             |
| R10 | AC12      |     |                  |

## Story → requirements

| Story                     | Requirements               |
| ------------------------- | -------------------------- |
| US1 — Owner, sign in (P1) | R1–R5, R17, R18, R19       |
| US2 — Manage forms (P1)   | R6–R11, R17, R18, R19      |
| US3 — Publish (P2)        | R8, R12–R16, R17, R18, R19 |
