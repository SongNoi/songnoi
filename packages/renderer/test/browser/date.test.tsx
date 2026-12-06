import { afterEach, describe, expect, it, vi } from "vitest"
import { createFieldUIRegistry, FormRenderer } from "../../src/api"
import { createTranslator, type Locale } from "../../src/core/texts"
import { dateFieldUI } from "../../src/fields/date"
import { en } from "../../src/messages/en"
import { th } from "../../src/messages/th"
import { typedSchema } from "../fixtures/typed-schema"
import { clear, click, errorOf, inputOf, press, submitButton, tab, textOfIds, type } from "./dom"
import { cleanup, render } from "./render-helper"

// T022 component part: AC15 (submits) and AC16 (keyboard, hint, announced error). The browser runs
// in Asia/Bangkok (vitest.browser.config.ts). Texts by key.
afterEach(cleanup)

const registry = createFieldUIRegistry([dateFieldUI])
const texts = { en, th } as const

function mount(opts: {
  language: string
  locale?: Locale
  includeTime?: boolean
  required?: boolean
}) {
  const locale = opts.locale ?? (opts.language.startsWith("th") ? "th" : "en")
  const onSubmit = vi.fn<(answers: Record<string, unknown>) => unknown>()
  const label = locale === "th" ? "วันเกิด" : "Birthday"
  const schema = typedSchema(
    registry,
    [
      {
        fieldId: "d",
        type: "date",
        label,
        ...(opts.required ? { required: true } : {}),
        config: opts.includeTime ? { includeTime: true } : {},
      },
    ],
    opts.language,
  )
  const container = render(
    <FormRenderer schema={schema} registry={registry} locale={locale} onSubmit={onSubmit} />,
  )
  const tx = texts[locale]
  const part = (name: string) => inputOf(container, `${label} ${name}`)
  return {
    container,
    onSubmit,
    tx,
    t: createTranslator(locale),
    day: () => part(tx["field.date.day"]),
    month: () => part(tx["field.date.month"]),
    year: () => part(locale === "th" ? tx["field.date.year_be"] : tx["field.date.year"]),
    hour: () => part(tx["field.time.hour"]),
    minute: () => part(tx["field.time.minute"]),
    submit: () => click(submitButton(container, tx["form.submit"])),
  }
}

type Form = ReturnType<typeof mount>
function groupOf(root: ParentNode): Element {
  const group = root.querySelector('[role="group"]')
  if (!group) throw new Error("no date group")
  return group
}
async function fill(form: Form, day: string, month: string, year: string) {
  // userEvent.type throws on empty text, so an empty part is simply left untouched
  if (day) await type(form.day(), day)
  if (month) await type(form.month(), month)
  if (year) await type(form.year(), year)
}

describe("AC15: date entry submits the Gregorian date", () => {
  it("th form: 4/11/2569 submits 2026-11-04", async () => {
    const form = mount({ language: "th" })
    await fill(form, "4", "11", "2569")
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ d: "2026-11-04" })
  })

  it("th form: Thai digits submit 2026-11-04", async () => {
    const form = mount({ language: "th" })
    await fill(form, "๔", "๑๑", "๒๕๖๙")
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ d: "2026-11-04" })
  })

  it("th-TH form is BE as well", async () => {
    const form = mount({ language: "th-TH" })
    await fill(form, "4", "11", "2569")
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ d: "2026-11-04" })
  })

  it("en form: 4/11/2026 submits 2026-11-04", async () => {
    const form = mount({ language: "en" })
    await fill(form, "4", "11", "2026")
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ d: "2026-11-04" })
  })

  it("th form: a Gregorian year shows the BE-year message, stores nothing and blocks submit, then 2569 fixes it", async () => {
    const form = mount({ language: "th" })
    await fill(form, "4", "11", "2026")
    await form.submit()
    expect(form.onSubmit).not.toHaveBeenCalled()
    expect(errorOf(form.day())).toBe(th["input.be_year"])
    expect(textOfIds(form.year(), "aria-describedby")).toContain(th["input.be_year"])

    await clear(form.year())
    await type(form.year(), "2569")
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ d: "2026-11-04" })
  })

  it("the BE-year message follows the chrome language, not the form language", async () => {
    const form = mount({ language: "th", locale: "en" })
    await fill(form, "4", "11", "2026")
    await form.submit()
    expect(errorOf(form.day())).toBe(en["input.be_year"])
  })

  it.each([
    ["31/02/2569 in th", "th", ["31", "2", "2569"]],
    ["31/02/2026 in en", "en", ["31", "2", "2026"]],
    ["year 0 in en", "en", ["1", "1", "0"]],
    ["year 10000 in en", "en", ["1", "1", "10000"]],
    ["a half-filled date", "en", ["4", "", "2026"]],
  ])("%s shows invalid_date and blocks submit", async (_name, language, [d, m, y]) => {
    const form = mount({ language })
    await fill(form, d ?? "", m ?? "", y ?? "")
    await form.submit()
    expect(form.onSubmit).not.toHaveBeenCalled()
    expect(errorOf(form.day())).toBe(form.t.issue({ code: "invalid_date", params: {}, path: [] }))
  })

  it("an empty optional date submits without the key; an empty required one shows required", async () => {
    const optional = mount({ language: "en" })
    await optional.submit()
    expect(optional.onSubmit).toHaveBeenCalledWith({})
    cleanup()

    const needed = mount({ language: "en", required: true })
    await needed.submit()
    expect(needed.onSubmit).not.toHaveBeenCalled()
    expect(errorOf(needed.day())).toBe(needed.t.issue({ code: "required", params: {}, path: [] }))
  })

  it("includeTime in th: 4/11/2569 17:30 submits 2026-11-04T10:30:00.000Z (Asia/Bangkok)", async () => {
    const form = mount({ language: "th", includeTime: true })
    await fill(form, "4", "11", "2569")
    await type(form.hour(), "17")
    await type(form.minute(), "30")
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ d: "2026-11-04T10:30:00.000Z" })
  })

  it("includeTime in en: 4/11/2026 17:30 submits the same instant; hour 24 is invalid_date", async () => {
    const form = mount({ language: "en", includeTime: true })
    await fill(form, "4", "11", "2026")
    await type(form.hour(), "24")
    await type(form.minute(), "0")
    await form.submit()
    expect(form.onSubmit).not.toHaveBeenCalled()
    expect(errorOf(form.day())).toBe(form.t.issue({ code: "invalid_date", params: {}, path: [] }))

    await clear(form.hour())
    await type(form.hour(), "17")
    await clear(form.minute())
    await type(form.minute(), "30")
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ d: "2026-11-04T10:30:00.000Z" })
  })
})

