import { CURRENT_SCHEMA_VERSION } from "@songnoi/schema"
import { describe, expect, it } from "vitest"
import {
  createForm,
  deleteForm,
  renameForm,
  type FormRepository,
  type StoredForm,
} from "@/modules/forms/application/forms"
import { newDraft, readSchema, withTitle } from "@/modules/forms/domain/form"
import { AppException, type AppError } from "@/shared/kernel/app-error"

// T020: the forms use cases (plan "Module layout") against a fake FormRepository.

// Thai has no canonical decompositions: the "NFD" copy puts the tone mark (ccc 107) before the
// vowel below (ccc 103), which NFC reorders; "Café" adds a literal NFD part.
const TITLE = "แบบสอบถามภู่ Café"
const PADDED_NFD = "  แบบสอบถามภู่ Café  "
const SLUG = /^[A-Za-z0-9_-]{12}$/
const OWNER = "owner-1"
const OTHER_OWNER = "owner-2"
const PLACEHOLDER = "Untitled form"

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

interface Row extends StoredForm {
  ownerId: string
  slug: string
}

/** An in-memory repository; `collisions` makes the first N inserts report `"slug_taken"`. */
function fakeRepo(collisions = 0) {
  const rows = new Map<string, Row>()
  const inserts: { workspaceId: string; slug: string; draftSchema: unknown }[] = []
  const saves: { ownerId: string; formId: string; draftSchema: unknown }[] = []
  const removes: string[] = []
  const owned = (ownerId: string, formId: string) => {
    const row = rows.get(formId)
    return row?.ownerId === ownerId ? row : undefined
  }
  const forms: FormRepository = {
    workspaceIdOf: (ownerId) => Promise.resolve(`ws-${ownerId}`),
    insert: (f) => {
      inserts.push(f)
      if (inserts.length <= collisions) return Promise.resolve("slug_taken" as const)
      const id = `form-${inserts.length}`
      rows.set(id, {
        id,
        ownerId: f.workspaceId.replace(/^ws-/, ""),
        slug: f.slug,
        draftSchema: f.draftSchema,
        versions: [],
      })
      return Promise.resolve({ id })
    },
    find: (ownerId, formId) => {
      const row = owned(ownerId, formId)
      return Promise.resolve(
        row ? { id: row.id, draftSchema: row.draftSchema, versions: row.versions } : null,
      )
    },
    saveDraft: (ownerId, formId, draftSchema) => {
      saves.push({ ownerId, formId, draftSchema })
      const row = owned(ownerId, formId)
      if (row) row.draftSchema = draftSchema
      return Promise.resolve(row !== undefined)
    },
    remove: (ownerId, formId) => {
      removes.push(formId)
      const found = owned(ownerId, formId) !== undefined
      rows.delete(formId)
      return Promise.resolve(found)
    },
  }
  const seed = (id: string, draftSchema: unknown, versions: StoredForm["versions"] = []) => {
    rows.set(id, { id, ownerId: OWNER, slug: "seededslug01", draftSchema, versions })
  }
  return { forms, rows, inserts, saves, removes, seed }
}

const version = (n: number, schema: unknown) => ({
  version: n,
  schema,
  publishedAt: new Date("2026-01-01T00:00:00Z"),
})

/** The AppException a use case rejected with. */
async function rejection(promise: Promise<unknown>): Promise<AppError> {
  const error: unknown = await promise.then(
    () => undefined,
    (e: unknown) => e,
  )
  if (!(error instanceof AppException)) {
    throw new Error(`expected an AppException, got ${String(error)}`)
  }
  return error.error
}

