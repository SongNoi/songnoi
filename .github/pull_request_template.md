## What and why

<!-- One or two sentences. Link the issue if there is one. -->

## Work item

- Plan: `.claude/plans/<YYYY-MM-DD>-<slug>.plan.md`, milestone and stories (or "size S, no plan")
- Roadmap phase: MVP / Phase 2 / Phase 3

## Checklist (see REVIEW.md)

- [ ] Every requirement (R#) and PRD acceptance criterion is proven by a story's isolated test
- [ ] The plan matches what was built; stories ticked after their commit
- [ ] Constitution holds: schema-first, `defineField` dogfooding, self-host (no third-party
      calls), admin/respondent separation, no in-house BI
- [ ] Architecture: boundaries lint passes; mutations use `defineAction`; no new route handler
      outside the allow-list
- [ ] UI text in `messages/en.json` and `messages/th.json`; Thai renders correctly
- [ ] Changeset added if `@songnoi/schema` or `@songnoi/renderer` changed
- [ ] No secrets, tokens or `.env` values

## How I tested

<!-- Commands run and anything checked by hand. -->
