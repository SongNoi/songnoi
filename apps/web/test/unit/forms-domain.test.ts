import { readFileSync } from "node:fs"
import path from "node:path"
import { CURRENT_SCHEMA_VERSION, generateId } from "@songnoi/schema"
import { describe, expect, it } from "vitest"
import {
  confirmationName,
  formStatus,
  newDraft,
  normalizeName,
  PUBLISH_ISSUE_CODES,
  readSchema,
  sameSchema,
  titleProblem,
  withTitle,
} from "@/modules/forms/domain/form"

// Thai has no canonical decompositions, so a "decomposed (NFD)" Thai title means its marks are in
// a non-canonical order: here the tone mark (ccc 107) comes before the vowel below (ccc 103).
// NFC (and NFD) reorder it to the stored form. "Café" adds a literal NFD part (e + U+0301).
const ภู่ = "ภู่"
const ภู่_MESSY = "ภู่"
const TITLE = `แบบสอบถาม${ภู่} Café`
const TITLE_NFD = `แบบสอบถาม${ภู่_MESSY} Café`
const PADDED_NFD = `  ${TITLE_NFD}  `

const parsed = (raw: unknown) => {
  const result = readSchema(raw)
  if (!result.ok) throw new Error(`does not parse: ${JSON.stringify(result.issues)}`)
  return result.schema
}

/** A raw draft as stored: one text question without the defaults the parser writes in. */
const rawDraft = (title: string) => ({
  schemaVersion: CURRENT_SCHEMA_VERSION,
  meta: { title, language: "th" },
  fields: [{ fieldId: "q1aaaaaaaaaa", type: "text", label: "ชื่อ" }],
})
const unreadable = (title: string) => ({
  ...rawDraft(title),
  fields: [{ fieldId: "q1aaaaaaaaaa", type: "no_such_type", label: "ชื่อ" }],
})

describe("normalizeName (R6, R10, R11)", () => {
  it("AC8: trims and NFC-normalises a Thai title given as padded NFD", () => {
    expect(TITLE_NFD).not.toBe(TITLE)
    expect(normalizeName(PADDED_NFD)).toBe(TITLE)
  })
})

describe("titleProblem on the normalised title (AC8, grapheme part)", () => {
  const thai = (n: number) => ภู่.repeat(n) // each ภู่ is one grapheme of three code points

  it("AC8: refuses a blank title", () => {
    expect(titleProblem("")).toBe("blank")
    expect(titleProblem("   　 ")).toBe("blank")
  })

  it("AC8: accepts 200 Thai graphemes, also when padded with spaces", () => {
    expect(titleProblem(thai(200))).toBeUndefined()
    expect(titleProblem(`   ${thai(200)}   `)).toBeUndefined()
    expect(titleProblem(ภู่_MESSY.repeat(200))).toBeUndefined()
  })

  it("AC8: refuses 201 Thai graphemes", () => {
    expect(titleProblem(thai(201))).toBe("too_long")
    expect(titleProblem(`  ${thai(201)}  `)).toBe("too_long")
  })
})

describe("newDraft and withTitle", () => {
  it("newDraft parses with no fields and the given language", () => {
    for (const language of ["th", "en"]) {
      const draft = newDraft(TITLE, language)
      expect(parsed(draft)).toEqual({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        meta: { title: TITLE, language },
        fields: [],
      })
    }
  })

  it("withTitle changes only meta.title and keeps the draft as written", () => {
    const raw = { ...rawDraft("old"), meta: { title: "old", language: "th", description: "d" } }
    const copy = structuredClone(raw)
    expect(withTitle(raw, "new")).toEqual({ ...raw, meta: { ...raw.meta, title: "new" } })
    expect(raw).toEqual(copy) // not mutated
  })
})

