import { CURRENT_SCHEMA_VERSION } from "@songnoi/schema"
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import en from "../../messages/en.json"
import {
  ADMIN_BASE_PATH,
  authCookie,
  OWNER,
  RESPONDENT_BASE_PATH,
  setRequest,
} from "./next-request"
import { TEST_DATABASE_URL } from "./env"

// T021: the forms Server Actions on real Postgres, called outside Next with the next-request mocks.
const { createDb, getDb } = await import("@/shared/infrastructure/db")
const { getAdminAuth } = await import("@/modules/auth/admin/instance")
const { getRespondentAuth } = await import("@/modules/auth/respondent/instance")
const { readSchema, withTitle } = await import("@/modules/forms/domain/form")
const { createForm, renameForm, deleteForm } = await import("@/modules/forms/actions")
const { signOut } = await import("@/modules/owner/actions")

const db = createDb(TEST_DATABASE_URL)

// Thai has no canonical decompositions: the "NFD" copy puts the tone mark (ccc 107) before the
// vowel below (ccc 103), which NFC reorders; "Café" adds a literal NFD part.
const TITLE = "แบบสอบถามภู่ Café"
const PADDED_NFD = "  แบบสอบถามภู่ Café  "
const SLUG = /^[A-Za-z0-9_-]{12}$/

/** An `en` message by dotted key, looked up at run time so a missing key fails with its path. */
function msg(key: string): string {
  const found = key
    .split(".")
    .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en)
  if (typeof found !== "string") throw new Error(`Missing en message: ${key}`)
  return found
}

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

let adminCookie = ""
let respondentCookie = ""
let ownerId = ""
let workspaceId = ""
let slugCounter = 0

/** Inserts a form (and versions) straight through Prisma, bypassing the app. */
async function seedForm(draftSchema: unknown, versions: unknown[] = []) {
  slugCounter += 1
  const form = await db.form.create({
    data: {
      workspaceId,
      slug: `seed${String(slugCounter).padStart(8, "0")}`,
      draftSchema: draftSchema as object,
      updatedAt: new Date("2020-01-01T00:00:00Z"),
    },
  })
  for (const [i, schema] of versions.entries()) {
    await db.formVersion.create({
      data: { formId: form.id, version: i + 1, schema: schema as object },
    })
  }
  return form
}

async function counts() {
  const [row] = await db.$queryRawUnsafe<[{ forms: number; versions: number; sessions: number }]>(
    `SELECT (SELECT count(*)::int FROM form) AS forms,
            (SELECT count(*)::int FROM form_version) AS versions,
            (SELECT count(*)::int FROM admin_session) AS sessions`,
  )
  return row
}

beforeEach(async () => {
  await db.$executeRawUnsafe(
    "TRUNCATE admin_user, admin_session, admin_account, admin_verification, respondent_user, respondent_session, respondent_account, respondent_verification CASCADE",
  )
  adminCookie = await authCookie(getAdminAuth().handler, `${ADMIN_BASE_PATH}/sign-up/email`, OWNER)
  // The same email in the respondent world: it must still never pass the admin guard.
  respondentCookie = await authCookie(
    getRespondentAuth().handler,
    `${RESPONDENT_BASE_PATH}/sign-up/email`,
    OWNER,
  )
  const workspace = await db.workspace.findFirstOrThrow()
  ownerId = workspace.ownerId
  workspaceId = workspace.id
  setRequest({ cookie: adminCookie })
})

afterEach(() => {
  vi.restoreAllMocks()
})

afterAll(async () => {
  await db.$disconnect()
})

describe("auth boundary (AC7, non-publish part)", () => {
  it.each([
    ["no cookie", () => ""],
    ["a respondent cookie", () => respondentCookie],
  ])("AC7: every action with %s gives UNAUTHORIZED and writes nothing", async (_, cookie) => {
    const form = await seedForm(parsed(rawDraft(TITLE)), [parsed(rawDraft(TITLE))])
    const before = await counts()
    setRequest({ cookie: cookie(), locale: "th" })

    const results = [
      await createForm({ title: "New form" }),
      await renameForm({ formId: form.id, title: "Renamed" }),
      await deleteForm({ formId: form.id, typedName: TITLE }),
      await signOut(undefined),
    ]
    for (const result of results) {
      expect(result).toMatchObject({ ok: false, error: { code: "UNAUTHORIZED" } })
    }
    expect(await counts()).toEqual(before)
    const after = await db.form.findUniqueOrThrow({ where: { id: form.id } })
    expect(after.draftSchema).toEqual(form.draftSchema)
  })

  it("AC7: an unknown form ID gives NOT_FOUND for rename and delete", async () => {
    const before = await counts()
    expect(await renameForm({ formId: "no-such-form", title: "X" })).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    })
    expect(await deleteForm({ formId: "no-such-form", typedName: "X" })).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    })
    expect(await counts()).toEqual(before)
  })
})

