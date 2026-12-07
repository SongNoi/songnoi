# songnoi: move fully to the int-dev standard (D1 = C, int 0.10.0)

สถานะ: done · ขนาด: L · อนุมัติโดย: หม่อน (owner) 2026-12-07 · ผู้ขอยืนยัน: - · Task: task_3e60095e2b8c

Size L because songnoi's whole SDLC is replaced (11 skills, 8 agents, a hook, the
constitution's process sections, CONTRIBUTING, PR template), plus hooks and CI for the whole
repo. 4 milestones (M4 = React Hook Form, D5 = C), 1 session each. Session effort: high (process change for every later work item).

Owner decision 2026-12-07: **D1 = C**, one standard for every repo. The B version is kept as
`plan-B.md`. Evidence: `findings.md` (int 0.10.0, doctor ✅2 ⚠️3 ❌5, 25 conflicts, 12 data,
6 form). Version audited: **int 0.10.0** (marketplace, int-dev 9b3810b).

## Intent

After this lands, every songnoi work item runs `/int:intent → … → /int:pr`, `/int:doctor`
shows no ❌, and songnoi has no second process left. What stays songnoi's own: the brief,
the product principles, the roadmap (ADR 0006), i18n, two auth worlds, the ADRs, and the
finished history in `docs/work/000-003`.

Out of scope: fixing data findings (b) and form findings (c) (follow-ups, run as the first
int work items or inside 004/005).

## Clarify

- Q: Process? → A: C, full switch to `/int:*` (owner, 2026-12-07).
- Q: Can a worker run `/int:init` for the first adoption? → A: No. `overwrite=unchanged` needs a
  previous init (`init/SKILL.md:19`) and `migrate` mode is only for leaving ECC (`:37-39`).
  The worker copies template files by hand and uses `merge-settings.sh` (AI, int-dev source).
- Q: Is 0.10.0 available? → A: yes, installed (AI).

## What goes away, and what happens to it

