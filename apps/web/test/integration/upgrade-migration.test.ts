import { spawnSync } from "node:child_process"
import { readdirSync } from "node:fs"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { ensureDatabase, TEST_DATABASE_URL } from "./env"

// T005 (AC5, R4): an instance upgraded from 002 with 0, 1 or 2 admins. Runs the real migration
// files on a scratch database on the same server as the test database.
const { createDb } = await import("@/shared/infrastructure/db")

const app = path.resolve(import.meta.dirname, "../..")
const migrations = path.join(app, "prisma/migrations")
const AUTH_MIGRATION = path.join(migrations, "20261104141718_auth/migration.sql")

const withDatabase = (url: string, name: string) => {
  const next = new URL(url)
  next.pathname = `/${name}`
  return next.toString()
}
const SCRATCH = "songnoi_upgrade_test"
const SCRATCH_URL = withDatabase(TEST_DATABASE_URL, SCRATCH)

/** Runs one SQL file against the scratch database the way an operator would. */
function execute(file: string) {
  return spawnSync("pnpm", ["exec", "prisma", "db", "execute", "--file", file], {
    cwd: app,
    env: { ...process.env, DATABASE_URL: SCRATCH_URL, CHECKPOINT_DISABLE: "1" },
    encoding: "utf8",
  })
}

function ownerAndFormsMigration() {
  const dir = readdirSync(migrations).find((name) => name.endsWith("_owner_and_forms"))
  expect(dir, "no prisma/migrations/<timestamp>_owner_and_forms migration").toBeDefined()
  return path.join(migrations, dir ?? "", "migration.sql")
}

const scratch = createDb(SCRATCH_URL)

async function seedAdmins(n: number) {
  for (let i = 1; i <= n; i++) {
    await scratch.$executeRawUnsafe(
      `INSERT INTO admin_user (id, name, email, "updatedAt") VALUES ($1, $2, $3, now())`,
      `admin-${i}`,
      `Admin ${i}`,
      `admin${i}@example.com`,
    )
  }
}

const admins = () =>
  scratch.$queryRawUnsafe<{ id: string; email: string }[]>(
    "SELECT id, email FROM admin_user ORDER BY id",
  )

beforeAll(() => ensureDatabase(SCRATCH_URL))

beforeEach(async () => {
  await scratch.$executeRawUnsafe("DROP SCHEMA IF EXISTS public CASCADE")
  await scratch.$executeRawUnsafe("CREATE SCHEMA public")
  const auth = execute(AUTH_MIGRATION)
  expect(auth.status, auth.stderr).toBe(0)
})

afterAll(async () => {
  await scratch.$disconnect()
})

describe("upgrade migration with existing admins (AC5)", () => {
  it("AC5: 0 admins: the tables exist and no workspace is created", async () => {
    const run = execute(ownerAndFormsMigration())
    expect(run.status, run.stderr).toBe(0)
    const found = await scratch.$queryRawUnsafe<Record<string, string | null>[]>(
      `SELECT to_regclass('workspace')::text AS workspace, to_regclass('form')::text AS form,
              to_regclass('form_version')::text AS form_version`,
    )
    expect(found[0]).toEqual({ workspace: "workspace", form: "form", form_version: "form_version" })
    const workspaces = await scratch.$queryRawUnsafe<{ n: number }[]>(
      "SELECT count(*)::int AS n FROM workspace",
    )
    expect(workspaces[0]?.n).toBe(0)
  }, 60_000)

  it("AC5: 1 admin: one workspace owned by that admin", async () => {
    await seedAdmins(1)
    const run = execute(ownerAndFormsMigration())
    expect(run.status, run.stderr).toBe(0)
    const workspaces = await scratch.$queryRawUnsafe<{ ownerId: string }[]>(
      `SELECT "ownerId" FROM workspace`,
    )
    expect(workspaces).toEqual([{ ownerId: "admin-1" }])
    expect(await admins()).toEqual([{ id: "admin-1", email: "admin1@example.com" }])
  }, 60_000)

  it("AC5: 2 admins: the upgrade stops with a message and changes nothing", async () => {
    await seedAdmins(2)
    const before = await admins()
    const run = execute(ownerAndFormsMigration())
    expect(run.status).not.toBe(0)
    expect(`${run.stdout}\n${run.stderr}`).toMatch(/upgrade stopped/i)
    const workspace = await scratch.$queryRawUnsafe<{ missing: boolean }[]>(
      "SELECT to_regclass('workspace') IS NULL AS missing",
    )
    expect(workspace[0]?.missing).toBe(true)
    expect(await admins()).toEqual(before)
    expect(before).toHaveLength(2)
  }, 60_000)
})
