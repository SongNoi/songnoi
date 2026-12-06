import { createFieldRegistry, dateField, parseFormSchema, validateResponse } from "@songnoi/schema"
import { describe, expect, it } from "vitest"
// T022, AC15 unit part. Runs under TZ Pacific/Pago_Pago (vitest.config.ts), so a result that reads
// the process zone for the date-only path shows up. The plan names no function; this file fixes it:
// parseDateInput(parts, { language, includeTime }) -> { ok: true, value } | { ok: false, error },
// the same result shape as parseNumberInput. Empty parts are `{ ok: true, value: undefined }`.
import { parseDateInput } from "../../src/fields/shared/date-input"

const registry = createFieldRegistry([dateField])
const parsed = parseFormSchema(
  {
    schemaVersion: 1,
    meta: { title: "t", language: "en" },
    fields: [{ fieldId: "d", type: "date", label: "D", config: {} }],
  },
  registry,
)
if (!parsed.ok) throw new Error("fixture schema invalid")

/** What the core says about a converted value. */
const coreSays = (value: string) => {
  const result = validateResponse(parsed.schema, { d: value }, registry)
  return result.ok ? "ok" : result.fields.d?.[0]?.code
}

const D = (day: string, month: string, year: string, language: string) =>
  parseDateInput({ day, month, year }, { language, includeTime: false })
const DT = (
  day: string,
  month: string,
  year: string,
  hour: string,
  minute: string,
  language = "en",
) => parseDateInput({ day, month, year, hour, minute }, { language, includeTime: true })

describe("AC15: date-input, date only", () => {
  it.each([
    ["th BE", "4", "11", "2569", "th", "2026-11-04"],
    ["th-TH is BE too", "4", "11", "2569", "th-TH", "2026-11-04"],
    ["th Thai digits", "๔", "๑๑", "๒๕๖๙", "th", "2026-11-04"],
    ["en Gregorian", "4", "11", "2026", "en", "2026-11-04"],
    ["en Thai digits", "๔", "๑๑", "๒๐๒๖", "en", "2026-11-04"],
    ["zero padded parts", "04", "01", "2569", "th", "2026-01-04"],
    ["surrounding spaces", " 4 ", " 11 ", " 2026 ", "en", "2026-11-04"],
    ["BE boundary 2400", "1", "1", "2400", "th", "1857-01-01"],
    ["leap day", "29", "2", "2024", "en", "2024-02-29"],
    ["year 1 pads to 4 digits", "1", "1", "1", "en", "0001-01-01"],
    ["year 9999", "31", "12", "9999", "en", "9999-12-31"],
  ])("%s gives %s", (_name, day, month, year, language, expected) => {
    expect(D(day, month, year, language)).toEqual({ ok: true, value: expected })
  })

  it("is unanswered when every part is empty", () => {
    expect(D("", "", "", "en")).toEqual({ ok: true, value: undefined })
    expect(D(" ", "", " ", "th")).toEqual({ ok: true, value: undefined })
  })

  it.each([
    ["a missing part", "4", "", "2026"],
    ["a non-digit part", "4", "x", "2026"],
    ["a signed part", "-4", "11", "2026"],
    ["a decimal part", "4.5", "11", "2026"],
  ])("%s gives invalid_date", (_name, day, month, year) => {
    expect(D(day, month, year, "en")).toEqual({ ok: false, error: "invalid_date" })
  })

  it.each([
    ["31/02", "31", "2", "2026", "en"],
    ["29/02 in a common year", "29", "2", "2025", "en"],
    ["month 13", "1", "13", "2026", "en"],
    ["day 0", "0", "1", "2026", "en"],
    ["year 0", "1", "1", "0", "en"],
    ["year 10000", "1", "1", "10000", "en"],
    ["31/02 in BE", "31", "2", "2569", "th"],
    ["BE year past 9999 CE", "1", "1", "12543", "th"],
  ])(
    "%s ends as invalid_date (refused here, or by the core), never a made-up date",
    (_name, day, month, year, language) => {
      const result = D(day, month, year, language)
      if (result.ok) expect(coreSays(result.value as string)).toBe("invalid_date")
      else expect(result).toEqual({ ok: false, error: "invalid_date" })
    },
  )
})

describe("AC15: date-input, be_year", () => {
  it.each(["2026", "2399", "1", "๒๐๒๖"])("a th form with year %s gives be_year", (year) => {
    expect(D("4", "11", year, "th")).toEqual({ ok: false, error: "be_year" })
    expect(D("4", "11", year, "th-TH")).toEqual({ ok: false, error: "be_year" })
  })

  it("never applies the BE rule to other languages", () => {
    expect(D("4", "11", "2026", "en")).toEqual({ ok: true, value: "2026-11-04" })
    expect(D("4", "11", "2399", "en-GB")).toEqual({ ok: true, value: "2399-11-04" })
  })
})

describe("AC15: date-input, includeTime", () => {
  // The process zone is UTC-11 here, so only a "local wall time" implementation gives these values.
  it("builds the instant from the local wall time", () => {
    expect(DT("4", "11", "2026", "17", "30")).toEqual({
      ok: true,
      value: new Date(2026, 10, 4, 17, 30, 0, 0).toISOString(),
    })
  })

  it("converts a BE year before building the time", () => {
    expect(DT("4", "11", "2569", "17", "30", "th")).toEqual({
      ok: true,
      value: new Date(2026, 10, 4, 17, 30, 0, 0).toISOString(),
    })
  })

  it("accepts Thai digits in the time", () => {
    expect(DT("4", "11", "2026", "๑๗", "๓๐")).toEqual(DT("4", "11", "2026", "17", "30"))
  })

  it.each([
    ["hour 24", "4", "11", "2026", "24", "0"],
    ["minute 60", "4", "11", "2026", "12", "60"],
    ["a missing hour", "4", "11", "2026", "", "30"],
    ["a missing minute", "4", "11", "2026", "12", ""],
    ["a non-digit hour", "4", "11", "2026", "ab", "30"],
    ["31/02", "31", "2", "2026", "12", "0"],
  ])("%s gives invalid_date", (_name, d, m, y, h, min) => {
    expect(DT(d, m, y, h, min)).toEqual({ ok: false, error: "invalid_date" })
  })

  it("keeps years 1 to 99 (no two-digit shift)", () => {
    const result = DT("1", "1", "50", "0", "0")
    expect(result.ok).toBe(true)
    expect(result.ok && new Date(result.value as string).getFullYear()).toBe(50)
  })

  it("is unanswered when the date and time parts are all empty", () => {
    expect(DT("", "", "", "", "")).toEqual({ ok: true, value: undefined })
  })

  it("a th form with a Gregorian year gives be_year", () => {
    expect(DT("4", "11", "2026", "17", "30", "th")).toEqual({ ok: false, error: "be_year" })
  })
})
