int-dev: 0.37.0
stack: none
design: client

## Commands

- Check: pnpm check:all (ต้องผ่านทุกตัว)
- Test: pnpm test (เขียวทั้งหมด ห้ามข้ามหรือลบ test ที่ fail ไม่มี e2e)
- Build: pnpm build
- Gate 2: pnpm test:integration && pnpm build (คำสั่งตรวจก่อน Gate 2 เพิ่มจาก Check, Test, Build เช่น CI ในเครื่อง ไม่มี e2e)
- E2E: pnpm --filter @songnoi/web e2e (รันเฉพาะตอน release ด้วย /int:release)
- Local: docker compose up -d --build --wait --remove-orphans (เปิดระบบให้เจ้าของลองก่อนเขียน test)

More: `pnpm test:browser` (shared unit tests in Chromium; set `PLAYWRIGHT_CHROMIUM_PATH` if
Playwright's Chromium is not installed), one test file `pnpm vitest run <path>`, integration
and e2e need Postgres (`docker compose up -d postgres`), e2e runs after `pnpm build`.

## Verifying your work

ก่อนรายงานว่า story เสร็จ รัน Check กับ Build และแนบผลลัพธ์ ส่วน Test กับ Gate 2 รันใน /int:verify หลังเจ้าของตรวจโค้ดและสั่ง test ยังไม่ได้รันห้ามรายงานว่าผ่าน ถ้า test fail ให้แก้โค้ด ไม่ใช่แก้ test

## Workflow

อ่าน .claude/plans/<YYYY-MM-DD>-<slug>.plan.md ก่อนเริ่ม ทำตาม 5 ขั้นใน .claude/rules/int.md commit ทีละ story แล้วติ๊ก story หลัง commit นั้น โค้ดครบแล้วหยุดให้เจ้าของอ่านและลองก่อนเขียน test เดินตามขั้นด้วย /int:intent → /int:clarify → /int:plan → /int:analyze → /int:build → เจ้าของตรวจ → /int:build (รอบ test) → /int:verify → /int:pr ไม่รู้ว่าอยู่ขั้นไหนใช้ /int:flow

## SongNoi

Self-hosted form builder. Source of truth: `docs/project-brief.md` (Thai). Read it before
planning any feature. Never edit it; propose brief changes in your final summary instead.
Product principles (numbered, cited in code as "constitution §n"): `docs/constitution.md`.
Standards: `docs/standards.md` · decisions: `docs/adr/` · roadmap phases: ADR 0006.

Non-negotiable design rules (brief §2):

1. Schema is the hero: the Zod-validated Form Schema is the core; everything else reads or writes it.
2. Built-in fields use the public `defineField` API — no private shortcuts.
3. Self-host first: one `docker compose up`; data and files never leave the user's machine.
4. Admin (form creator) and respondent auth are separate worlds with separate permissions.
5. No in-house BI: stop at the 3 analytics layers, then hand off to external BI tools.
6. Small scope that actually works: reach usable before adding breadth.

Conventions: TypeScript `strict`, no `any` without a comment explaining why. English for code,
comments, docs and commit messages; Conventional Commits. Plan and PRD bodies are English, but
the Thai headings and markers the int tools read stay verbatim. Bugs: fix the root cause; the regression
test is written in the test round (after the owner's check), and a failing test is fixed in the code. Path-scoped rules live in `.claude/rules/`; with `stack: none` the stack rules are
`.claude/rules/forms.md` and `.claude/rules/prisma.md` (there is no `.claude/rules/stack/`).

## Things Claude gets wrong

- (เพิ่มตามกฎทำผิดสองครั้ง หลัง Product Owner ตอบโอเค)
