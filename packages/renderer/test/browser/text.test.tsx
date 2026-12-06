import { parseFormSchema, type FormSchema } from "@songnoi/schema"
import { act } from "react"
import { userEvent } from "vitest/browser"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createFieldUIRegistry, FormRenderer } from "../../src/api"
import { createTranslator } from "../../src/core/texts"
import { en } from "../../src/messages/en"
import { textareaFieldUI, textFieldUI } from "../../src/fields/index"
import { click, inputOf, submitButton, tab, textOfIds, type } from "./dom"
import { cleanup, render } from "./render-helper"

// T016: the `text` / `textarea` parts through <FormRenderer> (AC11, AC23 text part), in real
// Chromium. Texts are looked up in the shipped tables by key.
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const registry = createFieldUIRegistry([textFieldUI, textareaFieldUI])
const t = createTranslator("en")
const tooLong = (max: number) => t.issue({ code: "too_long", params: { max }, path: [] })
const counterText = (count: number, max: number) => t.text("field.counter", { count, max })
const outside = t.text("field.counter.outside")
const inside = t.text("field.counter.inside")

type Kind = "text" | "textarea"

function schemaFor(type: Kind, config?: Record<string, unknown>): FormSchema {
  const parsed = parseFormSchema(
    {
      schemaVersion: 1,
      meta: { title: "Survey", language: "en" },
      fields: [{ fieldId: "f", type, label: "Comment", ...(config ? { config } : {}) }],
    },
    registry.fields,
  )
  if (!parsed.ok) throw new Error(`fixture schema invalid: ${JSON.stringify(parsed.issues)}`)
  return parsed.schema
}

function textareaOf(container: HTMLElement): HTMLTextAreaElement {
  const el = container.querySelector("textarea")
  if (!el) throw new Error("no textarea")
  return el
}

function mount(kind: Kind, config?: Record<string, unknown>) {
  const onSubmit = vi.fn<(answers: unknown) => unknown>()
  const container = render(
    <FormRenderer schema={schemaFor(kind, config)} registry={registry} onSubmit={onSubmit} />,
  )
  const field = (): HTMLInputElement | HTMLTextAreaElement =>
    kind === "text" ? inputOf(container, "Comment") : textareaOf(container)
  return {
    container,
    onSubmit,
    field,
    submit: () => click(submitButton(container, en["form.submit"])),
  }
}

// A paste-like replacement of the whole value (one input event, no per-key handling).
const fill = (el: Element, text: string) =>
  act(async () => {
    await userEvent.fill(el, text)
  })

/** The counter `<p>` that the field points at with `aria-describedby`, if any. */
const counterOf = (field: Element): Element | undefined =>
  (field.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id) ?? undefined)
    .find((el) => el?.tagName === "P" && /\d+\s*\/\s*\d+/.test(el.textContent))

/** Text of every polite live region of the field except the one holding the error. */
const announcements = (container: HTMLElement): string =>
  [...container.querySelectorAll('[data-sn-field] [aria-live="polite"]')]
    .map((el) => el.textContent.trim())
    .join("|")

