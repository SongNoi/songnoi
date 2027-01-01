# Contributing to SongNoi

Thanks for helping! SongNoi is small on purpose: we prefer a few features that really work.

## Before you start

1. Read [`docs/project-brief.md`](docs/project-brief.md) (Thai) — it is the source of truth.
2. Read [`docs/standards.md`](docs/standards.md) and the ADRs in [`docs/adr/`](docs/adr/).
3. For anything bigger than a typo or dependency bump, open an issue first.

## Workflow

SongNoi follows the [int-dev](https://github.com/iNT-Mahidol/int-dev) process (ADR 0015): every
M or L change runs `/int:intent → /int:clarify → /int:plan → /int:analyze → Gate 1 → /int:build →
owner reads and tries the code → /int:build (test round) → /int:verify → Gate 2 → /int:pr`; a small change (size S) runs only
`/int:intent → /int:build → /int:verify → Gate 2 → /int:pr`, with no plan. Each
change has one plan file in `.claude/plans/<YYYY-MM-DD>-<slug>.plan.md` (L or unclear changes
also get a PRD in `.claude/prds/`). The plan's Intent states the roadmap phase (ADR 0006). The
rules are in [`AGENTS.md`](AGENTS.md) and [`.claude/rules/int.md`](.claude/rules/int.md); the
product principles every plan and review checks are in [`docs/constitution.md`](docs/constitution.md).

Plans and PRDs are written in English, but copy the Thai template headings and markers the int
tools read verbatim (`สถานะ:`, `draft`/`approved`/`done`, `Analyze: สะอาด`, `## Intent`,
`## Clarify`, `## Requirements`, `## Converge`). Finished work items `docs/work/000-003` are
frozen history.

Bug fixes carry a regression test that reproduces the bug, written after the owner has checked
the fix (`.claude/rules/int.md`). When a test fails, fix the code, not the test.

## Setup

```bash
corepack enable
pnpm install          # also installs git hooks (lefthook; pre-commit needs gitleaks)
docker compose up -d postgres
```

## Before you push

```bash
pnpm check:all && pnpm test && pnpm build      # the pre-push hook runs these too
pnpm test:integration && pnpm build   # before Gate 2
pnpm --filter @songnoi/web e2e        # release only (/int:release)
```

## Commits and releases

- [Conventional Commits](https://www.conventionalcommits.org/) are enforced by commitlint.
- If you change a published package (`@songnoi/schema`, `@songnoi/renderer`), add a changeset:
  `pnpm changeset`.

## Code of Conduct

By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).