describe.each(["en", "th"] as const)("AC16: date accessibility in %s", (language) => {
  const hintKey = language === "th" ? "field.date.hint_be" : "field.date.hint"

  it("is a group named by the label whose description holds the format hint (and the time hint)", () => {
    const form = mount({ language, includeTime: true })
    const group = groupOf(form.container)
    const label = language === "th" ? "วันเกิด" : "Birthday"
    expect(textOfIds(group, "aria-labelledby")).toBe(label)
    expect(textOfIds(group, "aria-describedby")).toContain(form.tx[hintKey])
    expect(textOfIds(form.day(), "aria-describedby")).toContain(form.tx[hintKey])
    expect(textOfIds(form.hour(), "aria-describedby")).toContain(form.tx["field.time.hint"])
  })

  it("is entered by keyboard only: Tab between parts, no auto-advance, Enter submits", async () => {
    const form = mount({ language, includeTime: true })
    const [d, m, y] = language === "th" ? ["4", "11", "2569"] : ["4", "11", "2026"]
    await tab()
    expect(document.activeElement).toBe(form.day())
    await press(d)
    await press("{Tab}")
    expect(document.activeElement).toBe(form.month())
    await press(m)
    await press("{Tab}")
    expect(document.activeElement).toBe(form.year())
    await press(y)
    expect(document.activeElement).toBe(form.year()) // four digits typed, focus stayed
    await press("{Tab}")
    expect(document.activeElement).toBe(form.hour())
    await press("17")
    expect(document.activeElement).toBe(form.hour()) // two digits typed, focus stayed
    await press("{Tab}")
    expect(document.activeElement).toBe(form.minute())
    await press("30")
    await press("{Shift>}{Tab}{/Shift}")
    expect(document.activeElement).toBe(form.hour()) // Shift+Tab goes back
    await press("{Tab}")
    await press("{Tab}")
    expect(document.activeElement).toBe(submitButton(form.container, form.tx["form.submit"]))
    await press("{Enter}")
    expect(form.onSubmit).toHaveBeenCalledWith({ d: "2026-11-04T10:30:00.000Z" })
  })

  it("announces an error in the field's live region and ties it to the entry", async () => {
    const form = mount({ language })
    await fill(form, "31", "2", language === "th" ? "2569" : "2026")
    await form.submit()
    const message = form.t.issue({ code: "invalid_date", params: {}, path: [] })
    expect(errorOf(form.day())).toBe(message)
    const group = groupOf(form.container)
    for (const el of [group, form.day(), form.month(), form.year()]) {
      expect(textOfIds(el, "aria-describedby")).toContain(message)
    }
    expect(textOfIds(form.day(), "aria-describedby")).toContain(form.tx[hintKey])
  })
})