describe("createForm (R6, R7)", () => {
  it("AC8: stores normalizeName(title) in a new draft in the owner's workspace", async () => {
    const repo = fakeRepo()
    const result = await createForm(
      { ownerId: OWNER, title: PADDED_NFD, language: "th" },
      { forms: repo.forms },
    )
    expect(result).toEqual({ id: "form-1" })
    expect(repo.inserts).toHaveLength(1)
    const [insert] = repo.inserts
    if (!insert) throw new Error("no insert")
    expect(insert.workspaceId).toBe(`ws-${OWNER}`)
    expect(insert.slug).toMatch(SLUG)
    expect(insert.draftSchema).toEqual(newDraft(TITLE, "th"))
  })

  it("AC9 (retry part): a slug_taken on attempts 1 and 2 is retried silently with fresh ids", async () => {
    const repo = fakeRepo(2)
    const result = await createForm(
      { ownerId: OWNER, title: "Survey", language: "en" },
      { forms: repo.forms },
    )
    expect(result).toEqual({ id: "form-3" }) // the third attempt's id
    expect(repo.inserts).toHaveLength(3)
    const slugs = repo.inserts.map((i) => i.slug)
    for (const slug of slugs) expect(slug).toMatch(SLUG)
    expect(new Set(slugs).size, "a fresh generateId() per attempt").toBe(3)
  })

  it("AC9 (retry part): one collision is retried once", async () => {
    const repo = fakeRepo(1)
    const result = await createForm(
      { ownerId: OWNER, title: "Survey", language: "en" },
      { forms: repo.forms },
    )
    expect(result).toEqual({ id: "form-2" })
    expect(repo.inserts).toHaveLength(2)
  })

  it("AC9 (retry part): three collisions throw INTERNAL after exactly 3 attempts", async () => {
    const repo = fakeRepo(99)
    const error = await rejection(
      createForm({ ownerId: OWNER, title: "Survey", language: "en" }, { forms: repo.forms }),
    )
    expect(error.code).toBe("INTERNAL")
    expect(repo.inserts).toHaveLength(3)
  })

  it.each([
    ["blank", "   "],
    ["blank", ""],
    ["too_long", "ภู่".repeat(201)],
  ])(
    "supports AC8: a %s title gives VALIDATION_FAILED on title and inserts nothing",
    async (reason, title) => {
      const repo = fakeRepo()
      const error = await rejection(
        createForm({ ownerId: OWNER, title, language: "th" }, { forms: repo.forms }),
      )
      expect(error).toMatchObject({
        code: "VALIDATION_FAILED",
        details: { field: "title", reason },
      })
      expect(repo.inserts).toHaveLength(0)
    },
  )

  it("supports AC8: 200 Thai graphemes are accepted", async () => {
    const repo = fakeRepo()
    await createForm(
      { ownerId: OWNER, title: ` ${"ภู่".repeat(200)} `, language: "th" },
      { forms: repo.forms },
    )
    expect(repo.inserts).toHaveLength(1)
  })
})

describe("renameForm (R10)", () => {
  it("AC9 (rename part) / AC12: replaces only meta.title, stored trimmed and NFC; never inserts", async () => {
    const repo = fakeRepo()
    const before = rawDraft("Old title")
    repo.seed("f1", before, [version(1, parsed(before))])
    await renameForm({ ownerId: OWNER, formId: "f1", title: PADDED_NFD }, { forms: repo.forms })
    expect(repo.saves).toEqual([
      { ownerId: OWNER, formId: "f1", draftSchema: withTitle(before, TITLE) },
    ])
    expect(repo.inserts).toHaveLength(0)
    expect(repo.rows.get("f1")?.slug).toBe("seededslug01")
    expect(repo.rows.get("f1")?.versions).toEqual([version(1, parsed(before))])
  })

  it.each([
    ["blank", "  "],
    ["too_long", "ภู่".repeat(201)],
  ])(
    "supports AC8: a %s title gives VALIDATION_FAILED on title and saves nothing",
    async (reason, title) => {
      const repo = fakeRepo()
      repo.seed("f1", rawDraft("Old title"))
      const error = await rejection(
        renameForm({ ownerId: OWNER, formId: "f1", title }, { forms: repo.forms }),
      )
      expect(error).toMatchObject({
        code: "VALIDATION_FAILED",
        details: { field: "title", reason },
      })
      expect(repo.saves).toHaveLength(0)
    },
  )

  it("supports AC10: an unreadable draft is refused with draft_unreadable and not saved", async () => {
    const repo = fakeRepo()
    repo.seed("f1", unreadable("Broken"))
    const error = await rejection(
      renameForm({ ownerId: OWNER, formId: "f1", title: "New" }, { forms: repo.forms }),
    )
    expect(error).toMatchObject({
      code: "VALIDATION_FAILED",
      details: { reason: "draft_unreadable" },
    })
    expect(repo.saves).toHaveLength(0)
  })

  it("supports AC7: an unknown form, or another owner's, gives NOT_FOUND", async () => {
    const repo = fakeRepo()
    repo.seed("f1", rawDraft("Mine"))
    for (const [ownerId, formId] of [
      [OWNER, "missing"],
      [OTHER_OWNER, "f1"],
    ] as const) {
      const error = await rejection(
        renameForm({ ownerId, formId, title: "New" }, { forms: repo.forms }),
      )
      expect(error.code).toBe("NOT_FOUND")
    }
    expect(repo.rows.get("f1")?.draftSchema).toEqual(rawDraft("Mine"))
  })
})

