import { setTimeout as sleep } from "node:timers/promises"
import { PrismaPg } from "@prisma/adapter-pg"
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
const formActions = await import("@/modules/forms/actions")
const { createForm, renameForm, deleteForm, publishForm } = formActions
const { publishForm: publishUseCase } = await import("@/modules/forms/application/forms")
const { prismaFormRepository } =
  await import("@/modules/forms/infrastructure/prisma-form-repository")
const { PrismaClient } = await import("@/shared/infrastructure/generated/prisma/client")
const { AppException } = await import("@/shared/kernel/app-error")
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

/**
 * Barrier on `formVersion.create` (as AC1's on `adminUser.create`): each insert waits until all
 * `expected` inserts have arrived (or 2 s pass), so both publishes pass every check before either
 * writes.
 */
const barrier = { expected: 0, arrived: 0, open: (): void => undefined, gate: Promise.resolve() }
function armBarrier(expected: number) {
  barrier.expected = expected
  barrier.arrived = 0
  barrier.gate = new Promise<void>((resolve) => {
    barrier.open = resolve
  })
}
const raceBase = new PrismaClient({
  adapter: new PrismaPg({ connectionString: TEST_DATABASE_URL, max: 20 }),
})
const raceClient = raceBase.$extends({
  query: {
    formVersion: {
      async create({ args, query }) {
        barrier.arrived += 1
        if (barrier.arrived >= barrier.expected) barrier.open()
        await Promise.race([barrier.gate, sleep(2_000)])
        return query(args)
      },
    },
  },
})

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
  await raceBase.$disconnect()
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

  it("AC13 (T042): a no-name delete does not remove a form that gained a version after the read", async () => {
    const draft = parsed(rawDraft(TITLE))
    const form = await seedForm(draft)
    const forms = getDb().form
    const read = forms.findFirst.bind(forms)
    // Publish lands between deleteForm's read (no versions yet) and its remove.
    vi.spyOn(forms, "findFirst").mockImplementation((async (args: unknown) => {
      const found: unknown = await Reflect.apply(read, undefined, [args])
      await db.formVersion.create({
        data: { formId: form.id, version: 1, schema: rawDraft(TITLE) },
      })
      return found
    }) as unknown as typeof read)

    expect(await deleteForm({ formId: form.id })).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_FAILED", details: { field: "confirmName", reason: "mismatch" } },
    })
    expect(await db.form.findUnique({ where: { id: form.id } })).not.toBeNull()
    expect(await db.formVersion.count({ where: { formId: form.id } })).toBe(1)
  })
})

describe("publish auth boundary (AC7, publish part)", () => {
  it.each([
    ["no cookie", () => ""],
    ["a respondent cookie", () => respondentCookie],
  ])("AC7: publishForm with %s gives UNAUTHORIZED and writes nothing", async (_, cookie) => {
    const form = await seedForm(rawDraft(TITLE))
    const before = await counts()
    setRequest({ cookie: cookie(), locale: "th" })
    expect(await publishForm({ formId: form.id })).toMatchObject({
      ok: false,
      error: { code: "UNAUTHORIZED" },
    })
    expect(await counts()).toEqual(before)
  })

  it("AC7: an unknown form ID gives NOT_FOUND for publish", async () => {
    const before = await counts()
    expect(await publishForm({ formId: "no-such-form" })).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    })
    expect(await counts()).toEqual(before)
  })
})

describe("publish refusals (AC14, AC10 publish part, AC16 server part)", () => {
  /** Publishes, expects the refusal, and checks no version was written and the draft is unchanged. */
  async function expectRefused(formId: string, details: object) {
    const before = await db.form.findUniqueOrThrow({ where: { id: formId } })
    const versions = await db.formVersion.count()
    expect(await publishForm({ formId })).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_FAILED", details },
    })
    expect(await db.formVersion.count()).toBe(versions)
    const after = await db.form.findUniqueOrThrow({ where: { id: formId } })
    expect(after.draftSchema).toEqual(before.draftSchema)
  }

  it("AC14: a draft with no questions is refused and no version is written", async () => {
    const form = await seedForm({ ...rawDraft(TITLE), fields: [] })
    await expectRefused(form.id, { reason: "no_questions" })
  })

  it("AC14: a draft that changes a v1 question's type is refused with field_type_changed and its label", async () => {
    const form = await seedForm(
      { ...rawDraft(TITLE), fields: [{ fieldId: "q1aaaaaaaaaa", type: "number", label: "อายุ" }] },
      [parsed(rawDraft(TITLE))],
    )
    await expectRefused(form.id, {
      reason: "history",
      issues: [
        {
          code: "field_type_changed",
          params: { fieldId: "q1aaaaaaaaaa", previousType: "text", type: "number", version: 1 },
          label: "อายุ",
        },
      ],
    })
  })

  it("AC10: an unreadable draft is refused with draft_unreadable", async () => {
    const form = await seedForm(unreadable("Broken"))
    await expectRefused(form.id, { reason: "draft_unreadable" })
  })

  it("AC10/AC14: an unreadable earlier version is refused with version_unreadable", async () => {
    const form = await seedForm(rawDraft("Changed"), [unreadable("Old")])
    await expectRefused(form.id, { reason: "version_unreadable" })
  })

  it("AC16: a forced publish with no changes is refused and no row is written", async () => {
    const draft = parsed(rawDraft(TITLE))
    const form = await seedForm(draft, [draft])
    await expectRefused(form.id, { reason: "no_changes" })
  })
})