| Item                                                                                                                                               | Fate                                                                                                                                                                                                                                                                                              | Choice? |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `spec.md` (user stories, acceptance criteria, FR ids)                                                                                              | For L or unclear items: a PRD `.claude/prds/<slug>.prd.md` (int's own path, `int.md:11`, `intent/SKILL.md:35`) holding user stories + acceptance criteria; M items: `## Intent` + `## Requirements` (R#). Roadmap-phase line moves to a `> override:` override under `int.md` Plan.               | **D9**  |
| `tasks.md` (T-ids, phases, `[P]`)                                                                                                                  | Gone. Plan stories `S1…` with R#, "ทดสอบแยก" and Done (`TEMPLATE.md:51`); converge adds `C1…`. `[P]` parallel work is gone (one writer, `int.md:65-67`). Old T-ids stay in history and in old commit messages.                                                                                    | no      |
| `checklists/` (requirements quality)                                                                                                               | Gone. `/int:clarify` (≤5 questions) + `/int:analyze` (R# coverage, NEEDS CLARIFICATION, constitution check) cover the same ground; acceptance criteria live in the PRD.                                                                                                                           | no      |
| 8 role agents (`planner` … `spec-reviewer`)                                                                                                        | Retired. int roles take over: main session plans and builds, agent Plan runs analyze/converge, `/code-review` + `db-reviewer` + `a11y-reviewer` + `/security-review` review, a fresh verifier runs commands (`agents.md:6-22`). The `spec-reviewer` product checks become a review override line. | **D4**  |
| `scoped-write-guard.mjs` hook                                                                                                                      | Deleted with the agents (only agent frontmatter uses it). `protect-files`, `format`, `typecheck`, `cloud-postgres` hooks stay.                                                                                                                                                                    | no      |
| `docs/constitution.md`                                                                                                                             | `int.md` becomes the process constitution. The product principles (schema is the hero, self-host, two worlds, i18n …) are cited by number in code (`eslint.config.mjs:13,160`, `logger.ts:7`, `ci.yml:16,65` …), so they need a home.                                                             | **D6**  |
| 11 duplicate skills (`intent`, `spec`, `clarify`, `impl-plan`, `checklist`, `tasks`, `analyze`, `implement`, `converge`, `review`, `constitution`) | Deleted, so `/intent` vs `/int:intent` can no longer be confused (finding N4).                                                                                                                                                                                                                    | no      |
| `docs/work/README.md`, `REVIEW.md`, `CONTRIBUTING.md:13-15`, `.github/pull_request_template.md:7`, `CLAUDE.md:29-47`                               | README → frozen-archive banner; REVIEW.md → kept only for the product passes the review override points at; CONTRIBUTING, PR template, CLAUDE.md → point at `/int:*` and `.claude/plans/`.                                                                                                        | no      |
| `docs/work/000-003` (done; 003 in PR #18)                                                                                                          | History. Code comments cite "spec R18", "spec 002", ADRs link the folders, so they stay readable.                                                                                                                                                                                                 | **D10** |
| Planned 004 `builder`, 005 `respond`, 006 …                                                                                                        | No folders exist yet; they live only as rows in ADR 0006. Each starts with `/int:intent` (004 is L: new screen → PRD). ADR 0006's slicing rule "one folder per item" is superseded by a new ADR.                                                                                                  | no      |
| `docs/project-brief.md`, ADR 0006 roadmap                                                                                                          | Unchanged (brief is never edited). An `int.md` Plan override says: read the brief, state the roadmap phase, no later-phase work.                                                                                                                                                                  | no      |
| xhigh escalation per agent                                                                                                                         | int rule: no xhigh by default, one step up when stuck (`agents.md:43-46`). Same in practice.                                                                                                                                                                                                      | no      |

## Constitution check

| Rule (`int.md`)                            | Result                                                                                                   |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Gate 1 before code, analyze clean (`:29`)  | ✅ waits for Gate 1; analyze line to be added                                                            |
| Gate 2 per milestone, PO merges (`:30-31`) | ✅ G2-M1..M3                                                                                             |
| Size decided up front (`:36`)              | ✅ L                                                                                                     |
| Plan in `.claude/plans/` (`:45`)           | ❌ in bot memory until Gate 1; M2-S5 commits it as `.claude/plans/2026-12-<dd>-int-dev-adoption.plan.md` |
| One writer (`:65`)                         | ✅ starts after PR #18 settles; nobody else writes songnoi                                               |
| Override lines only (`:85`)                | ✅ no edits to copied files                                                                              |
| Never push main / force / `--no-verify`    | ✅                                                                                                       |
| Corporate Identity (`:78-82`)              | ✅ D3                                                                                                    |

| Before design                                | Result                    |
| -------------------------------------------- | ------------------------- |
| No unneeded abstraction, layer or dependency | ✅ only gitleaks (binary) |
| No extra tables                              | ✅ no schema change       |
| Integration test first                       | ✅ n/a: config + docs     |

### Complexity Tracking

ไม่มี

## ผลกระทบต่อ data model

ไม่มี

## Requirements

| #   | Where                                                             | Change                                                                                  |
| --- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| R1  | `.claude/settings.json`                                           | 85 int deny entries, `int@int-dev` + `superpowers` on; songnoi hooks kept               |
| R2  | `lefthook.yml`, `.gitleaksignore`, CI                             | gitleaks + eslint pre-commit; pre-push no-main + check + test + build; CI gitleaks      |
| R3  | root `package.json`, CI, `AGENTS.md`                              | `pnpm check:all`; pre-Gate-2 command line                                               |
| R4  | `AGENTS.md`, `CLAUDE.md`                                          | `int-dev: 0.11.0`, `stack: none`, `design: client`; CLAUDE.md < 2048 B                  |
| R5  | `.claude/rules/`, `.claude/agents/`, `.claude/plans/`             | int base files byte-exact + `> override:` overrides                                     |
| R6  | `.claude/rules/` (songnoi-owned)                                  | forms + Prisma rules with `apps/web/` paths (D2)                                        |
| R7  | `.claude/design/DESIGN.md`                                        | SongNoi profile (D3)                                                                    |
| R8  | product principles file                                           | per D6                                                                                  |
| R9  | `.claude/skills/*`, `.claude/agents/*` (8), hook                  | songnoi SDLC removed                                                                    |
| R10 | `docs/work/`, `docs/adr/`, CONTRIBUTING, PR template, REVIEW.md   | history frozen (D10); new ADR supersedes constitution §16 and ADR 0006's folder rule    |
| R11 | `.gitignore`, `docs/lessons/README.md`                            | 2 lines + lessons README                                                                |
| R12 | `apps/web/package.json`, `docs/adr/`, 4 admin form files from 003 | `react-hook-form` (+ zod resolver) added with an ADR; admin forms moved to RHF (D5 = C) |

## Milestone M1: safety net (no process change)

- [x] **S1 Settings** (S) (R1) ทดสอบแยก: `doctor.sh` §3-4 Done: `int=true`, `superpowers=true`,
      `missing=[]` except `deploy:prod`, renamed `Bash(pnpm --filter @songnoi/web db:deploy*)`.
      Via `init/merge-settings.sh`.
- [x] **S2 lefthook + gitleaks** (M) (R2) ทดสอบแยก: staged fake key blocked; push from `main`
      blocked Done: doctor §5 ✅; prettier + commitlint kept; test secret in
      `apps/web/test/integration/env.ts:13-14` generated at start (else `.gitleaksignore`).
- [x] **S3 One check command** (S) (R3) ทดสอบแยก: `pnpm check:all` green locally and in CI Done:
      format + lint + typecheck; pre-Gate-2 = `pnpm test:integration && pnpm build && pnpm --filter @songnoi/web e2e`.
- [x] **S4 .gitignore + lessons** (S) (R11) ทดสอบแยก: `git check-ignore .claude/worktrees/x`
- [x] **G2-M1** Gate 2

## Milestone M2: int files in place

- [x] **S5 AGENTS.md + CLAUDE.md + this plan** (M) (R4) ทดสอบแยก: `wc -c CLAUDE.md` < 2048,
      doctor §0, §2, §8 Done: header, Commands + "Before Gate 2" line, brief's 6 rules, link to
      principles (D6); this plan committed under `.claude/plans/`.
- [x] **S6 Base files + overrides** (M) (R5) ทดสอบแยก: doctor §1 ✅ for them;
      `diff -I '^> [^:]*:'` vs template empty Done: `int.md`, `agents.md`, `ux-writing.md`,
      `data-design.md`, `plans/TEMPLATE.md`, `db-reviewer`, `a11y-reviewer`. Overrides:
      Plan → read brief, state roadmap phase, PRD per D9, English body (D11); Constitution check
      → also the principles (D6); review checklist → product passes of `REVIEW.md`; `agents.md`
      per D4. Pointer in songnoi `db.md` (`paths: **/prisma/**`) to `data-design.md`, whose own
      glob misses `apps/web/prisma/`.
- [x] **S7 Stack rules** (S) (R6) ทดสอบแยก: the forms rule loads when editing
      `apps/web/src/**/x-form.tsx` Done: per D2.
- [x] **S8 DESIGN.md** (S) (R7) ทดสอบแยก: doctor §1 no longer lists it.
- [x] **S9 Principles** (S) (R8) ทดสอบแยก: every `constitution §n` cite in code still resolves
      (`git grep -n 'constitution'`) Done: per D6.
- [x] **G2-M2** Gate 2

## Milestone M3: retire the songnoi SDLC

- [x] **S10 Remove skills, agents, hook** (M) (R9) ทดสอบแยก: `ls .claude/skills .claude/agents`
      shows only int files; `git grep scoped-write-guard` empty Done: 11 skills, 8 agents
      (or per D4), `scoped-write-guard.mjs` gone.
- [x] **S11 History + ADR** (M) (R10) ทดสอบแยก: links from ADRs and code comments to
      `docs/work/` still resolve Done: README banner "archived <date>, process now `/int:*`";
      new ADR (next free number) supersedes constitution §16 and ADR 0006's folder rule;
      CONTRIBUTING, PR template, REVIEW.md updated.
- [x] **S12 Doctor + dry run** (S) (R1-R11) ทดสอบแยก: `/int:doctor` no ❌; `/int:flow` on `main`
      says "intent" Done: tables pasted in the PR.
      Result 2026-12-07 (int 0.11.0, branch `chore/int-m3-retire-sdlc`): `/int:doctor` checks 0-9 ✅,
      10 ⚠️ (detects `next` in `apps/web`; `stack: none` by design), no ❌. `/int:flow` here: plan
      approved, L, M3 stories ticked → converge (no `## Converge` for M3). Changed from the plan: on
      `main` after merge `/int:flow` reports this plan (approved, M4 open) → build, not "intent";
      it says "intent" once M4 lands and the status is `done`. Full tables go in the M3 PR.
- [x] **G2-M3** Gate 2

## Milestone M4: React Hook Form for admin forms (D5 = C)

Its own milestone after M3 so M1-M3 stay a pure process change; it is the first code change
run under `/int:*`. Lands before 004 so 004's builder forms start on RHF.

- [x] **S13 ADR + dependency** (S) (R12) ทดสอบแยก: `pnpm install` clean, `pnpm check:all` green
      Done: new ADR (next free number) "React Hook Form for admin forms" with why, scope (admin
      forms; sign-in, sign-up and the respondent renderer decided in the ADR) and the zod
      resolver; `react-hook-form` + `@hookform/resolvers` in `apps/web`. Stack forms rule (D2)
      updated to match.
- [x] **S14 Move the 4 admin forms from 003 to RHF** (M) (R12) ทดสอบแยก: existing unit,
      integration and e2e tests for those forms pass unchanged, plus one test per form for
      field errors Done: same behaviour, i18n and a11y as before; server actions unchanged.
- [x] **G2-M4** Gate 2

## When it lands (one writer at a time)

1. **PR #18 (003) settles first**: owner merges it (OPEN, MERGEABLE, green). 003 stays under the
   old flow; it is not re-planned. If the owner wants changes to 003, that worker finishes before
   this starts.
2. **This plan**: one worker → M1, M2, M3, M4, one PR per milestone (D12); after each milestone a
   fresh-context review, then Gate 2 with the owner before push → owner merges. ~4 sessions. M2 and M3 must land back to back: between them both processes exist, so no
   other work item starts in that window.
3. **004 `builder`** starts with `/int:intent` only after M4 merges. It is the first int-native
   feature (L → PRD).
4. Follow-ups after or inside 004/005 (table at the end).

Files 003 also touches: `ci.yml` (S2, S3), `apps/web/test/integration/env.ts` (S2),
`docs/adr/` (S11 takes the next free number). Safe because this starts after 003 merges.

## Risks

- Plans must stay under 40 KB (`int.md:55`); songnoi plans were 58-180 KB → design detail goes
  to ADRs and the PRD; check size at analyze.
- Step markers are Thai (`สะอาด`, `ครบ`, `## Clarify`, `สถานะ:`; `int.md:26,29,51,54`) → English
  contributors must keep them verbatim; noted in CONTRIBUTING (D11).
- Losing `spec-reviewer` drops the brief/constitution pass → review override line + REVIEW.md
  product passes (S6).
- Pre-push slow → fall back to check + test, build in CI; record time in the PR.

## ตัดสินใจเอง (technical, decided)

- Kept from round 2: check:all content, pre-push contents, pre-Gate-2 command, gitleaks handling,
  int files byte-exact Thai, songnoi overrides in English, i18n wins over "Thai text in schema"
  (one override in the owned forms rule).
- First adoption by hand + `merge-settings.sh`; later upgrades with `/int:init overwrite=unchanged`.
- Old round-1/2 D1 (process) answered: C. Old D2 (plan location) and D9/D10 merged into D4.

## Gate 1 questions

Ask one at a time; "ตามที่แนะนำ" = all recommended.

**D2. Which int stack rules?** (unchanged)

- A. All 10 nextjs rules + overrides. Plain words: they describe INT's internal-app architecture
  songnoi decided against (ADR 0002, 0005, 0010), and their paths do not reach `apps/web/`, so
  they would not even load.
- B. nextjs, only the forms and Prisma rules. Plain words: doctor warns forever.
- C. `stack: none` + songnoi-owned forms and Prisma rules with `apps/web/` paths. Plain words:
  the rules work; updates for those two are copied by hand.
- **Recommend C**: the only option where the rules load in a monorepo.

**D3. Whose look and feel?** (unchanged)

- A. INT brand. Plain words: SongNoi is open source for anyone, not an INT app.
- B. SongNoi's own `DESIGN.md` from what exists. Plain words: one more doc.
- C. None. Plain words: doctor ❌ stays.
- **Recommend B**.

**D4. songnoi's 8 helper agents?** (changed by C)

- A. Retire all 8; int's roles take over; the product checks of `spec-reviewer` become one
  review line pointing at `REVIEW.md`. Plain words: same standard as every INT repo, no
  songnoi-only agents to maintain.
- B. Retire 7, keep `spec-reviewer` declared as a project reviewer in `agents.md`. Plain words:
  an extra reviewer on each feature that checks the brief and principles.
- C. Keep `developer` and `test-engineer` too. Plain words: fights int's "main session builds"
  rule; not really C anymore.
- **Recommend A**: the review line gives the same check without a second review run.

**D6. songnoi's constitution?** (changed by C)

- A. Keep the product principles (keep their numbers) in a slim `docs/principles.md` (or keep
  the file name), drop the process sections; `int.md` is the process constitution and an
  override line makes Constitution check also cover the principles. Plain words: code comments
  like "constitution §3" still point somewhere; nothing about the product is lost.
- B. Fold the principles into `AGENTS.md` and delete the file. Plain words: one less file, but
  ~10 code comments and CI lines lose their target.
- C. Keep `docs/constitution.md` and `/constitution` as is. Plain words: two constitutions again.
- **Recommend A**, keeping the file name `docs/constitution.md` so no cite breaks.

**D5. Admin forms vs int's form rule?** (unchanged)

- A. Admin forms move to plain `<form action>` later; sign-in, sign-up and the renderer exempt.
  Plain words: rework of 4 form files from 003 later.
- B. Exempt all. Plain words: the rule means little.
- C. Add React Hook Form. Plain words: the rule says these short forms do not need it.
- **Recommend A**.

**D7. Form Schema as JSON?** (unchanged, can wait)

- A. ADR exception + `title` column. Plain words: lists and BI read the title without JSON.
- B. Exception, keep as is. C. Split into tables.
- **Recommend A**, decided at the data clean-up item's Gate 1.

**D8. When?** (re-checked: 0.10.0 is out)

- A. After PR #18 merges, before 004. Plain words: 004 is the first feature under the new process.
- B. Start now while PR #18 is open. Plain words: any fix to 003 would mean two writers;
  `ci.yml` conflicts.
- C. After 005. Plain words: two more features under a process we are retiring.
- **Recommend A**.

**D9 (new). Where do user stories and acceptance criteria go?**

- A. L or unclear items get a PRD `.claude/prds/<slug>.prd.md` with user stories + acceptance
  criteria; M items use the plan's Intent + Requirements. Plain words: int's own path; big
  features keep their acceptance criteria.
- B. Plan only, no PRD. Plain words: acceptance criteria shrink to one "Done" line per story.
- C. Keep a songnoi-style `spec.md` beside each plan. Plain words: back to two documents.
- **Recommend A**.

**D10 (new). Old work items `docs/work/000-003`?**

- A. Stay where they are, frozen, with a banner. Plain words: every link and code comment keeps working.
- B. Move to `docs/history/`. Plain words: tidier, but links break.
- C. Move into `.claude/plans/completed/`. Plain words: mixes formats; files far over the 40 KB rule.
- **Recommend A**.

**D11 (new). Language of plans and PRDs?**

- A. Template headings and markers stay Thai (tools read them); text in English. Plain words:
  open-source contributors can read it; they copy a few Thai words verbatim.
- B. All Thai. Plain words: breaks songnoi's English-docs rule.
- C. Translate the template. Plain words: int's tools stop recognising the steps.
- **Recommend A**.

**D12 (new). PRs for this L work?** (int asks this for every L, `int.md:25`)

- A. One PR per milestone (3 PRs). Plain words: smaller reviews; the safety net lands first.
- B. One PR at the end. Plain words: one big review with many deleted files.
- **Recommend A**, with M2 and M3 merged back to back.

### คำตอบ Gate 1

Owner decision 2026-12-07 (int-dev 0.11.0): override lines use `> override: …`, not `> <Project>: …`; M2 targets int 0.11.0.
Approved by the owner 2026-12-07: D1 = C, D2 = C, D3 = B, D4 = A, **D5 = C** (not the
recommended A: add React Hook Form with an ADR, move the 4 admin forms from 003 → M4), D6 = A,
D7 = A (decided at the data clean-up item), D8 = A, D9 = A, D10 = A, D11 = A, D12 = A.
Start M1 only after PR #18 merges.

## Follow-ups (int work items after M3)

| Item                                                                                                                                                                                                            | From                | Size              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ----------------- |
| Data clean-up: snake_case `@map`, `timestamptz`, FK names, `COMMENT ON`, `created_by_id`, replace `isOwner`                                                                                                     | (b) 1,2,4,7,8,10,11 | L                 |
| ADR: Form Schema JSON exception + `title` column (D7)                                                                                                                                                           | (b) 3,5,6           | M                 |
| No cascade from form delete into answers                                                                                                                                                                        | (b) 9               | inside 005        |
| `reporting` schema + `v1_` views                                                                                                                                                                                | (b) 12              | M, with analytics |
| Admin form a11y and test polish: tell why the delete confirm button is disabled, aria-describedby on the delete dialog, fix the 37 act() warnings in admin-forms.test.tsx, split it into one test file per form | M4 review           | S                 |

## Converge 1 (M4)

ครบ 2026-12-07
