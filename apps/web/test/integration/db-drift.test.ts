import { spawnSync } from "node:child_process"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ensureDatabase, TEST_DATABASE_URL } from "./env"

// T003 (ADR 0014; spec R2, R15): the owner guard and the version guard live in SQL that Prisma
// does not model, so a regenerated migration could silently drop them. Both checks always run.
const { createDb } = await import("@/shared/infrastructure/db")
const db = createDb(TEST_DATABASE_URL)

// `db:check` replays the migrations on the shadow database (CI creates it; locally it may be new).
beforeAll(async () => {
  if (process.env.SHADOW_DATABASE_URL) await ensureDatabase(process.env.SHADOW_DATABASE_URL)
})

afterAll(async () => {
  await db.$disconnect()
})

describe("schema drift and database guards (R2, R15)", () => {
  it("db:check reports no drift between the migrations and schema.prisma", () => {
    const run = spawnSync("pnpm", ["--filter", "@songnoi/web", "db:check"], {
      cwd: path.resolve(import.meta.dirname, "../.."),
      env: { ...process.env, CHECKPOINT_DISABLE: "1" },
      encoding: "utf8",
    })
    // If this reports drift for the CHECK or the triggers: STOP and revise ADR 0014 (plan Risks).
    expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0)
  }, 60_000)

  it("the migrated database holds every guard object the migration must create", async () => {
    const tables = await db.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename IN ('workspace', 'form', 'form_version')`
    expect(tables.map((t) => t.tablename).sort()).toEqual(["form", "form_version", "workspace"])

    const checks = await db.$queryRaw<{ def: string }[]>`
      SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c
      WHERE c.conname = 'admin_user_is_owner_check' AND c.conrelid = 'public.admin_user'::regclass
        AND c.contype = 'c'`
    expect(checks).toHaveLength(1)
    expect(checks[0]?.def).toMatch(/CHECK \(+"isOwner"\)+/)

    const ownerIndexes = await db.$queryRaw<{ indexdef: string }[]>`
      SELECT indexdef FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = 'admin_user'
        AND indexdef LIKE 'CREATE UNIQUE INDEX %("isOwner")'`
    expect(ownerIndexes).toHaveLength(1)

    const functions = await db.$queryRaw<{ proname: string }[]>`
      SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN ('songnoi_create_owner_workspace', 'songnoi_guard_form_version')`
    expect(functions.map((f) => f.proname).sort()).toEqual([
      "songnoi_create_owner_workspace",
      "songnoi_guard_form_version",
    ])

    // Triggers are found by the function they run, so their names stay the developer's choice.
    const triggers = await db.$queryRaw<{ proname: string; def: string }[]>`
      SELECT p.proname, pg_get_triggerdef(t.oid) AS def FROM pg_trigger t
      JOIN pg_proc p ON p.oid = t.tgfoid
      WHERE NOT t.tgisinternal AND t.tgenabled <> 'D'
        AND p.proname IN ('songnoi_create_owner_workspace', 'songnoi_guard_form_version')
      ORDER BY p.proname`
    expect(triggers).toHaveLength(2)
    expect(triggers[0]?.def).toMatch(/AFTER INSERT ON public\.admin_user FOR EACH ROW/)
    expect(triggers[1]?.def).toMatch(
      /BEFORE (UPDATE OR DELETE|DELETE OR UPDATE) ON public\.form_version FOR EACH ROW/,
    )
  })
})
