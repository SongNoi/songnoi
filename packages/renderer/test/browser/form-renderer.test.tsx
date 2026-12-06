import { useState } from "react"
import { act } from "react"
import { validateResponse, type FormSchema } from "@songnoi/schema"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFieldUIRegistry, FormRenderer } from "../../src/api"
import { ErrorSummary } from "../../src/core/error-summary"
import { createTranslator } from "../../src/core/texts"
import { en } from "../../src/messages/en"
import { th } from "../../src/messages/th"
import { boomUI, noteUI, plainUI } from "../fixtures/plugin-field"
import { schemaOf } from "../fixtures/schemas"
import {
  click,
  clear,
  errorOf,
  focusedSummary,
  inputOf,
  inputs,
  linkAt,
  liveRegion,
  press,
  submitButton,
  summaryLinks,
  tab,
  textOfIds,
  type,
} from "./dom"
import { cleanup, render } from "./render-helper"

// T010, T012, T014: <FormRenderer> in real Chromium (AC2, AC4, AC5, AC6, AC8, AC9, AC10, AC21
// chrome part, AC28). Texts are looked up in the shipped tables by key, never hard-coded.
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const registry = createFieldUIRegistry([plainUI, noteUI, boomUI])
const t = createTranslator("en")
const required = { type: "acme/note", required: true }
const noop = () => undefined

function mount(schema: FormSchema, props: Partial<Parameters<typeof FormRenderer>[0]> = {}) {
  const onSubmit = vi.fn<(answers: unknown) => Promise<unknown> | undefined>()
  const container = render(
    <FormRenderer schema={schema} registry={registry} onSubmit={onSubmit} {...props} />,
  )
  return { container, onSubmit, submit: () => click(submitButton(container, en["form.submit"])) }
}

describe("AC5: structure and plain text", () => {
  const payload = "<b>x</b><img src=x onerror=alert(1)>"

  it("shows the title, the description with its line breaks, and fields in schema order", () => {
    const schema = schemaOf(
      [
        { fieldId: "b2", label: "Second asked first", help: "Help for second", ...required },
        { fieldId: "a1", label: "First asked second" },
      ],
      { title: "Customer survey", description: "Line one\nLine two\n\nLine four" },
    )
    const { container } = mount(schema)

    expect(container.querySelector("form")?.noValidate).toBe(true)
    expect(container.querySelector("h2")?.textContent).toBe("Customer survey")
    const description = [...container.querySelectorAll("p")].find((p) =>
      p.textContent.startsWith("Line one"),
    )
    expect(description?.textContent).toBe("Line one\nLine two\n\nLine four")

    const fields = inputs(container)
    expect(fields.map((i) => textOfIds(i, "aria-labelledby"))).toEqual([
      "Second asked first",
      "First asked second",
    ])
    const [first, second] = fields
    expect(first && textOfIds(first, "aria-describedby")).toContain("Help for second")
    expect(first?.getAttribute("aria-required")).toBe("true")
    expect(second?.getAttribute("aria-required")).not.toBe("true")
  })

  it("marks a required field with text outside the label, and an optional one with nothing", () => {
    const { container } = mount(
      schemaOf([
        { fieldId: "r", label: "Need", ...required },
        { fieldId: "o", label: "Maybe" },
      ]),
    )
    const labelOf = (label: string) =>
      document.getElementById(inputOf(container, label).getAttribute("aria-labelledby") ?? "")
    expect(labelOf("Need")?.textContent).toBe("Need")
    expect(labelOf("Need")?.parentElement?.textContent).toContain(en["form.required"])
    expect(labelOf("Maybe")?.parentElement?.textContent).not.toContain(en["form.required"])
  })

  it("shows markup in the title, description, label and help literally and creates no element", () => {
    const { container } = mount(
      schemaOf([{ fieldId: "x", label: `L ${payload}`, help: `H ${payload}` }], {
        title: `T ${payload}`,
        description: `D ${payload}`,
      }),
    )
    for (const text of [`T ${payload}`, `D ${payload}`, `L ${payload}`, `H ${payload}`]) {
      expect(container.textContent).toContain(text)
    }
    expect(container.querySelector("b, img")).toBeNull()
  })
})

