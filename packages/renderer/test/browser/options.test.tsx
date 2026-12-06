import { act } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"
import { createFieldUIRegistry, FormRenderer } from "../../src/api"
import { createTranslator } from "../../src/core/texts"
import { en } from "../../src/messages/en"
import { th } from "../../src/messages/th"
import { checkboxFieldUI } from "../../src/fields/checkbox"
import { choiceFieldUI } from "../../src/fields/choice"
import { dropdownFieldUI } from "../../src/fields/dropdown"
import { typedSchema, type TypedField } from "../fixtures/typed-schema"
import { click, errorOf, submitButton, textOfIds, type } from "./dom"
import { cleanup, render } from "./render-helper"

// T020: choice, dropdown and checkbox through <FormRenderer> (AC14; R11, R7). Texts by key.
afterEach(cleanup)

const registry = createFieldUIRegistry([choiceFieldUI, dropdownFieldUI, checkboxFieldUI])
const t = createTranslator("en")
const options = [
  { id: "a", label: "Alpha" },
  { id: "b", label: "Bravo" },
  { id: "c", label: "Charlie" },
]

function mount(
  field: Omit<TypedField, "fieldId" | "label"> & { label?: string },
  locale?: "en" | "th",
  language?: string,
) {
  const onSubmit = vi.fn<(answers: Record<string, unknown>) => unknown>()
  const schema = typedSchema(registry, [{ fieldId: "q", label: "Pick", ...field }], language)
  const container = render(
    <FormRenderer
      schema={schema}
      registry={registry}
      onSubmit={onSubmit}
      {...(locale ? { locale } : {})}
    />,
  )
  const submit = () => click(submitButton(container, (locale === "th" ? th : en)["form.submit"]))
  return { container, onSubmit, submit }
}

/** Accessible name of a control: `aria-labelledby`, else its `<label>`, else `aria-label`. */
function nameOf(el: Element): string {
  const ids = textOfIds(el, "aria-labelledby").trim()
  if (ids) return ids
  const labels = (el as HTMLInputElement).labels
  if (labels?.length) return [...labels].map((l) => l.textContent.trim()).join(" ")
  return el.getAttribute("aria-label") ?? ""
}
const radios = (root: ParentNode) => [
  ...root.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
]
const boxes = (root: ParentNode) => [
  ...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
]
const textEntries = (root: ParentNode) => [
  ...root.querySelectorAll<HTMLInputElement>('input[type="text"]'),
]
const named = (list: HTMLInputElement[], name: string) => {
  const found = list.find((el) => nameOf(el) === name)
  if (!found) throw new Error(`no control named "${name}"`)
  return found
}
const checked = (list: HTMLInputElement[]) => list.filter((el) => el.checked).map(nameOf)
const clearButton = (root: ParentNode, text: string = en["field.choice.clear"]) =>
  [...root.querySelectorAll("button")].find((b) => b.textContent.trim() === text)

describe("AC14: choice (one option, radios in config order)", () => {
  it("shows every option in config order in a radiogroup named by the label", () => {
    const { container } = mount({ type: "choice", config: { options } })
    const group = container.querySelector('[role="radiogroup"]')
    expect(group && textOfIds(group, "aria-labelledby")).toBe("Pick")
    expect(radios(container).map(nameOf)).toEqual(["Alpha", "Bravo", "Charlie"])
    expect(checked(radios(container))).toEqual([])
  })

  it("allows one selection and submits { optionIds: [id] }", async () => {
    const { container, onSubmit, submit } = mount({ type: "choice", config: { options } })
    await click(named(radios(container), "Bravo"))
    await click(named(radios(container), "Charlie"))
    expect(checked(radios(container))).toEqual(["Charlie"])
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({ q: { optionIds: ["c"] } })
  })

  it("an optional choice can be cleared and then submits without the key", async () => {
    const { container, onSubmit, submit } = mount({ type: "choice", config: { options } })
    await click(named(radios(container), "Alpha"))
    const clear = clearButton(container)
    expect(clear).toBeDefined()
    if (!clear) throw new Error("no clear button")
    await click(clear)
    expect(checked(radios(container))).toEqual([])
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({})
  })

  it("a required choice left empty shows the required message and does not submit", async () => {
    const { container, onSubmit, submit } = mount({
      type: "choice",
      required: true,
      config: { options },
    })
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(errorOf(radios(container)[0] as Element)).toBe(
      t.issue({ code: "required", params: {}, path: [] }),
    )
  })

  it("shows Thai option labels and the Thai clear text in a th form", async () => {
    const thai = [
      { id: "a", label: "ใช่" },
      { id: "b", label: "ไม่ใช่" },
    ]
    const { container } = mount(
      { type: "choice", label: "เลือก", config: { options: thai } },
      "th",
      "th",
    )
    expect(radios(container).map(nameOf)).toEqual(["ใช่", "ไม่ใช่"])
    await click(named(radios(container), "ไม่ใช่"))
    expect(clearButton(container, th["field.choice.clear"])).toBeDefined()
  })
})

