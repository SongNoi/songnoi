# ADR 0015 — Adopt the int-dev process; retire the SongNoi SDLC

Status: Accepted · Date: 2026-12-07 · Work item: `.claude/plans/2026-12-07-int-dev-adoption.plan.md`
(M3, S11) · Supersedes: constitution §16-18 (process section), ADR 0006 slicing rules 2 and 5 (one work
item = one `docs/work/NNN-slug/`, numbered when `/intent` creates it)

## Context

SongNoi ran its own spec-driven SDLC (`docs/work/README.md`): 11 project skills (`/intent` …
`/review`, `/constitution`), 8 role agents and two agent-only hooks (`scoped-write-guard`, `readonly-bash-guard`), with four artifacts per work
item (`intent.md`, `spec.md`, `plan.md`, `tasks.md`) in `docs/work/<NNN-slug>/`. The int-dev
standard (version 0.11.0, plugin `int@int-dev`) covers the same steps (intent → clarify → plan →
analyze → Gate 1 → build → converge → verify → Gate 2 → pr) with one plan file per change, git
hooks, a deny list and a doctor check. Running both meant two names for the same steps
(`/intent` vs `/int:intent`), two places for plans and two constitutions. The owner chose one
standard for every repo (plan D1 = C, 2026-12-07).

> Note (int-dev 0.37.0): the `converge` step is now part of `/int:verify`; the current order is in
> `.claude/rules/int.md`. Tests are written after the owner's check, so bug fixes no longer start with a
> failing test (constitution 3.0.0, §11).

## Decision

1. **The process is int-dev's.** `.claude/rules/int.md` is the process constitution; `AGENTS.md`
   names the commands; work runs `/int:intent → … → /int:pr`. SongNoi differences are
   `> override:` lines in the copied int files, never edits.
2. **Constitution §16-18 are retired** (`docs/constitution.md` v2.0.0). Principles 1-15 stay,
   keep their numbers, and an `int.md` override makes every Constitution check and review cover
   them (plan D6 = A).
3. **Work items live in `.claude/plans/<YYYY-MM-DD>-<slug>.plan.md`**, replacing ADR 0006 rules 2
   and 5.
   L or unclear items also get a PRD in `.claude/prds/` with user stories and acceptance criteria;
   M items use the plan's Intent and Requirements (plan D9 = A). The size cap in rule 2 becomes
   int's: plans stay under 40 KB, design detail goes to ADRs or the PRD. ADR 0006's roadmap, its
   order of work items and its other slicing rules stay; item numbers (004 `builder`, …) become
   plan slugs.
4. **History is frozen in place** (plan D10 = A): `docs/work/000-003` keep their files so links
   from ADRs and code comments ("spec R18", "spec 002") still resolve; the README carries an
   archive banner.
5. **Review:** `spec-reviewer` is retired (plan D4 = A). `/code-review` (plus `db-reviewer`,
   `a11y-reviewer`, `/security-review` by diff) reviews, and an `int.md` override adds the product
   passes of `REVIEW.md`.

## Consequences

- One process, one place for plans, and `/int:doctor` checks the setup in one call.
- Plan headings and the markers int's tools read stay Thai (`สถานะ:`, `## Clarify`, `ครบ`, …)
  while the bodies are English (plan D11 = A); contributors copy them verbatim.
- int files are upgraded with `/int:init overwrite=unchanged`; they are prettier-ignored so they
  stay byte-exact. SongNoi's `forms.md` and `prisma.md` (copies with `apps/web/` paths, `stack:
none`) are updated by hand.
- Requirements-quality checklists and `tasks.md` phases are gone; clarify, analyze and the PRD's
  acceptance criteria cover that ground.

## Alternatives rejected

- **Keep the SongNoi SDLC and adopt only int's safety net** (plan B): two processes and two
  constitutions to keep in sync.
- **Move `docs/work/` into `.claude/plans/completed/`**: breaks links and mixes formats.

## Change log

- 2026-12-07 — first version, Accepted (owner approved the int adoption plan, Gate 1 D1 = C).