describe("sameSchema", () => {
  it("is equal for reordered keys and different for any change", () => {
    expect(
      sameSchema(
        { a: 1, b: { c: [1, { d: "x", e: null }] } },
        { b: { c: [1, { e: null, d: "x" }] }, a: 1 },
      ),
    ).toBe(true)
    expect(sameSchema({ a: [1, 2] }, { a: [2, 1] })).toBe(false)
    expect(sameSchema({ a: 1 }, { a: 1, b: 1 })).toBe(false)
    expect(sameSchema({ a: 1 }, { a: "1" })).toBe(false)
  })

  it("AC12 (draft only): renamed back with a padded NFD copy of the published title equals the version", () => {
    const published = parsed(rawDraft(TITLE))
    const renamed = withTitle(rawDraft(TITLE), normalizeName("Another title"))
    expect(sameSchema(parsed(renamed), published)).toBe(false)
    const back = withTitle(renamed, normalizeName(PADDED_NFD))
    expect(sameSchema(parsed(back), published)).toBe(true)
  })
})

describe("formStatus (supports AC10, AC11)", () => {
  const stored = parsed(rawDraft(TITLE)) // publish stores the parsed draft

  it("is draft_only without versions", () => {
    expect(formStatus(rawDraft(TITLE), undefined)).toEqual({ kind: "draft_only" })
    expect(formStatus(unreadable(TITLE), undefined)).toEqual({ kind: "draft_only" })
  })

  it("is published without changes when the parsed draft equals the latest stored data", () => {
    expect(formStatus(rawDraft(TITLE), { version: 2, schema: stored })).toEqual({
      kind: "published",
      version: 2,
      changes: false,
    })
  })

  it("is published with changes when the draft differs", () => {
    expect(formStatus(rawDraft("renamed"), { version: 1, schema: stored })).toEqual({
      kind: "published",
      version: 1,
      changes: true,
    })
  })

  it("has changes: null for an unreadable draft", () => {
    expect(formStatus(unreadable(TITLE), { version: 3, schema: stored })).toEqual({
      kind: "published",
      version: 3,
      changes: null,
    })
  })
})

describe("confirmationName (R11; supports AC10, AC13)", () => {
  const version = (n: number, raw: unknown) => ({ version: n, schema: raw })

  it("is the draft title when the draft reads", () => {
    expect(
      confirmationName(rawDraft("Draft"), [version(1, parsed(rawDraft("V1")))], "Untitled"),
    ).toBe("Draft")
  })

  it("is the latest readable version's title when the draft cannot be read", () => {
    const versions = [
      version(1, parsed(rawDraft("V1"))),
      version(3, unreadable("V3")),
      version(2, parsed(rawDraft("V2"))),
    ]
    expect(confirmationName(unreadable("Draft"), versions, "Untitled")).toBe("V2")
  })

  it("is the placeholder when neither the draft nor any version reads", () => {
    expect(confirmationName(unreadable("Draft"), [version(1, unreadable("V1"))], "Untitled")).toBe(
      "Untitled",
    )
    expect(confirmationName(unreadable("Draft"), [], "Untitled")).toBe("Untitled")
  })
})

describe("PUBLISH_ISSUE_CODES (supports AC19)", () => {
  it("covers every code checkVersionHistory returns", () => {
    const source = readFileSync(
      path.resolve(import.meta.dirname, "../../../../packages/schema/src/core/version-history.ts"),
      "utf8",
    )
    const returned = [...source.matchAll(/code: "([a-z_]+)"/g)].map((m) => m[1])
    expect(returned.length).toBeGreaterThan(0)
    expect([...PUBLISH_ISSUE_CODES].sort()).toEqual(expect.arrayContaining(returned))
    expect([...PUBLISH_ISSUE_CODES].sort()).toEqual([
      "duplicate",
      "field_config_incompatible",
      "field_kind_changed",
      "field_type_changed",
      "invalid",
      "unknown_field_type",
    ])
  })
})

// generateId-shaped field IDs are what the app writes; the fixtures above use a fixed one.
it("fixture field ID has the generated shape", () => {
  expect("q1aaaaaaaaaa").toHaveLength(generateId().length)
})