describe("AC6: submit contract", () => {
  const schema = schemaOf([
    { fieldId: "name", label: "Name", ...required },
    { fieldId: "note", label: "Note" },
    { fieldId: "skip", label: "Left empty" },
  ])

  it("calls onSubmit once with exactly what validateResponse returns, and makes no request", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch")
    const open = vi.spyOn(XMLHttpRequest.prototype, "open")
    const send = vi.spyOn(XMLHttpRequest.prototype, "send")
    const { container, onSubmit, submit } = mount(schema)

    await type(inputOf(container, "Name"), "  Somchai  ")
    await type(inputOf(container, "Note"), "hello")
    await submit()

    const expected = validateResponse(
      schema,
      { name: "  Somchai  ", note: "hello" },
      registry.fields,
    )
    expect(expected.ok).toBe(true)
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith(expected.ok ? expected.answers : undefined)
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({ name: "Somchai", note: "hello" })
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it("never calls onSubmit while an issue remains", async () => {
    const { onSubmit, submit } = mount(schema)
    await submit()
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("submits an empty schema as {}", async () => {
    const { onSubmit, submit } = mount(schemaOf([]))
    await submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith({})
  })
})

describe("AC10: busy submit", () => {
  const schema = schemaOf([{ fieldId: "name", label: "Name", ...required }])

  it("marks the form busy and ignores a second submit while the promise is pending", async () => {
    let settle: (value: unknown) => void = noop
    const { container, onSubmit, submit } = mount(schema)
    onSubmit.mockReturnValue(new Promise((resolve) => (settle = resolve)))
    await type(inputOf(container, "Name"), "Somchai")

    await submit()
    const form = container.querySelector("form")
    expect(form?.getAttribute("aria-busy")).toBe("true")
    expect(submitButton(container, en["form.submitting"]).getAttribute("aria-disabled")).toBe(
      "true",
    )

    // A user cannot click an aria-disabled button through Playwright, but Enter in a field resubmits.
    await click(inputOf(container, "Name"))
    await press("{Enter}")
    expect(onSubmit).toHaveBeenCalledTimes(1)

    await act(async () => {
      settle(undefined)
      await Promise.resolve()
    })
    expect(form?.getAttribute("aria-busy")).not.toBe("true")
    expect(submitButton(container, en["form.submit"])).toBeTruthy()
  })

  it("keeps the answers after a rejection and lets the respondent try again", async () => {
    const { container, onSubmit, submit } = mount(schema)
    onSubmit.mockImplementationOnce(() => Promise.reject(new Error("offline")))
    await type(inputOf(container, "Name"), "Somchai")

    await submit()
    expect(container.querySelector("form")?.getAttribute("aria-busy")).not.toBe("true")
    expect(inputOf(container, "Name").value).toBe("Somchai")

    await submit()
    expect(onSubmit).toHaveBeenCalledTimes(2)
  })
})

describe("AC8: error timing", () => {
  const required2 = schemaOf([
    { fieldId: "a", label: "Alpha", ...required },
    { fieldId: "b", label: "Beta", ...required },
  ])
  const requiredText = t.issue({ code: "required", params: {}, path: [] })

  it("tabbing past an untouched field shows nothing", async () => {
    const { container } = mount(required2)
    await click(inputOf(container, "Alpha"))
    await tab()
    expect(document.activeElement).toBe(inputOf(container, "Beta"))
    expect(errorOf(inputOf(container, "Alpha"))).toBe("")
    expect(inputOf(container, "Alpha").getAttribute("aria-invalid")).not.toBe("true")
    expect(container.textContent).not.toContain(requiredText)
  })

  it("a changed-then-invalid field shows its error on blur, not before", async () => {
    const { container } = mount(required2)
    const alpha = inputOf(container, "Alpha")
    await type(alpha, "x")
    await clear(alpha)
    expect(errorOf(alpha)).toBe("")

    await tab()
    expect(errorOf(alpha)).toBe(requiredText)
    expect(alpha.getAttribute("aria-invalid")).toBe("true")
    expect(textOfIds(alpha, "aria-describedby")).toContain(requiredText)
    expect(errorOf(inputOf(container, "Beta"))).toBe("")
  })

  it("a shown error updates while the respondent types", async () => {
    const schema = schemaOf([{ fieldId: "m", label: "Min three", config: { minLength: 3 } }])
    const { container } = mount(schema)
    const field = inputOf(container, "Min three")
    await type(field, "a")
    await tab()
    expect(errorOf(field)).toBe(t.issue({ code: "too_short", params: { min: 3 }, path: [] }))

    await click(field)
    await type(field, "bc")
    expect(document.activeElement).toBe(field)
    expect(errorOf(field)).toBe("")
    expect(field.getAttribute("aria-invalid")).not.toBe("true")
  })

  it("submit shows every error at its field", async () => {
    const { container, submit } = mount(required2)
    await submit()
    expect(errorOf(inputOf(container, "Alpha"))).toBe(requiredText)
    expect(errorOf(inputOf(container, "Beta"))).toBe(requiredText)
  })
})

describe("AC9: error summary", () => {
  const schema = schemaOf([
    { fieldId: "a", label: "Alpha", ...required },
    { fieldId: "b", label: "Beta" },
    { fieldId: "c", label: "Gamma", config: { minLength: 3 } },
    { fieldId: "d", label: "Delta", ...required },
  ])
  const requiredText = t.issue({ code: "required", params: {}, path: [] })

  it("a failed submit focuses the summary, with a counted heading and links in field order", async () => {
    const { container, onSubmit, submit } = mount(schema)
    await type(inputOf(container, "Gamma"), "ab")
    await submit()

    const summary = focusedSummary()
    expect(container.contains(summary)).toBe(true)
    expect(summary.getAttribute("tabindex")).toBe("-1")
    expect(summary.textContent).toContain(t.text("form.summary_title", { n: 3 }))
    expect(summaryLinks(summary).map((a) => a.textContent.trim())).toEqual([
      `Alpha: ${requiredText}`,
      `Gamma: ${t.issue({ code: "too_short", params: { min: 3 }, path: [] })}`,
      `Delta: ${requiredText}`,
    ])
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("a link moves focus to that field's first input", async () => {
    const { container, submit } = mount(schema)
    await type(inputOf(container, "Gamma"), "ab")
    await submit()
    await click(linkAt(focusedSummary(), 2))
    expect(document.activeElement).toBe(inputOf(container, "Delta"))
    await submit()
    await click(linkAt(focusedSummary(), 0))
    expect(document.activeElement).toBe(inputOf(container, "Alpha"))
  })

  it("the heading counts one problem with the singular text", async () => {
    const { submit } = mount(schemaOf([{ fieldId: "a", label: "Alpha", ...required }]))
    await submit()
    expect(focusedSummary().textContent).toContain(t.text("form.summary_title", { n: 1 }))
  })

  it("a valid submit removes the summary", async () => {
    const { container, onSubmit, submit } = mount(schema)
    await type(inputOf(container, "Gamma"), "ab")
    await submit()
    expect(container.textContent).toContain(t.text("form.summary_title", { n: 3 }))

    await type(inputOf(container, "Alpha"), "a")
    await type(inputOf(container, "Delta"), "d")
    await type(inputOf(container, "Gamma"), "c")
    await submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(container.textContent).not.toContain(t.text("form.summary_title", { n: 3 }))
    expect(container.textContent).not.toContain(t.text("form.summary_title", { n: 1 }))
  })

  // A set-level issue cannot arise through the public props (R5), so render the internal summary.
  it("AC9: a set-level issue appears in the summary as text without a link", () => {
    const container = render(
      <ErrorSummary
        id="s"
        title="1 problem"
        items={[{ key: "set", text: "The answers are not valid" }]}
        onSelect={noop}
      />,
    )
    expect(container.textContent).toContain("The answers are not valid")
    expect(container.querySelector("a")).toBeNull()
  })
})

describe.each([
  ["a type missing from the registry", "acme/ghost"],
  ["a Render that throws", "acme/boom"],
])("AC4: unsupported field (%s)", (_name, badType) => {
  const schema = schemaOf([
    { fieldId: "first", label: "First" },
    { fieldId: "bad", type: badType, label: "Broken one" },
    { fieldId: "last", label: "Last" },
  ])
  const unsupported = en["input.unsupported"]

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(noop) // React logs a caught render error
  })

  it("keeps the other fields working and shows the notice with the label in place", async () => {
    // Chromium has no `process`; a bundler's dev build does, so stand one in (plan: dev-only warn).
    vi.stubGlobal("process", { env: { NODE_ENV: "development" } })
    const warn = vi.spyOn(console, "warn").mockImplementation(noop)
    const { container, onSubmit } = mount(schema)

    expect(() => inputOf(container, "First")).not.toThrow()
    await type(inputOf(container, "Last"), "still works")
    expect(inputOf(container, "Last").value).toBe("still works")

    const notice = [...container.querySelectorAll('[tabindex="-1"]')].find(
      (el) => el.textContent.includes(unsupported) && el.textContent.includes("Broken one"),
    )
    expect(notice).toBeDefined()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(JSON.stringify(warn.mock.calls)).toContain(badType)
  })

  // The production half (no warning when NODE_ENV is "production") is in test/node/dev-warning.test.ts:
  // Vite rewrites process.env.NODE_ENV in browser tests, so it cannot be flipped here.
  it("does not throw where there is no process global", () => {
    vi.spyOn(console, "warn").mockImplementation(noop)
    expect(() => mount(schema)).not.toThrow()
  })

  it("blocks submit, and the summary link shows the unsupported text and focuses the notice", async () => {
    vi.spyOn(console, "warn").mockImplementation(noop)
    const { container, onSubmit, submit } = mount(schema)
    await type(inputOf(container, "First"), "ok")
    await submit()

    expect(onSubmit).not.toHaveBeenCalled()
    const summary = focusedSummary()
    const links = summaryLinks(summary)
    expect(links.map((a) => a.textContent.trim())).toEqual([`Broken one: ${unsupported}`])
    expect(summary.textContent).not.toContain(en["issue.unknown_field_type"])

    await click(linkAt(summary, 0))
    const focused = document.activeElement as HTMLElement
    expect(focused.getAttribute("tabindex")).toBe("-1")
    expect(focused.textContent).toContain(unsupported)
    expect(focused.textContent).toContain("Broken one")
  })
})

describe("AC28: the schema changes under the form", () => {
  it("keeps unchanged answers, drops the removed field and raises no unknown_field", async () => {
    const before = schemaOf([
      { fieldId: "keep", label: "Keep" },
      { fieldId: "gone", label: "Gone" },
    ])
    const after = schemaOf([
      { fieldId: "keep", label: "Keep" },
      { fieldId: "fresh", label: "Fresh" },
    ])
    let swap: (schema: FormSchema) => void = noop
    const onSubmit = vi.fn()
    function Harness() {
      const [schema, setSchema] = useState(before)
      swap = setSchema
      return <FormRenderer schema={schema} registry={registry} onSubmit={onSubmit} />
    }
    const container = render(<Harness />)
    await type(inputOf(container, "Keep"), "kept answer")
    await type(inputOf(container, "Gone"), "removed answer")

    await act(async () => {
      swap(after)
      await Promise.resolve()
    })
    expect(inputOf(container, "Keep").value).toBe("kept answer")
    expect(inputOf(container, "Fresh").value).toBe("")
    expect(() => inputOf(container, "Gone")).toThrow()

    await click(submitButton(container, en["form.submit"]))
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith({ keep: "kept answer" })
    expect(container.textContent).not.toContain(en["issue.unknown_field"])
  })
})

describe("AC21 (chrome part): locale th", () => {
  it("renders Thai chrome: lang, required marker, submit text and a Thai summary", async () => {
    const tth = createTranslator("th")
    const schema = schemaOf([{ fieldId: "a", label: "ชื่อ", ...required }], {
      title: "แบบสอบถาม",
      language: "th",
    })
    const { container } = mount(schema, { locale: "th" })

    expect(container.querySelector("form")?.getAttribute("lang")).toBe("th")
    expect(container.textContent).toContain(th["form.required"])
    expect(container.textContent).not.toContain(en["form.required"])

    await click(submitButton(container, th["form.submit"]))
    const summary = focusedSummary()
    expect(summary.textContent).toContain(tth.text("form.summary_title", { n: 1 }))
    expect(summaryLinks(summary)[0]?.textContent.trim()).toBe(
      `ชื่อ: ${tth.issue({ code: "required", params: {}, path: [] })}`,
    )
    expect(liveRegion(inputOf(container, "ชื่อ")).textContent).toBe(
      tth.issue({ code: "required", params: {}, path: [] }),
    )
  })
})