describe("create (AC8)", () => {
  it("AC8: in locale th, a padded NFD Thai title is stored trimmed and NFC in a parsing draft", async () => {
    setRequest({ cookie: adminCookie, locale: "th" })
    const result = await createForm({ title: PADDED_NFD })
    if (!result.ok) throw new Error(JSON.stringify(result.error))

    const form = await db.form.findUniqueOrThrow({
      where: { id: result.data.id },
      include: { versions: true, workspace: true },
    })
    const schema = parsed(form.draftSchema)
    expect(schema.meta.title).toBe(TITLE)
    expect(form.draftSchema).toMatchObject({ meta: { title: TITLE, language: "th" } })
    expect(schema.meta.language).toBe("th")
    expect(schema.fields).toEqual([])
    expect(form.workspace.ownerId).toBe(ownerId)
    expect(form.versions).toHaveLength(0)
    expect(form.slug).toMatch(SLUG)
  })

  it("supports AC8: a blank title gives VALIDATION_FAILED on title and writes nothing", async () => {
    const before = await counts()
    expect(await createForm({ title: "   " })).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_FAILED", details: { field: "title", reason: "blank" } },
    })
    expect(await counts()).toEqual(before)
  })

  it("database-failure edge: form.create throwing gives INTERNAL, no row and no internal detail", async () => {
    const create = vi
      .spyOn(getDb().form, "create")
      .mockRejectedValue(new Error("simulated-db-failure secret detail"))
    const before = await counts()
    const result = await createForm({ title: "Survey" })
    expect(result).toMatchObject({ ok: false, error: { code: "INTERNAL" } })
    expect(JSON.stringify(result)).not.toMatch(/simulated-db-failure|secret detail/)
    expect(create).toHaveBeenCalled()
    expect(await counts()).toEqual(before)
  })
})

describe("rename (AC12 stored part, AC9 rename part)", () => {
  it("AC12: changes only the draft meta.title (trimmed, NFC); versions and slug unchanged", async () => {
    const draft = parsed(rawDraft("Old title"))
    const form = await seedForm(draft, [draft])
    const result = await renameForm({ formId: form.id, title: PADDED_NFD })
    expect(result.ok, JSON.stringify(result)).toBe(true)

    const after = await db.form.findUniqueOrThrow({
      where: { id: form.id },
      include: { versions: true },
    })
    expect(after.draftSchema).toEqual(withTitle(draft, TITLE))
    expect(after.slug).toBe(form.slug)
    expect(after.versions.map((v) => v.schema)).toEqual([draft])
    expect(after.updatedAt.getTime()).toBeGreaterThan(form.updatedAt.getTime())
  })
})

describe("unreadable draft (AC10, actions part)", () => {
  it("AC10: rename is refused with draft_unreadable and the draft is unchanged", async () => {
    const form = await seedForm(unreadable("Broken"))
    expect(await renameForm({ formId: form.id, title: "New" })).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_FAILED", details: { reason: "draft_unreadable" } },
    })
    const after = await db.form.findUniqueOrThrow({ where: { id: form.id } })
    expect(after.draftSchema).toEqual(unreadable("Broken"))
  })

  it("AC10: delete needs the latest readable version's title", async () => {
    const form = await seedForm(unreadable("Broken"), [
      parsed(rawDraft("Version one")),
      parsed(rawDraft("ฉบับที่สอง")),
      unreadable("Version three"),
    ])
    for (const wrong of ["Broken", "Version one", "Version three"]) {
      expect(await deleteForm({ formId: form.id, typedName: wrong })).toMatchObject({
        ok: false,
        error: { code: "VALIDATION_FAILED", details: { field: "confirmName", reason: "mismatch" } },
      })
    }
    expect(await deleteForm({ formId: form.id, typedName: " ฉบับที่สอง " })).toMatchObject({
      ok: true,
    })
    expect(await counts()).toMatchObject({ forms: 0, versions: 0 })
  })

  it("AC10: with no readable version, delete needs the placeholder title", async () => {
    setRequest({ cookie: adminCookie, locale: "en" })
    const form = await seedForm(unreadable("Broken"), [unreadable("Version one")])
    expect(await deleteForm({ formId: form.id, typedName: "Broken" })).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_FAILED" },
    })
    expect(
      await deleteForm({ formId: form.id, typedName: msg("admin.forms.placeholderTitle") }),
    ).toMatchObject({ ok: true })
    expect(await counts()).toMatchObject({ forms: 0, versions: 0 })
  })
})

describe("delete (AC13)", () => {
  it("AC13: a never-published form is deleted with no name", async () => {
    const form = await seedForm(parsed(rawDraft(TITLE)))
    expect(await deleteForm({ formId: form.id })).toMatchObject({ ok: true })
    expect(await db.form.findUnique({ where: { id: form.id } })).toBeNull()
  })

  it("AC13: a published form refuses a missing or wrong name, then accepts a padded NFD Thai name", async () => {
    const draft = parsed(rawDraft(TITLE))
    const form = await seedForm(draft, [parsed(rawDraft("Earlier")), draft])
    const other = await seedForm(parsed(rawDraft("Keep me")), [parsed(rawDraft("Keep me"))])

    for (const typedName of [undefined, "", "Earlier", "แบบสอบถาม"]) {
      expect(await deleteForm({ formId: form.id, typedName })).toMatchObject({
        ok: false,
        error: { code: "VALIDATION_FAILED", details: { field: "confirmName", reason: "mismatch" } },
      })
    }
    expect(await db.formVersion.count({ where: { formId: form.id } })).toBe(2)

    expect(await deleteForm({ formId: form.id, typedName: PADDED_NFD })).toMatchObject({
      ok: true,
    })
    expect(await db.form.findUnique({ where: { id: form.id } })).toBeNull()
    expect(await db.formVersion.count({ where: { formId: form.id } })).toBe(0)
    // Only that form: another form and its version stay.
    expect(await db.formVersion.count({ where: { formId: other.id } })).toBe(1)
  })
})
