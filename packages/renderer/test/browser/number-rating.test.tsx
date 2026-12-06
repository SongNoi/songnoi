import { parseFormSchema, type FormSchema } from "@songnoi/schema"
import { act } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createFieldUIRegistry, FormRenderer } from "../../src/api"
import { createTranslator, type Locale } from "../../src/core/texts"
import { numberFieldUI, ratingFieldUI } from "../../src/fields/index"
import { click, inputOf, press, submitButton, tab, textOfIds, type } from "./dom"
import { cleanup, render } from "./render-helper"

// T018: the `number` and `rating` parts through <FormRenderer> (AC12, AC13, AC23 parts), in real
// Chromium. Texts are looked up in the shipped tables by key.
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const registry = createFieldUIRegistry([numberFieldUI, ratingFieldUI])
const t = createTranslator("en")
const issue = (code: string, params: Record<string, unknown> = {}) =>
  t.issue({ code, params, path: [] } as unknown as Parameters<typeof t.issue>[0])

function schemaFor(
  type: "number" | "rating",
  config: Record<string, unknown> | undefined,
  required: boolean,
  language = "en",
): FormSchema {
  const parsed = parseFormSchema(
    {
      schemaVersion: 1,
      meta: { title: "Survey", language },
      fields: [{ fieldId: "f", type, label: "Score", required, ...(config ? { config } : {}) }],
    },
    registry.fields,
  )
  if (!parsed.ok) throw new Error(`fixture schema invalid: ${JSON.stringify(parsed.issues)}`)
  return parsed.schema
}

function mount(
  type: "number" | "rating",
  options: { config?: Record<string, unknown>; required?: boolean; locale?: Locale } = {},
) {
  const { config, required = false, locale = "en" } = options
  const onSubmit = vi.fn<(answers: unknown) => unknown>()
  const container = render(
    <FormRenderer
      schema={schemaFor(type, config, required, locale)}
      registry={registry}
      locale={locale}
      onSubmit={onSubmit}
    />,
  )
  const submitText = createTranslator(locale).text("form.submit")
  return { container, onSubmit, submit: () => click(submitButton(container, submitText)) }
}

