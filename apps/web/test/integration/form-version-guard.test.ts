import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { TEST_DATABASE_URL } from "./env"

// T004 (ADR 0014): the database itself refuses changes to a published version. Everything here is
// raw SQL, bypassing all app code. Each refusal also runs once with the user triggers disabled
// (rolled back), which proves the statement is valid and only the guard stops it.
const { createDb } = await import("@/shared/infrastructure/db")
const db = createDb(TEST_DATABASE_URL)

const OWNER_ID = "owner-1"
const FORM_ID = "form-1"
const OTHER_FORM_ID = "form-2"
const VERSION_ID = "version-1"
const draft = JSON.stringify({ schemaVersion: 1, meta: { title: "T", language: "en" }, fields: [] })

const rollback = new Error("rollback")

async function versionRow(id = VERSION_ID) {
  return db.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM form_version WHERE id = $1`,
    id,
  )
}

async function insertForm(id: string, slug: string) {
  return db.$executeRawUnsafe(
    `INSERT INTO form (id, "workspaceId", slug, "draftSchema", "updatedAt")
     SELECT $1, id, $2, $3::jsonb, now() FROM workspace WHERE "ownerId" = $4`,
    id,
    slug,
    draft,
    OWNER_ID,
  )
}

async function insertVersion(id: string, formId: string, version: number) {
  return db.$executeRawUnsafe(
    `INSERT INTO form_version (id, "formId", version, schema) VALUES ($1, $2, $3, $4::jsonb)`,
    id,
    formId,
    version,
    draft,
  )
}

/** The statement is rejected, the row is unchanged, and without the guard it would have run. */
async function expectGuarded(sql: string) {
  const before = await versionRow()
  expect(before).toHaveLength(1)
  await expect(db.$executeRawUnsafe(sql)).rejects.toThrow()
  expect(await versionRow()).toEqual(before)

  await db
    .$transaction(async (tx) => {
      await tx.$executeRawUnsafe("ALTER TABLE form_version DISABLE TRIGGER USER")
      expect(await tx.$executeRawUnsafe(sql)).toBe(1)
      throw rollback
    })
    .catch((error: unknown) => {
      if (error !== rollback) throw error
    })
  expect(await versionRow()).toEqual(before)
}

beforeEach(async () => {
  await db.$executeRawUnsafe("TRUNCATE admin_user CASCADE")
  await db.$executeRawUnsafe(
    `INSERT INTO admin_user (id, name, email, "updatedAt") VALUES ($1, 'Owner', 'owner@example.com', now())`,
    OWNER_ID,
  )
  await insertForm(FORM_ID, "slug-aaaaaaa")
  await insertForm(OTHER_FORM_ID, "slug-bbbbbbb")
  await insertVersion(VERSION_ID, FORM_ID, 1)
})

afterAll(async () => {
  await db.$executeRawUnsafe("TRUNCATE admin_user CASCADE")
  await db.$disconnect()
})

describe("UPDATE is rejected for every column (AC3)", () => {
  it.each([
    ["id", `UPDATE form_version SET id = 'version-x' WHERE id = '${VERSION_ID}'`],
    ["schema", `UPDATE form_version SET schema = '{"x":1}'::jsonb WHERE id = '${VERSION_ID}'`],
    ["version", `UPDATE form_version SET version = 2 WHERE id = '${VERSION_ID}'`],
    [
      "publishedAt",
      `UPDATE form_version SET "publishedAt" = now() - interval '1 day' WHERE id = '${VERSION_ID}'`,
    ],
    ["formId", `UPDATE form_version SET "formId" = '${OTHER_FORM_ID}' WHERE id = '${VERSION_ID}'`],
  ])("AC3: a raw UPDATE of %s is rejected and the row is unchanged", async (_column, sql) => {
    await expectGuarded(sql)
  })
})

describe("slug unique (AC9, constraint part)", () => {
  it("AC9: a second form with an existing slug is rejected", async () => {
    await expect(insertForm("form-3", "slug-aaaaaaa")).rejects.toThrow(/unique|23505/i)
    expect(await insertForm("form-3", "slug-ccccccc")).toBe(1)
  })
})

describe("DELETE (AC17, database part)", () => {
  it("AC17: a single DELETE of a version is rejected while its form exists", async () => {
    await expectGuarded(`DELETE FROM form_version WHERE id = '${VERSION_ID}'`)
  })

  it("AC17: deleting a form with 2 versions removes both", async () => {
    await insertVersion("version-2", FORM_ID, 2)
    expect(await db.$executeRawUnsafe(`DELETE FROM form WHERE id = '${FORM_ID}'`)).toBe(1)
    const left = await db.$queryRawUnsafe<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM form_version WHERE "formId" = $1`,
      FORM_ID,
    )
    expect(left[0]?.n).toBe(0)
  })
})

describe("one admin per instance (R2)", () => {
  it.each([
    [
      "with the default isOwner",
      `INSERT INTO admin_user (id, name, email, "updatedAt") VALUES ('a2', 'B', 'b@example.com', now())`,
    ],
    [
      "with isOwner = false",
      `INSERT INTO admin_user (id, name, email, "updatedAt", "isOwner") VALUES ('a2', 'B', 'b@example.com', now(), false)`,
    ],
  ])("a second admin_user insert %s is rejected", async (_case, sql) => {
    await expect(db.$executeRawUnsafe(sql)).rejects.toThrow(/unique|check|23505|23514/i)
    const counts = await db.$queryRawUnsafe<{ admins: number; workspaces: number }[]>(
      `SELECT (SELECT count(*)::int FROM admin_user) AS admins,
              (SELECT count(*)::int FROM workspace) AS workspaces`,
    )
    expect(counts[0]).toEqual({ admins: 1, workspaces: 1 })
  })
})
