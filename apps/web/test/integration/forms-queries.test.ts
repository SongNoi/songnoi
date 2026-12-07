import { CURRENT_SCHEMA_VERSION } from "@songnoi/schema"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import en from "../../messages/en.json"
import th from "../../messages/th.json"
import { ADMIN_BASE_PATH, authCookie, OWNER, setRequest } from "./next-request"
import { TEST_DATABASE_URL } from "./env"

// T022: the form list query (plan "Module layout", queries.ts) on real Postgres.
const { createDb } = await import("@/shared/infrastructure/db")
const { getAdminAuth } = await import("@/modules/auth/admin/instance")
const { readSchema } = await import("@/modules/forms/domain/form")
const { renameForm } = await import("@/modules/forms/actions")
const { listForms } = await import("@/modules/forms/queries")

const db = createDb(TEST_DATABASE_URL)
const PLACEHOLDER = "Placeholder title"

// Thai has no canonical decompositions: the "NFD" copy puts the tone mark (ccc 107) before the
// vowel below (ccc 103), which NFC reorders; "Café" adds a literal NFD part.
const TITLE = "แบบสอบถามภู่ Café"
const PADDED_NFD = "  แบบสอบถามภู่ Café  "

const rawDraft = (title: string) => ({
  schemaVersion: CURRENT_SCHEMA_VERSION,
  meta: { title, language: "th" },
  fields: [{ fieldId: "q1aaaaaaaaaa", type: "text", label: "ชื่อ" }],
})
const unreadable = (title: string) => ({
  ...rawDraft(title),
  fields: [{ fieldId: "q1aaaaaaaaaa", type: "no_such_type", label: "ชื่อ" }],
})
function parsed(raw: unknown) {
  const result = readSchema(raw)
  if (!result.ok) throw new Error(`does not parse: ${JSON.stringify(result.issues)}`)
  return result.schema
}

let ownerId = ""
let workspaceId = ""
let slugCounter = 0

/** Inserts a form (and versions 1..n) straight through Prisma, with a fixed `updatedAt`. */
async function seedForm(draftSchema: unknown, versions: unknown[], updatedAt: string) {
  slugCounter += 1
  const form = await db.form.create({
    data: {
      workspaceId,
      slug: `seed${String(slugCounter).padStart(8, "0")}`,
      draftSchema: draftSchema as object,
      updatedAt: new Date(updatedAt),
    },
  })
  for (const [i, schema] of versions.entries()) {
    await db.formVersion.create({
      data: { formId: form.id, version: i + 1, schema: schema as object },
    })
  }
  return form
}

const list = () => listForms(ownerId, PLACEHOLDER)
const rowOf = async (id: string) => {
  const row = (await list()).find((r) => r.id === id)
  if (!row) throw new Error(`form ${id} is not listed`)
  return row
}

beforeEach(async () => {
  await db.$executeRawUnsafe(
    "TRUNCATE admin_user, admin_session, admin_account, admin_verification CASCADE",
  )
  const cookie = await authCookie(getAdminAuth().handler, `${ADMIN_BASE_PATH}/sign-up/email`, OWNER)
  setRequest({ cookie, locale: "th" })
  const workspace = await db.workspace.findFirstOrThrow()
  ownerId = workspace.ownerId
  workspaceId = workspace.id
})

afterAll(async () => {
  await db.$disconnect()
})

describe("statuses and order (AC11)", () => {
  it("AC11: an empty workspace gives an empty list", async () => {
    expect(await list()).toEqual([])
  })

  it("AC11: draft only, published v2 and published v1 with changes, newest updatedAt first", async () => {
    const v2 = parsed(rawDraft("Second"))
    const draftOnly = await seedForm(parsed(rawDraft("Draft only")), [], "2026-01-02T00:00:00Z")
    const atV2 = await seedForm(v2, [parsed(rawDraft("First")), v2], "2026-01-01T00:00:00Z")
    const changed = await seedForm(
      parsed(rawDraft("Renamed")),
      [parsed(rawDraft("Original"))],
      "2026-01-03T00:00:00Z",
    )

    const rows = await list()
    expect(rows.map((r) => ({ id: r.id, title: r.title, status: r.status }))).toEqual([
      { id: changed.id, title: "Renamed", status: { key: "publishedChanges", version: 1 } },
      { id: draftOnly.id, title: "Draft only", status: { key: "draftOnly" } },
      { id: atV2.id, title: "Second", status: { key: "published", version: 2 } },
    ])
    for (const row of rows) {
      expect(row).toMatchObject({ language: "th", unreadable: false })
      expect(row.updatedAt).toBeInstanceOf(Date)
    }
    expect(rows.map((r) => r.updatedAt.toISOString())).toEqual([
      "2026-01-03T00:00:00.000Z",
      "2026-01-02T00:00:00.000Z",
      "2026-01-01T00:00:00.000Z",
    ])
  })

  it("AC11: lists only the owner's workspace and never carries raw JSON", async () => {
    const form = await seedForm(parsed(rawDraft("Mine")), [], "2026-01-01T00:00:00Z")
    expect(await listForms("someone-else", PLACEHOLDER)).toEqual([])
    const row = await rowOf(form.id)
    expect(Object.keys(row).sort()).toEqual(
      ["id", "language", "status", "title", "unreadable", "updatedAt"].sort(),
    )
  })
})