describe("AC14: dropdown (native select, empty entry first)", () => {
  const select = (root: ParentNode) => {
    const found = root.querySelector("select")
    if (!found) throw new Error("no select")
    return found
  }
  const pick = (el: HTMLSelectElement, value: string) =>
    act(async () => {
      await userEvent.selectOptions(el, value)
    })

  it("lists the empty Select entry then the options in config order, named by the label", () => {
    const { container } = mount({ type: "dropdown", config: { options } })
    expect(textOfIds(select(container), "aria-labelledby")).toBe("Pick")
    expect([...select(container).options].map((o) => o.textContent.trim())).toEqual([
      en["field.select.placeholder"],
      "Alpha",
      "Bravo",
      "Charlie",
    ])
    expect(select(container).value).toBe("")
  })

  it("submits { optionIds: [id] } for the chosen option, and nothing when left on the empty entry", async () => {
    const first = mount({ type: "dropdown", config: { options } })
    await pick(select(first.container), "b")
    await first.submit()
    expect(first.onSubmit).toHaveBeenCalledWith({ q: { optionIds: ["b"] } })
    cleanup()

    const second = mount({ type: "dropdown", config: { options } })
    await second.submit()
    expect(second.onSubmit).toHaveBeenCalledWith({})
  })

  it("selecting Other reveals the labelled entry, last in the list", async () => {
    const { container, onSubmit, submit } = mount({
      type: "dropdown",
      config: { options, allowOther: true, otherLabel: "Something else" },
    })
    const labels = [...select(container).options].map((o) => o.textContent.trim())
    expect(labels.at(-1)).toBe("Something else")
    expect(textEntries(container)).toHaveLength(0)
    await pick(select(container), "other")
    await type(named(textEntries(container), "Something else"), "Delta")
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({ q: { optionIds: ["other"], other: "Delta" } })
  })
})

