import { issueSchema, type Issue } from "@songnoi/schema"
import { describe, expect, it } from "vitest"
import { createTranslator, type Locale, type MessageOverrides } from "../../src/core/texts"
import { en } from "../../src/messages/en"
import { th } from "../../src/messages/th"

const tables: Record<Locale, Record<string, string>> = { en, th }
const locales: Locale[] = ["en", "th"]

// One sample per catalogue code. Every sample is parsed by `issueSchema`, and a test below
// checks that this map covers every code, so a new code in the catalogue fails here.
const samples: Record<string, Issue["params"]> = {
  required: {},
  invalid: {},
  too_short: { min: 3 },
  too_long: { max: 10 },
  too_small: { min: 1 },
  too_big: { max: 99 },
  not_integer: {},
  too_few: { min: 2 },
  too_many: { max: 4 },
  invalid_range: { min: 5, max: 1 },
  duplicate: { value: "dup" },
  unknown_option: { optionId: "opt_x" },
  other_text_required: {},
  invalid_date: {},
  offset_required: {},
  unknown_field: { fieldId: "f_x" },
  unsupported_schema_version: { found: 9 },
  unknown_property: { key: "colour" },
  unknown_field_type: { type: "hologram" },
  duplicate_field_id: { fieldId: "f_dup" },
  duplicate_option_id: { optionId: "o_dup" },
  reserved_id: { id: "other" },
  field_type_changed: { fieldId: "f1", previousType: "text", type: "number", version: 2 },
  field_kind_changed: {
    fieldId: "f1",
    type: "number",
    previousStoreAs: "string",
    storeAs: "number",
    version: 2,
  },
  field_config_incompatible: {
    fieldId: "f1",
    type: "text",
    properties: ["maxLength", "minLength", "pattern"],
    version: 3,
  },
  invalid_field_type: { type: "Bad Type" },
  duplicate_field_type: { type: "text" },
  incompatible_analytics: { storeAs: "string", summarize: "mean" },
  invalid_time_zone: { timeZone: "Mars/Base" },
}

const codes = issueSchema.options.map((option) => option.shape.code.value as string)
const placeholder = /[{}#]/

describe("shipped texts (AC21 parity)", () => {
  it("en and th have identical keys, including input.be_year", () => {
    expect(Object.keys(th).sort()).toEqual(Object.keys(en).sort())
    expect(en).toHaveProperty(["input.be_year"])
    expect(th).toHaveProperty(["input.be_year"])
  })

  it.each(locales)("%s has no empty text", (locale) => {
    const empty = Object.entries(tables[locale]).filter(([, text]) => text.trim() === "")
    expect(empty).toEqual([])
  })

  it("th is actually Thai, not a copy of en, for the BE year hint", () => {
    expect(th["input.be_year"]).toMatch(/[฀-๿]/)
    expect(th["input.be_year"]).not.toBe(en["input.be_year"])
  })
})

describe("issue messages (AC7)", () => {
  it("the samples cover every code of issueSchema, and each sample is a valid issue", () => {
    expect(codes).toHaveLength(29)
    expect(Object.keys(samples).sort()).toEqual([...codes].sort())
    for (const code of codes) {
      expect(() => issueSchema.parse({ code, params: samples[code], path: [] })).not.toThrow()
    }
  })

  describe.each(locales)("%s", (locale) => {
    const t = createTranslator(locale, {})

    it.each(codes)("code %s gives a non-empty message with no placeholder left", (code) => {
      const issue = issueSchema.parse({ code, params: samples[code], path: ["a"] })
      const message = t.issue(issue)
      expect(message.trim()).not.toBe("")
      expect(message).not.toMatch(placeholder)
      expect(tables[locale]).toHaveProperty([`issue.${code}`])
    })
  })

  it("th issue messages are Thai text", () => {
    const t = createTranslator("th", {})
    const issue = issueSchema.parse({ code: "required", params: {}, path: [] })
    expect(t.issue(issue)).toMatch(/[฀-๿]/)
  })
})

describe("host overrides (AC21)", () => {
  const key = "input.be_year" as const

  it.each(locales)("%s: an override replaces exactly one key", (locale) => {
    const base = createTranslator(locale, {})
    const over = createTranslator(locale, { [locale]: { [key]: "OVERRIDDEN" } })
    expect(over.text(key)).toBe("OVERRIDDEN")
    for (const other of Object.keys(en).filter((k) => k !== key)) {
      expect(over.text(other as never)).toBe(base.text(other as never))
    }
  })

  it("an override for the other locale is never read", () => {
    const t = createTranslator("th", { en: { [key]: "ENGLISH ONLY" } })
    expect(t.text(key)).toBe(createTranslator("th", {}).text(key))
    expect(t.text(key)).not.toBe("ENGLISH ONLY")
  })

  it("an unknown key is ignored and changes nothing", () => {
    const overrides = { en: { "no.such.key": "x" } } as unknown as MessageOverrides
    const t = createTranslator("en", overrides)
    const base = createTranslator("en", {})
    for (const k of Object.keys(en)) expect(t.text(k as never)).toBe(base.text(k as never))
  })

  it("an override reaches t.issue", () => {
    const t = createTranslator("en", { en: { "issue.required": "Fill this in" } })
    expect(t.issue(issueSchema.parse({ code: "required", params: {}, path: [] }))).toBe(
      "Fill this in",
    )
  })
})