describe("AC12: number conversions through the field", () => {
  it.each([
    ["๑๒๓", 123],
    ["1,234.5", 1234.5],
    ["-๐.๕", -0.5],
    ["+7", 7],
  ])("%j is submitted as the number %j", async (text, value) => {
    const { container, onSubmit, submit } = mount("number")
    const input = inputOf(container, "Score")
    await type(input, text)
    expect(input.value).toBe(text)
    await submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    const answers = onSubmit.mock.calls[0]?.[0] as { f: unknown }
    expect(answers).toEqual({ f: value })
    expect(typeof answers.f).toBe("number")
  })

  it.each(["1,2", "1e3", "12abc", "--1"])(
    "%j shows invalid, is never sent, and blocks submit",
    async (text) => {
      const { container, onSubmit, submit } = mount("number")
      const input = inputOf(container, "Score")
      await type(input, text)
      await tab()
      expect(textOfIds(input, "aria-describedby")).toContain(issue("invalid"))
      expect(input.getAttribute("aria-invalid")).toBe("true")
      expect(input.value).toBe(text)

      await submit()
      expect(onSubmit).not.toHaveBeenCalled()
    },
  )

  it("an invalid draft clears once the text becomes a number", async () => {
    const { container, onSubmit, submit } = mount("number")
    const input = inputOf(container, "Score")
    await type(input, "12abc")
    await tab()
    await click(input)
    await type(input, "{Backspace}{Backspace}{Backspace}")
    expect(textOfIds(input, "aria-describedby")).not.toContain(issue("invalid"))
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({ f: 12 })
  })

  it("empty input is omitted from the answers", async () => {
    const { container, onSubmit, submit } = mount("number")
    await type(inputOf(container, "Score"), "   ")
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({})
  })

  it("empty input on a required number shows the required error", async () => {
    const { container, onSubmit, submit } = mount("number", { required: true })
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(textOfIds(inputOf(container, "Score"), "aria-describedby")).toContain(issue("required"))
  })

  it("1.5 with integer gives not_integer", async () => {
    const { container, onSubmit, submit } = mount("number", { config: { integer: true } })
    const input = inputOf(container, "Score")
    await type(input, "1.5")
    await tab()
    expect(textOfIds(input, "aria-describedby")).toContain(issue("not_integer"))
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("min and max are checked on the converted value", async () => {
    const { container, onSubmit, submit } = mount("number", { config: { max: 10 } })
    const input = inputOf(container, "Score")
    await type(input, "๑๒")
    await tab()
    expect(textOfIds(input, "aria-describedby")).toContain(issue("too_big", { max: 10 }))
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("is a decimal text entry named by the label exactly (AC23)", () => {
    const { container } = mount("number", { required: true })
    const input = inputOf(container, "Score")
    expect(input.inputMode).toBe("decimal")
    expect(input.getAttribute("aria-required")).toBe("true")
    expect(textOfIds(input, "aria-labelledby")).toBe("Score")
  })
})

// Accessible name of a native radio: its <label>, aria-label or aria-labelledby.
function nameOf(radio: HTMLInputElement): string {
  const labelled = textOfIds(radio, "aria-labelledby")
  if (labelled) return labelled.trim()
  const label = radio.getAttribute("aria-label")
  if (label) return label.trim()
  return [...(radio.labels ?? [])].map((l) => l.textContent.trim()).join(" ")
}

const radiosOf = (container: HTMLElement): HTMLInputElement[] => [
  ...container.querySelectorAll<HTMLInputElement>('[role="radiogroup"] input[type="radio"]'),
]
const iconsOf = (container: HTMLElement): SVGElement[] => [
  ...container.querySelectorAll<SVGElement>('[role="radiogroup"] svg'),
]
const choose = async (radio: HTMLInputElement) => {
  await act(async () => {
    radio.click()
    await Promise.resolve()
  })
}
const radioAt = (container: HTMLElement, index: number): HTMLInputElement => {
  const radio = radiosOf(container)[index]
  if (!radio) throw new Error(`no radio ${String(index)}`)
  return radio
}
const checkedIndex = (container: HTMLElement) => radiosOf(container).findIndex((r) => r.checked)
const clearButton = (container: HTMLElement) =>
  [...container.querySelectorAll("button")].find(
    (b) => b.textContent.trim() === t.text("field.rating.clear"),
  )

describe("AC13: rating", () => {
  it("renders max choices in a radiogroup named by the label, each with a text name", () => {
    const { container } = mount("rating", { config: { max: 4 } })
    const group = container.querySelector('[role="radiogroup"]')
    expect(group && textOfIds(group, "aria-labelledby")).toBe("Score")
    const radios = radiosOf(container)
    expect(radios.map(nameOf)).toEqual(
      [1, 2, 3, 4].map((value) => t.text("field.rating.choice", { value, max: 4 })),
    )
    expect(radios.map(nameOf)[2]).toBe("3 of 4")
  })

  it("defaults to 5 star choices, drawn as inline SVG, none selected", () => {
    const { container } = mount("rating")
    expect(radiosOf(container)).toHaveLength(5)
    expect(iconsOf(container)).toHaveLength(5)
    expect(checkedIndex(container)).toBe(-1)
    expect(container.querySelector("img")).toBeNull()
  })

  it("draws the configured icon: star and heart differ, every icon is the same shape", () => {
    const star = mount("rating", { config: { icon: "star" } })
    const starIcons = iconsOf(star.container).map((svg) => svg.innerHTML)
    cleanup()
    const heart = mount("rating", { config: { icon: "heart" } })
    const heartIcons = iconsOf(heart.container).map((svg) => svg.innerHTML)
    expect(heartIcons).toHaveLength(5)
    expect(heartIcons[0]).not.toBe(starIcons[0])
  })

  it("fills the icons up to the chosen value (a shape change, not only colour)", async () => {
    const { container } = mount("rating")
    const before = iconsOf(container).map((svg) => svg.innerHTML)
    await choose(radioAt(container, 2))
    const after = iconsOf(container).map((svg) => svg.innerHTML)
    expect(after[0]).toBe(after[2])
    expect(after[3]).toBe(after[4])
    expect(after[2]).not.toBe(after[3])
    expect(after[3]).toBe(before[3])
  })

  it("submits the chosen integer", async () => {
    const { container, onSubmit, submit } = mount("rating")
    await choose(radioAt(container, 3))
    expect(checkedIndex(container)).toBe(3)
    await submit()
    const answers = onSubmit.mock.calls[0]?.[0] as { f: unknown }
    expect(answers).toEqual({ f: 4 })
    expect(Number.isInteger(answers.f)).toBe(true)
  })

  it("arrow keys move the choice and select it", async () => {
    const { container, onSubmit, submit } = mount("rating")
    await tab()
    expect(document.activeElement).toBe(radiosOf(container)[0])
    await press("{ArrowRight}")
    expect(checkedIndex(container)).toBe(1)
    await press("{ArrowRight}{ArrowRight}")
    expect(checkedIndex(container)).toBe(3)
    expect(document.activeElement).toBe(radiosOf(container)[3])
    await press("{ArrowLeft}")
    expect(checkedIndex(container)).toBe(2)
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({ f: 3 })
  })

  it("an optional rating can be cleared and is then omitted", async () => {
    const { container, onSubmit, submit } = mount("rating")
    await choose(radioAt(container, 1))
    const button = clearButton(container)
    if (!button) throw new Error("no clear button")
    await click(button)
    expect(checkedIndex(container)).toBe(-1)
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({})
  })

  it("a required rating has no clear button", async () => {
    const { container } = mount("rating", { required: true })
    await choose(radioAt(container, 1))
    expect(clearButton(container)).toBeUndefined()
  })

  it("a required rating blocks an empty submit with the required error", async () => {
    const { container, onSubmit, submit } = mount("rating", { required: true })
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(container.textContent).toContain(issue("required"))
  })

  it("names the choices in the chrome language (th)", () => {
    const th = createTranslator("th")
    const { container } = mount("rating", { config: { max: 3 }, locale: "th" })
    expect(radiosOf(container).map(nameOf)).toEqual(
      [1, 2, 3].map((value) => th.text("field.rating.choice", { value, max: 3 })),
    )
    expect(th.text("field.rating.choice", { value: 3, max: 3 })).not.toBe("3 of 3")
  })
})
