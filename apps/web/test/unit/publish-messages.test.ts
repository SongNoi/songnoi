import { type AbstractIntlMessages, createTranslator } from "next-intl"
import { describe, expect, it } from "vitest"
import en from "../../messages/en.json"
import th from "../../messages/th.json"
import { PUBLISH_ISSUE_CODES, PUBLISH_REFUSALS } from "@/modules/forms/domain/form"

// T031: every refusal and history issue Publish can report has a text in en and th (R12, R18).

// Widened so the namespace and keys are plain strings (they are data-driven below).
const catalogues: Record<"en" | "th", AbstractIntlMessages> = { en, th }
const LOCALES = ["en", "th"] as const

/** A superset of every issue's ICU params; extra params are ignored, a missing one throws. */
const PARAMS = {
  label: "อายุ",
  version: 1,
  previousType: "text",
  type: "number",
  previousStoreAs: "string",
  storeAs: "number",
  properties: "options",
  value: 1,
}

/** Formats `admin.form.publish.<key>`, throwing on a missing key or a bad ICU message. */
function format(locale: (typeof LOCALES)[number], key: string): string {
  const t = createTranslator({
    locale,
    messages: catalogues[locale],
    namespace: "admin.form.publish",
    onError: (error) => {
      throw error
    },
  })
  // The key is data-driven (codes and refusals), so it cannot be checked statically.
  return (t as unknown as (key: string, params: object) => string)(key, PARAMS)
}

const camel = (s: string) => s.replace(/_(\w)/g, (_, c: string) => c.toUpperCase())

describe("publish messages (AC14 message part, AC19 issue-code part)", () => {
  it.each(LOCALES.flatMap((l) => PUBLISH_ISSUE_CODES.map((code) => [l, code] as const)))(
    "AC19: %s has publish.issues.%s and it formats with its params",
    (locale, code) => {
      expect(format(locale, `issues.${code}`).trim()).not.toBe("")
    },
  )

  it.each(LOCALES.flatMap((l) => PUBLISH_REFUSALS.map((reason) => [l, camel(reason)] as const)))(
    "AC14: %s has publish.refused.%s",
    (locale, key) => {
      expect(format(locale, `refused.${key}`).trim()).not.toBe("")
    },
  )

  it.each(
    LOCALES.flatMap((l) =>
      PUBLISH_REFUSALS.filter((r) => r !== "history").map((r) => [l, camel(r)] as const),
    ),
  )("AC14/AC16: %s has publish.blocked.%s for every publishBlocked value", (locale, key) => {
    expect(format(locale, `blocked.${key}`).trim()).not.toBe("")
  })

  it.each(LOCALES)("AC14: %s has publish.issues.formLabel", (locale) => {
    expect(format(locale, "issues.formLabel").trim()).not.toBe("")
  })

  it("AC14: blocked.versionUnreadable has the spec's exact text in en and th", () => {
    expect(format("en", "blocked.versionUnreadable")).toBe("An earlier version cannot be read")
    expect(format("th", "blocked.versionUnreadable")).toBe("อ่านเวอร์ชันก่อนหน้าไม่ได้")
  })

  it("AC14: field_type_changed renders with the question label in en and th", () => {
    const texts = LOCALES.map((l) => format(l, "issues.field_type_changed"))
    for (const text of texts) expect(text).toContain(PARAMS.label)
    expect(texts[0]).not.toBe(texts[1])
  })
})