describe("AC14: checkbox (several options, Other, limits)", () => {
  it("shows checkboxes in config order in a group named by the label and submits the selection", async () => {
    const { container, onSubmit, submit } = mount({ type: "checkbox", config: { options } })
    const group = container.querySelector('[role="group"]')
    expect(group && textOfIds(group, "aria-labelledby")).toBe("Pick")
    expect(boxes(container).map(nameOf)).toEqual(["Alpha", "Bravo", "Charlie"])
    await click(named(boxes(container), "Alpha"))
    await click(named(boxes(container), "Charlie"))
    expect(checked(boxes(container))).toEqual(["Alpha", "Charlie"])
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({ q: { optionIds: ["a", "c"] } })
  })

  it("an untouched optional checkbox submits without the key", async () => {
    const { onSubmit, submit } = mount({ type: "checkbox", config: { options } })
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({})
  })

  it.each([
    [
      { minSelections: 2, maxSelections: 4 },
      en["field.checkbox.hint_range"].replace("{min}", "2").replace("{max}", "4"),
    ],
    [{ minSelections: 2 }, en["field.checkbox.hint_min"].replace("{min}", "2")],
    [{ maxSelections: 3 }, en["field.checkbox.hint_max"].replace("{max}", "3")],
  ])("shows the limits hint %j tied to the group", (limits, hint) => {
    const { container } = mount({ type: "checkbox", config: { options, ...limits } })
    const group = container.querySelector('[role="group"]')
    expect(group && textOfIds(group, "aria-describedby")).toContain(hint)
  })

  it("shows no limits hint without limits", () => {
    const { container } = mount({ type: "checkbox", config: { options } })
    const group = container.querySelector('[role="group"]')
    expect(group && textOfIds(group, "aria-describedby")).not.toMatch(/Select (at least|up to|\d)/)
  })

  it("does not block selection beyond the limits and shows too_few and too_many on submit", async () => {
    const few = mount({ type: "checkbox", config: { options, minSelections: 2 } })
    await click(named(boxes(few.container), "Alpha"))
    await few.submit()
    expect(few.onSubmit).not.toHaveBeenCalled()
    expect(errorOf(boxes(few.container)[0] as Element)).toBe(
      t.issue({ code: "too_few", params: { min: 2 }, path: [] }),
    )
    cleanup()

    const many = mount({ type: "checkbox", config: { options, maxSelections: 2 } })
    for (const name of ["Alpha", "Bravo", "Charlie"])
      await click(named(boxes(many.container), name))
    expect(checked(boxes(many.container))).toEqual(["Alpha", "Bravo", "Charlie"])
    await many.submit()
    expect(many.onSubmit).not.toHaveBeenCalled()
    expect(errorOf(boxes(many.container)[0] as Element)).toBe(
      t.issue({ code: "too_many", params: { max: 2 }, path: [] }),
    )
  })
})

describe("AC14: Other (R11)", () => {
  const other = { options, allowOther: true, otherLabel: "Something else" }

  it("adds Other as the last option and reveals a labelled entry only while it is selected", async () => {
    const { container } = mount({ type: "choice", config: other })
    expect(radios(container).map(nameOf)).toEqual(["Alpha", "Bravo", "Charlie", "Something else"])
    expect(textEntries(container)).toHaveLength(0)
    await click(named(radios(container), "Something else"))
    expect(named(textEntries(container), "Something else")).toBeDefined()
    await click(named(radios(container), "Alpha"))
    expect(textEntries(container)).toHaveLength(0)
  })

  it("a blank Other text shows other_text_required, tied to the entry, and blocks submit", async () => {
    const { container, onSubmit, submit } = mount({ type: "choice", config: other })
    await click(named(radios(container), "Something else"))
    await submit()
    const entry = named(textEntries(container), "Something else")
    const message = t.issue({ code: "other_text_required", params: {}, path: [] })
    expect(onSubmit).not.toHaveBeenCalled()
    expect(errorOf(entry)).toBe(message)
    expect(textOfIds(entry, "aria-describedby")).toContain(message)
  })

  it("submits { optionIds: [other], other: text } for a filled Other", async () => {
    const { container, onSubmit, submit } = mount({ type: "choice", config: other })
    await click(named(radios(container), "Something else"))
    await type(named(textEntries(container), "Something else"), "Echo")
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({ q: { optionIds: ["other"], other: "Echo" } })
  })

  it("deselecting Other drops its text from the answer and from the entry on re-select", async () => {
    const { container, onSubmit, submit } = mount({ type: "checkbox", config: other })
    await click(named(boxes(container), "Alpha"))
    await click(named(boxes(container), "Something else"))
    await type(named(textEntries(container), "Something else"), "Foxtrot")
    await click(named(boxes(container), "Something else"))
    expect(textEntries(container)).toHaveLength(0)
    await submit()
    const answer = onSubmit.mock.calls[0]?.[0]?.q as Record<string, unknown>
    expect(answer).toEqual({ optionIds: ["a"] })
    expect("other" in answer).toBe(false)

    await click(named(boxes(container), "Something else"))
    expect(named(textEntries(container), "Something else").value).toBe("")
  })
})