describe.each<Kind>(["text", "textarea"])("AC11: %s counter", (kind) => {
  it("is absent without maxLength", async () => {
    const { container, field } = mount(kind)
    await type(field(), "hello")
    expect(counterOf(field())).toBeUndefined()
    expect(container.textContent).not.toMatch(/\d+\s*\/\s*\d+/)
  })

  it("shows count / max, tied to the field, and starts at 0", async () => {
    const { field } = mount(kind, { maxLength: 10 })
    expect(counterOf(field())?.textContent).toBe(counterText(0, 10))
    await type(field(), "abc")
    expect(counterOf(field())?.textContent).toBe(counterText(3, 10))
    expect(textOfIds(field(), "aria-describedby")).toContain(counterText(3, 10))
  })

  it("counts user-perceived characters: สวัสดี is 4, a family emoji is 1", async () => {
    const { field } = mount(kind, { maxLength: 10 })
    await fill(field(), "สวัสดี")
    expect(counterOf(field())?.textContent).toBe(counterText(4, 10))
    await fill(field(), "👨‍👩‍👧‍👦")
    expect(counterOf(field())?.textContent).toBe(counterText(1, 10))
  })

  it("counts the trimmed text", async () => {
    const { field } = mount(kind, { maxLength: 10 })
    await fill(field(), "   abc   ")
    expect(counterOf(field())?.textContent).toBe(counterText(3, 10))
  })

  it("does not cut input at the limit and shows too_long on blur, tied to the field", async () => {
    const { field, onSubmit, submit } = mount(kind, { maxLength: 5 })
    const text = "abcdefgh"
    await fill(field(), text)
    expect(field().value).toBe(text)
    expect(field().hasAttribute("maxlength")).toBe(false)
    expect(counterOf(field())?.textContent).toBe(counterText(8, 5))

    await tab()
    expect(textOfIds(field(), "aria-describedby")).toContain(tooLong(5))
    expect(field().getAttribute("aria-invalid")).toBe("true")

    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(field().value).toBe(text)
  })

  it("never splits a grapheme: a 5-cluster limit accepts five family emoji", async () => {
    const { field, onSubmit, submit } = mount(kind, { maxLength: 5 })
    const text = "👨‍👩‍👧‍👦".repeat(5)
    await fill(field(), text)
    expect(counterOf(field())?.textContent).toBe(counterText(5, 5))
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({ f: text })
  })

  it("announces crossing the limit once, in a polite live region, and coming back", async () => {
    const { container, field } = mount(kind, { maxLength: 3 })
    await type(field(), "abc")
    expect(announcements(container)).not.toContain(outside)

    await type(field(), "d")
    expect(announcements(container)).toContain(outside)
    const spoken = announcements(container)
    await type(field(), "e")
    expect(announcements(container)).toBe(spoken)

    await type(field(), "{Backspace}{Backspace}")
    expect(announcements(container)).toContain(inside)
    expect(announcements(container)).not.toContain(outside)
  })

  it("has no live announcement without maxLength", async () => {
    const { container, field } = mount(kind)
    await type(field(), "abcdef")
    expect(announcements(container)).not.toContain(outside)
    expect(announcements(container)).not.toContain(inside)
  })
})

describe("AC11: answers", () => {
  it("text submits the trimmed string and omits an empty one", async () => {
    const first = mount("text")
    await type(first.field(), "  hello  ")
    await first.submit()
    expect(first.onSubmit).toHaveBeenCalledWith({ f: "hello" })

    cleanup()
    const second = mount("text")
    await type(second.field(), "x")
    await act(async () => {
      await userEvent.clear(second.field())
    })
    await second.submit()
    expect(second.onSubmit).toHaveBeenCalledWith({})
  })

  it("text is a single-line <input>; textarea is a <textarea>", () => {
    const single = mount("text")
    expect(single.field().tagName).toBe("INPUT")
    cleanup()
    const multi = mount("textarea")
    expect(multi.field().tagName).toBe("TEXTAREA")
  })

  it("textarea keeps line breaks", async () => {
    const { field, onSubmit, submit } = mount("textarea")
    await type(field(), "one{Enter}two{Enter}{Enter}three")
    expect(field().value).toBe("one\ntwo\n\nthree")
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({ f: "one\ntwo\n\nthree" })
  })

  it("textarea counts a line break as one character", async () => {
    const { field } = mount("textarea", { maxLength: 10 })
    await type(field(), "a{Enter}b")
    expect(counterOf(field())?.textContent).toBe(counterText(3, 10))
  })

  it("text with minLength shows too_short on blur and blocks submit", async () => {
    const { field, onSubmit, submit } = mount("text", { minLength: 3 })
    await type(field(), "ab")
    await tab()
    expect(textOfIds(field(), "aria-describedby")).toContain(
      t.issue({ code: "too_short", params: { min: 3 }, path: [] }),
    )
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe("AC23: text accessible name", () => {
  it.each<Kind>(["text", "textarea"])("%s is named by the label text exactly", (kind) => {
    const { field } = mount(kind, { maxLength: 10 })
    expect(textOfIds(field(), "aria-labelledby")).toBe("Comment")
  })
})