describe("rename back (AC12, status part)", () => {
  it("AC12: renamed through renameForm shows changes; renamed back with a padded NFD copy shows none", async () => {
    const published = parsed(rawDraft(TITLE))
    const form = await seedForm(published, [published], "2026-01-01T00:00:00Z")
    expect((await rowOf(form.id)).status).toEqual({ key: "published", version: 1 })

    const renamed = await renameForm({ formId: form.id, title: "Another title" })
    expect(renamed.ok, JSON.stringify(renamed)).toBe(true)
    expect((await rowOf(form.id)).status).toEqual({ key: "publishedChanges", version: 1 })

    const back = await renameForm({ formId: form.id, title: PADDED_NFD })
    expect(back.ok, JSON.stringify(back)).toBe(true)
    const row = await rowOf(form.id)
    expect(row.status).toEqual({ key: "published", version: 1 })
    expect(row.title).toBe(TITLE)
  })
})

describe("unreadable data (AC10 list part, AC11 stored-data rule)", () => {
  it("AC10: an unreadable draft is listed with the placeholder, no raw JSON, draftUnreadable", async () => {
    const form = await seedForm(unreadable("RAW_TITLE"), [], "2026-01-01T00:00:00Z")
    const row = await rowOf(form.id)
    expect(row).toMatchObject({
      unreadable: true,
      title: PLACEHOLDER,
      status: { key: "draftUnreadable" },
    })
    expect(Object.keys(row)).not.toContain("draftSchema")
    expect(JSON.stringify(row)).not.toMatch(/RAW_TITLE|no_such_type|q1aaaaaaaaaa/)
  })

  it("AC10: with versions it is publishedDraftUnreadable with the latest version number", async () => {
    const form = await seedForm(
      unreadable("RAW_TITLE"),
      [parsed(rawDraft("One")), parsed(rawDraft("Two"))],
      "2026-01-01T00:00:00Z",
    )
    const row = await rowOf(form.id)
    expect(row).toMatchObject({
      unreadable: true,
      title: PLACEHOLDER,
      status: { key: "publishedDraftUnreadable", version: 2 },
    })
    expect(JSON.stringify(row)).not.toMatch(/RAW_TITLE|no_such_type/)
  })

  it("AC11 (N1): an unreadable earlier version leaves the usual status and the draft title", async () => {
    const draft = parsed(rawDraft("Draft title"))
    const form = await seedForm(draft, [unreadable("Old"), draft], "2026-01-01T00:00:00Z")
    expect(await rowOf(form.id)).toMatchObject({
      unreadable: false,
      title: "Draft title",
      status: { key: "published", version: 2 },
    })
  })

  it("AC11 (stored-data rule): an unreadable latest version is compared by its raw JSON", async () => {
    // A readable draft can never equal an unreadable version's raw JSON (it would then read), so
    // only the "different" side is observable: changes, not an error, with the draft title.
    const form = await seedForm(
      parsed(rawDraft("Draft title")),
      [parsed(rawDraft("Draft title")), unreadable("Draft title")],
      "2026-01-01T00:00:00Z",
    )
    expect(await rowOf(form.id)).toMatchObject({
      unreadable: false,
      title: "Draft title",
      status: { key: "publishedChanges", version: 2 },
    })
  })
})

describe("messages (AC10, text part)", () => {
  const lookup = (messages: unknown, key: string) =>
    key
      .split(".")
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        messages,
      )

  const keys = [
    ...[
      "draftOnly",
      "published",
      "publishedChanges",
      "draftUnreadable",
      "publishedDraftUnreadable",
    ].map((k) => `admin.forms.status.${k}`),
    "admin.errors.generic",
    "admin.errors.notFound",
  ]

  it.each(keys)("AC10: %s exists in en and th", (key) => {
    expect(typeof lookup(en, key), `en ${key}`).toBe("string")
    expect(typeof lookup(th, key), `th ${key}`).toBe("string")
  })

  it("AC10: the two unreadable th statuses have the spec's exact text", () => {
    expect(lookup(th, "admin.forms.status.draftUnreadable")).toBe("อ่านฉบับร่างไม่ได้")
    expect(lookup(th, "admin.forms.status.publishedDraftUnreadable")).toBe(
      "เผยแพร่ v{version} แล้ว, อ่านฉบับร่างไม่ได้",
    )
  })
})
