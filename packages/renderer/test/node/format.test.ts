import { issueSchema } from "@songnoi/schema"
import { describe, expect, it } from "vitest"
import { createTranslator, type Locale } from "../../src/core/texts"

// The formatter is exercised through host overrides of one real key, so these tests do not depend
// on the wording of the shipped texts.
const key = "input.be_year" as const
const translate = (locale: Locale, template: string) =>
  createTranslator(locale, { [locale]: { [key]: template } })
const thaiDigits = /[๐-๙٠-٩]/

describe("formatter: {name} substitution", () => {
  it("fills named params", () => {
    expect(translate("en", "Hello {name}, {name}!").text(key, { name: "Ann" })).toBe(
      "Hello Ann, Ann!",
    )
  })

  it("fills Thai text params untouched", () => {
    expect(translate("th", "สวัสดี {name}").text(key, { name: "สมชาย" })).toBe("สวัสดี สมชาย")
  })
})

describe("formatter: plural with #", () => {
  const template = "{n, plural, one {# item} other {# items}}"

  it("en picks one and other by Intl.PluralRules", () => {
    const t = translate("en", template)
    expect(t.text(key, { n: 1 })).toBe("1 item")
    expect(t.text(key, { n: 0 })).toBe("0 items")
    expect(t.text(key, { n: 2 })).toBe("2 items")
  })

  it("# is replaced inside a plural branch and a plain {name} works beside it", () => {
    const t = translate("en", "{who}: {n, plural, one {# error} other {# errors}}")
    expect(t.text(key, { who: "Form", n: 3 })).toBe("Form: 3 errors")
  })

  it("th has one plural category, so a template with only other works", () => {
    expect(translate("th", "{n, plural, other {# รายการ}}").text(key, { n: 5 })).toBe("5 รายการ")
  })
})

describe("formatter: ASCII digits in both locales", () => {
  it.each(["en", "th"] as const)("%s: number params use Latin digits", (locale) => {
    const t = translate(locale, "{n}")
    const out = t.text(key, { n: 2569 })
    expect(out).toMatch(/^2,?569$/)
    expect(out).not.toMatch(thaiDigits)
  })

  it("th: # in a plural branch uses Latin digits", () => {
    const out = translate("th", "{n, plural, other {# ครั้ง}}").text(key, { n: 12 })
    expect(out).toBe("12 ครั้ง")
  })

  it("th: an issue limit is formatted with Latin digits", () => {
    const t = createTranslator("th", {})
    const message = t.issue(issueSchema.parse({ code: "too_short", params: { min: 3 }, path: [] }))
    expect(message).toContain("3")
    expect(message).not.toMatch(thaiDigits)
  })
})

describe("formatter: array params use Intl.ListFormat (N11)", () => {
  const properties = ["maxLength", "minLength", "pattern"]
  const issue = issueSchema.parse({
    code: "field_config_incompatible",
    params: { fieldId: "f1", type: "text", properties, version: 3 },
    path: [],
  })

  it.each(["en", "th"] as const)("%s: an array param is joined as a conjunction list", (locale) => {
    const joined = new Intl.ListFormat(locale, { type: "conjunction" }).format(properties)
    expect(translate(locale, "{list}").text(key, { list: properties })).toBe(joined)
  })

  it.each(["en", "th"] as const)(
    "%s: t.issue joins the properties of field_config_incompatible",
    (locale) => {
      const joined = new Intl.ListFormat(locale, { type: "conjunction" }).format(properties)
      expect(createTranslator(locale, {}).issue(issue)).toContain(joined)
    },
  )
})

describe("t.issue(issue)", () => {
  it("uses issue.<code> with issue.params", () => {
    const t = createTranslator("en", {
      en: { "issue.too_long": "At most {max} characters" },
    })
    const issue = issueSchema.parse({ code: "too_long", params: { max: 20 }, path: ["f"] })
    expect(t.issue(issue)).toBe("At most 20 characters")
  })

  it("matches t.text(`issue.<code>`, params)", () => {
    const t = createTranslator("en", {})
    const issue = issueSchema.parse({ code: "too_few", params: { min: 2 }, path: [] })
    expect(t.issue(issue)).toBe(t.text("issue.too_few", { min: 2 }))
  })
})