describe("deleteForm (R11)", () => {
  const del = (repo: ReturnType<typeof fakeRepo>, formId: string, typedName?: string) =>
    deleteForm(
      { ownerId: OWNER, formId, typedName, placeholder: PLACEHOLDER },
      { forms: repo.forms },
    )

  it("supports AC13: a never-published form is removed with no typed name", async () => {
    const repo = fakeRepo()
    repo.seed("f1", rawDraft(TITLE))
    await del(repo, "f1")
    expect(repo.rows.has("f1")).toBe(false)
  })

  it.each([
    ["missing", undefined],
    ["wrong", "Another title"],
  ])(
    "supports AC13: a form with versions refuses a %s typed name with confirmName mismatch",
    async (_, typedName) => {
      const repo = fakeRepo()
      repo.seed("f1", rawDraft(TITLE), [version(1, parsed(rawDraft(TITLE)))])
      const error = await rejection(del(repo, "f1", typedName))
      expect(error).toMatchObject({
        code: "VALIDATION_FAILED",
        details: { field: "confirmName", reason: "mismatch" },
      })
      expect(repo.rows.has("f1")).toBe(true)
      expect(repo.removes).toHaveLength(0)
    },
  )

  it("supports AC13: accepts the trimmed, NFC-normalised name", async () => {
    const repo = fakeRepo()
    repo.seed("f1", rawDraft(TITLE), [version(1, parsed(rawDraft(TITLE)))])
    await del(repo, "f1", PADDED_NFD)
    expect(repo.rows.has("f1")).toBe(false)
  })

  it("supports AC10: an unreadable draft needs the latest readable version's title, else the placeholder", async () => {
    const repo = fakeRepo()
    repo.seed("f1", unreadable("Broken"), [
      version(1, parsed(rawDraft("Version one"))),
      version(2, parsed(rawDraft("Version two"))),
      version(3, unreadable("Version three")),
    ])
    for (const wrong of ["Broken", "Version one", "Version three", PLACEHOLDER]) {
      expect((await rejection(del(repo, "f1", wrong))).code).toBe("VALIDATION_FAILED")
    }
    await del(repo, "f1", "Version two")
    expect(repo.rows.has("f1")).toBe(false)

    repo.seed("f2", unreadable("Broken"), [version(1, unreadable("Version one"))])
    expect((await rejection(del(repo, "f2", "Broken"))).code).toBe("VALIDATION_FAILED")
    await del(repo, "f2", PLACEHOLDER)
    expect(repo.rows.has("f2")).toBe(false)
  })

  it("supports AC7: an unknown form gives NOT_FOUND", async () => {
    const repo = fakeRepo()
    const error = await rejection(del(repo, "missing", "anything"))
    expect(error.code).toBe("NOT_FOUND")
  })
})
