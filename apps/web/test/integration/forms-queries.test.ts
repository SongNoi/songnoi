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
const { listForms, getFormPage } = await import("@/modules/forms/queries")

const db = createDb(TEST_DATABASE_URL)
const PLACEHOLDER = "Placeholder title"

// Thai has no canonical decompositions: the "NFD" copy puts the tone mark (ccc 107) before the
// vowel below (ccc 103), which NFC reorders; "Café" adds a literal NFD part.
const TITLE = "แบบสอบถามภู่ Café"
const PADDED_NFD = "  แบบสอบถามภู่ Café  "

const rawDraft = (title: string, language = "th") => ({
  schemaVersion: CURRENT_SCHEMA_VERSION,
  meta: { title, language },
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

describe("form page versions (AC18, data part)", () => {
  const page = async (id: string) => {
    const found = await getFormPage(ownerId, id, PLACEHOLDER)
    if (!found) throw new Error(`form ${id} has no page`)
    return found
  }

  it("AC18: versions newest first, each with number, publishedAt and its published title", async () => {
    const form = await seedForm(
      parsed(rawDraft("Draft now")),
      [parsed(rawDraft("ฉบับแรก")), parsed(rawDraft("Second title", "en"))],
      "2026-01-01T00:00:00Z",
    )
    const stored = await db.formVersion.findMany({ where: { formId: form.id } })
    const at = (n: number) => stored.find((v) => v.version === n)?.publishedAt
    expect((await page(form.id)).versions).toEqual([
      { version: 2, title: "Second title", language: "en", publishedAt: at(2) },
      { version: 1, title: "ฉบับแรก", language: "th", publishedAt: at(1) },
    ])
    for (const v of (await page(form.id)).versions) expect(v.publishedAt).toBeInstanceOf(Date)
  })

  it("R19: confirmName and confirmLanguage come from the schema the name was read from", async () => {
    const readable = await seedForm(
      parsed(rawDraft("Draft en", "en")),
      [parsed(rawDraft("ฉบับแรก"))],
      "2026-01-01T00:00:00Z",
    )
    expect(await page(readable.id)).toMatchObject({
      confirmName: "Draft en",
      confirmLanguage: "en",
    })

    const fallback = await seedForm(
      unreadable("Broken"),
      [parsed(rawDraft("ฉบับแรก")), unreadable("Old")],
      "2026-01-01T00:00:00Z",
    )
    expect(await page(fallback.id)).toMatchObject({ confirmName: "ฉบับแรก", confirmLanguage: "th" })
  })

  it("R19: nothing readable gives the placeholder and a null confirmLanguage", async () => {
    const form = await seedForm(unreadable("Broken"), [unreadable("Old")], "2026-01-01T00:00:00Z")
    expect(await page(form.id)).toMatchObject({ confirmName: PLACEHOLDER, confirmLanguage: null })
  })

  it("AC18: a never-published form has an empty version list", async () => {
    const form = await seedForm(parsed(rawDraft("Never")), [], "2026-01-01T00:00:00Z")
    expect((await page(form.id)).versions).toEqual([])
  })
})

describe("publishBlocked (AC14 and AC16, view part)", () => {
  const blocked = async (draft: unknown, versions: unknown[]) => {
    const form = await seedForm(draft, versions, "2026-01-01T00:00:00Z")
    const found = await getFormPage(ownerId, form.id, PLACEHOLDER)
    if (!found) throw new Error("no page")
    return found
  }
  const noQuestions = (title: string) => ({ ...rawDraft(title), fields: [] })

  it("supports AC14: a readable draft with changes and readable versions is not blocked", async () => {
    expect(
      (await blocked(parsed(rawDraft("Changed")), [parsed(rawDraft("Old"))])).publishBlocked,
    ).toBeNull()
    expect((await blocked(parsed(rawDraft("Never")), [])).publishBlocked).toBeNull()
  })

  it("AC16: a published form with no changes gives no_changes", async () => {
    const draft = parsed(rawDraft(TITLE))
    expect((await blocked(draft, [draft])).publishBlocked).toBe("no_changes")
  })

  it("AC14: a draft with no questions gives no_questions", async () => {
    expect((await blocked(noQuestions("Empty"), [])).publishBlocked).toBe("no_questions")
  })

  it("AC10: an unreadable draft gives draft_unreadable", async () => {
    expect((await blocked(unreadable("Broken"), [])).publishBlocked).toBe("draft_unreadable")
  })

  it("AC14 (N1): an unreadable earlier version gives version_unreadable, the usual status and the placeholder in its row", async () => {
    const found = await blocked(parsed(rawDraft("Draft title")), [
      unreadable("RAW_OLD"),
      parsed(rawDraft("Second")),
    ])
    expect(found).toMatchObject({
      publishBlocked: "version_unreadable",
      title: "Draft title",
      unreadable: false,
      status: { key: "publishedChanges", version: 2 },
    })
    expect(found.versions.map((v) => [v.version, v.title, v.language])).toEqual([
      [2, "Second", "th"],
      [1, PLACEHOLDER, null],
    ])
    expect(JSON.stringify(found)).not.toMatch(/RAW_OLD|no_such_type/)
  })

  it.each([
    [
      "an unreadable draft and an unreadable earlier version",
      "draft_unreadable",
      () => unreadable("Broken"),
      () => [unreadable("Old")],
    ],
    [
      "no questions and an unreadable earlier version",
      "no_questions",
      () => noQuestions("Empty"),
      () => [unreadable("Old")],
    ],
    [
      "an unreadable earlier version and no changes",
      "version_unreadable",
      () => parsed(rawDraft("Same")),
      () => [unreadable("Old"), parsed(rawDraft("Same"))],
    ],
  ])("AC14/AC16 precedence: %s gives %s", async (_, expected, draft, versions) => {
    expect((await blocked(draft(), versions())).publishBlocked).toBe(expected)
  })
})