describe("publish (AC15, AC9 publish part)", () => {
  it("AC15: v1 then v2, each with publishedAt and the parsed draft as schema; draft and slug unchanged", async () => {
    const draft = rawDraft(TITLE)
    const form = await seedForm(draft)

    const first = await publishForm({ formId: form.id })
    expect(first).toEqual({ ok: true, data: { version: 1 } })
    let after = await db.form.findUniqueOrThrow({
      where: { id: form.id },
      include: { versions: { orderBy: { version: "asc" } } },
    })
    expect(after.draftSchema).toEqual(draft)
    expect(after.slug).toBe(form.slug)
    expect(after.updatedAt.getTime(), "publish updates the form").toBeGreaterThan(
      form.updatedAt.getTime(),
    )
    expect(after.versions.map((v) => [v.version, v.schema])).toEqual([[1, parsed(draft)]])
    expect(after.versions[0]?.publishedAt).toBeInstanceOf(Date)

    expect((await renameForm({ formId: form.id, title: "ชื่อที่สอง" })).ok).toBe(true)
    const renamed = (await db.form.findUniqueOrThrow({ where: { id: form.id } })).draftSchema
    expect(await publishForm({ formId: form.id })).toEqual({ ok: true, data: { version: 2 } })
    after = await db.form.findUniqueOrThrow({
      where: { id: form.id },
      include: { versions: { orderBy: { version: "asc" } } },
    })
    expect(after.draftSchema).toEqual(renamed)
    expect(after.slug).toBe(form.slug)
    expect(after.versions.map((v) => [v.version, v.schema])).toEqual([
      [1, parsed(draft)],
      [2, parsed(renamed)],
    ])
    for (const v of after.versions) expect(v.publishedAt).toBeInstanceOf(Date)
  })

  it(
    "AC15: two concurrent publishes of one changed draft give one new version and one CONFLICT",
    { repeats: 5, timeout: 30_000 },
    async () => {
      const form = await seedForm(rawDraft("Changed"), [parsed(rawDraft("Published"))])
      // The extended client keeps every model and $transaction; only its static type differs.
      const forms = prismaFormRepository(raceClient as unknown as typeof raceBase)
      armBarrier(2)
      const results = await Promise.allSettled([
        publishUseCase({ ownerId, formId: form.id }, { forms }),
        publishUseCase({ ownerId, formId: form.id }, { forms }),
      ])
      expect(barrier.arrived, "both publishes reached formVersion.create").toBe(2)
      expect(await db.formVersion.count({ where: { formId: form.id } })).toBe(2)
      const ok = results.filter((r) => r.status === "fulfilled")
      const failed = results.filter((r) => r.status === "rejected")
      expect(ok.map((r) => r.value)).toEqual([{ version: 2 }])
      expect(failed).toHaveLength(1)
      const reason: unknown = failed[0]?.reason
      expect(reason).toBeInstanceOf(AppException)
      expect((reason as InstanceType<typeof AppException>).error.code).toBe("CONFLICT")
    },
  )

  it("database-failure edge: formVersion.create throwing gives INTERNAL, no version and no draft change", async () => {
    const form = await seedForm(rawDraft("Changed"), [parsed(rawDraft("Published"))])
    const create = vi.spyOn(getDb().formVersion, "create").mockImplementation(() => {
      throw new Error("simulated-db-failure secret detail")
    })
    const result = await publishForm({ formId: form.id })
    expect(result).toMatchObject({ ok: false, error: { code: "INTERNAL" } })
    expect(JSON.stringify(result)).not.toMatch(/simulated-db-failure|secret detail/)
    expect(create).toHaveBeenCalled()
    const after = await db.form.findUniqueOrThrow({
      where: { id: form.id },
      include: { versions: true },
    })
    expect(after.versions).toHaveLength(1)
    expect(after.draftSchema).toEqual(form.draftSchema)
    expect(after.updatedAt).toEqual(form.updatedAt)
  })
})

describe("no single-version action (AC17, app part)", () => {
  it("AC17: the exported actions are exactly createForm, renameForm, deleteForm, publishForm", () => {
    expect(Object.keys(formActions).sort()).toEqual(
      ["createForm", "deleteForm", "publishForm", "renameForm"].sort(),
    )
  })
})
