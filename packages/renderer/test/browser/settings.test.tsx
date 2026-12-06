import { idSchema } from "@songnoi/schema"
import { useRef, useState } from "react"
import { act } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  FieldSettings,
  type FieldUIBinding,
  type Locale,
  type MessageOverrides,
} from "../../src/api"
import { createTranslator } from "../../src/core/texts"
import {
  checkboxFieldUI,
  choiceFieldUI,
  dateFieldUI,
  dropdownFieldUI,
  fileFieldUI,
  numberFieldUI,
  ratingFieldUI,
  textareaFieldUI,
  textFieldUI,
} from "../../src/fields"
import { en } from "../../src/messages/en"
import { th } from "../../src/messages/th"
import { click, clear, press, textOfIds, type } from "./dom"
import { cleanup, render } from "./render-helper"

// T026: the Settings panels of the 9 built-ins, only through the public <FieldSettings>
// (AC19, AC20; R14, R17). Texts by key; controls found by accessible name, never by position.
afterEach(cleanup)

type Config = Readonly<Record<string, unknown>>

const t = createTranslator("en")
const name = (key: keyof typeof en): string => en[key]

const options = [
  { id: "a", label: "Alpha" },
  { id: "b", label: "Bravo" },
  { id: "c", label: "Charlie" },
]

/** The host: owns `config`, can pass back a clone of the last emission or a replacement. */
function Host(props: {
  binding: FieldUIBinding
  initial: Config
  onChange: (config: Config) => void
  locale: Locale
  messages?: MessageOverrides
  replacement?: Config
}) {
  const { binding, initial, onChange, locale, messages, replacement } = props
  const [config, setConfig] = useState<Config>(initial)
  const last = useRef<Config>(initial)
  return (
    <div>
      <FieldSettings
        binding={binding}
        config={config}
        locale={locale}
        {...(messages ? { messages } : {})}
        onChange={(next: Config) => {
          last.current = next
          onChange(next)
        }}
      />
      <button
        type="button"
        onClick={() => {
          setConfig(structuredClone(last.current))
        }}
      >
        host clone
      </button>
      <button
        type="button"
        onClick={() => {
          setConfig(replacement ?? {})
        }}
      >
        host replace
      </button>
    </div>
  )
}

function mount(
  binding: FieldUIBinding,
  initial: Config,
  extra: { locale?: Locale; messages?: MessageOverrides; replacement?: Config } = {},
) {
  const onChange = vi.fn<(config: Config) => void>()
  const container = render(
    <Host
      binding={binding}
      initial={initial}
      onChange={onChange}
      locale={extra.locale ?? "en"}
      {...(extra.messages ? { messages: extra.messages } : {})}
      {...(extra.replacement ? { replacement: extra.replacement } : {})}
    />,
  )
  const last = (): Config | undefined => onChange.mock.lastCall?.[0]
  return { container, onChange, last }
}

/** Accessible name: `aria-labelledby`, else `<label>`, else `aria-label`, else own text. */
function nameOf(el: Element): string {
  const ids = textOfIds(el, "aria-labelledby").trim()
  if (ids) return ids
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
    const labels = [...(el.labels ?? [])]
    if (labels.length) return labels.map((l) => l.textContent.trim()).join(" ")
  }
  return el.getAttribute("aria-label") ?? el.textContent.trim()
}

const CONTROLS = "input, select, textarea"

function control(root: ParentNode, label: string): HTMLInputElement {
  const found = [...root.querySelectorAll<HTMLInputElement>(CONTROLS)].find(
    (el) => nameOf(el) === label,
  )
  if (!found) throw new Error(`no control named "${label}"`)
  return found
}

function button(root: ParentNode, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll("button")].find((b) => nameOf(b) === label)
  if (!found) throw new Error(`no button named "${label}"`)
  return found
}

const controlNames = (root: ParentNode): string[] =>
  [...root.querySelectorAll(CONTROLS)].map(nameOf).sort()

const describedBy = (el: Element): string => textOfIds(el, "aria-describedby")

const focus = (el: HTMLElement) =>
  act(async () => {
    el.focus()
    await Promise.resolve()
  })

const rowLabels = (config: Config | undefined): unknown[] => {
  const list = config?.options
  return Array.isArray(list) ? list.map((o: { label?: unknown }) => o.label) : []
}
const rowIds = (config: Config | undefined): unknown[] => {
  const list = config?.options
  return Array.isArray(list) ? list.map((o: { id?: unknown }) => o.id) : []
}

const optionName = (n: number) => t.text("settings.option_name", { n })
const optionConfig = { options, allowOther: false }

describe("T026 / AC19: a panel shows exactly its type's config keys", () => {
  const withOther = {
    options: options.slice(0, 2),
    allowOther: true,
    otherLabel: "Else",
  }
  const optionNames = [
    optionName(1),
    optionName(2),
    name("settings.allow_other"),
    name("settings.other_label"),
  ]
  const cases: { type: string; binding: FieldUIBinding; config: Config; names: string[] }[] = [
    {
      type: "text",
      binding: textFieldUI,
      config: {},
      names: [name("settings.min_length"), name("settings.max_length")],
    },
    {
      type: "textarea",
      binding: textareaFieldUI,
      config: {},
      names: [name("settings.min_length"), name("settings.max_length")],
    },
    {
      type: "number",
      binding: numberFieldUI,
      config: {},
      names: [name("settings.min"), name("settings.max"), name("settings.integer")],
    },
    {
      type: "rating",
      binding: ratingFieldUI,
      config: {},
      names: [name("settings.rating_max"), name("settings.icon_star"), name("settings.icon_heart")],
    },
    { type: "choice", binding: choiceFieldUI, config: withOther, names: optionNames },
    { type: "dropdown", binding: dropdownFieldUI, config: withOther, names: optionNames },
    {
      type: "checkbox",
      binding: checkboxFieldUI,
      config: withOther,
      names: [...optionNames, name("settings.min_selections"), name("settings.max_selections")],
    },
    {
      type: "date",
      binding: dateFieldUI,
      config: {},
      names: [name("settings.include_time")],
    },
    {
      type: "file",
      binding: fileFieldUI,
      config: {},
      names: [
        name("settings.max_files"),
        name("settings.max_size"),
        name("settings.allowed_types"),
      ],
    },
  ]
  it.each(cases)("$type shows its own controls and no others", ({ binding, config, names }) => {
    const { container } = mount(binding, config)
    expect(controlNames(container)).toEqual([...names].sort())
  })

  it("shows the current values: counts, megabytes from bytes, option labels", () => {
    const text = mount(textFieldUI, { minLength: 2, maxLength: 9 })
    expect(control(text.container, name("settings.min_length")).value).toBe("2")
    expect(control(text.container, name("settings.max_length")).value).toBe("9")
    const file = mount(fileFieldUI, { maxFiles: 2, maxSize: 1_500_000 })
    expect(control(file.container, name("settings.max_size")).value).toBe("1.5")
    const choice = mount(choiceFieldUI, optionConfig)
    expect(control(choice.container, optionName(2)).value).toBe("Bravo")
  })
})

describe("T026 / AC19: onChange gets only the core parse output, defaults written in", () => {
  const cases: {
    type: string
    binding: FieldUIBinding
    config: Config
    edit: (root: HTMLElement) => Promise<unknown>
    expected: Config
  }[] = [
    {
      type: "text",
      binding: textFieldUI,
      config: {},
      edit: (root) => type(control(root, name("settings.min_length")), "2"),
      expected: { minLength: 2 },
    },
    {
      type: "textarea",
      binding: textareaFieldUI,
      config: {},
      edit: (root) => type(control(root, name("settings.max_length")), "80"),
      expected: { maxLength: 80 },
    },
    {
      type: "number",
      binding: numberFieldUI,
      config: {},
      edit: (root) => type(control(root, name("settings.min")), "3"),
      expected: { min: 3, integer: false },
    },
    {
      type: "rating",
      binding: ratingFieldUI,
      config: {},
      edit: (root) => click(control(root, name("settings.icon_heart"))),
      expected: { max: 5, icon: "heart" },
    },
    {
      type: "choice",
      binding: choiceFieldUI,
      config: { options: [options[0]] },
      edit: (root) => type(control(root, optionName(1)), "!"),
      expected: { options: [{ id: "a", label: "Alpha!" }], allowOther: false },
    },
    {
      type: "dropdown",
      binding: dropdownFieldUI,
      config: { options: [options[0]] },
      edit: (root) => type(control(root, optionName(1)), "!"),
      expected: { options: [{ id: "a", label: "Alpha!" }], allowOther: false },
    },
    {
      type: "checkbox",
      binding: checkboxFieldUI,
      config: { options: options.slice(0, 2) },
      edit: (root) => type(control(root, name("settings.min_selections")), "1"),
      expected: { options: options.slice(0, 2), allowOther: false, minSelections: 1 },
    },
    {
      type: "date",
      binding: dateFieldUI,
      config: {},
      edit: (root) => click(control(root, name("settings.include_time"))),
      expected: { includeTime: true },
    },
    {
      type: "file",
      binding: fileFieldUI,
      config: {},
      edit: async (root) => {
        await clear(control(root, name("settings.max_files")))
        await type(control(root, name("settings.max_files")), "3")
      },
      expected: { maxFiles: 3 },
    },
  ]
  it.each(cases)("$type emits the parsed config", async ({ binding, config, edit, expected }) => {
    const { container, last } = mount(binding, config)
    await edit(container)
    expect(last()).toStrictEqual(expected)
    expect(last()).toStrictEqual(binding.field.config.parse(last()))
  })

  it("an allowed-types text is split on commas and trimmed; empty omits the key", async () => {
    const { container, last } = mount(fileFieldUI, { maxFiles: 1 })
    const input = control(container, name("settings.allowed_types"))
    await type(input, "image/*, application/pdf")
    expect(last()).toStrictEqual({ maxFiles: 1, allowedTypes: ["image/*", "application/pdf"] })
    await clear(input)
    expect(last()).toStrictEqual({ maxFiles: 1 })
  })

  it("file maxSize entered as 2 MB emits 2000000; 2.3 MB emits 2300000", async () => {
    const { container, last } = mount(fileFieldUI, { maxFiles: 1 })
    const size = control(container, name("settings.max_size"))
    await type(size, "2")
    expect(last()).toStrictEqual({ maxFiles: 1, maxSize: 2_000_000 })
    await clear(size)
    await type(size, "2.3")
    expect(last()).toStrictEqual({ maxFiles: 1, maxSize: 2_300_000 })
  })
})

describe("T026 / AC19: an empty optional numeric control omits its key", () => {
  const cases: {
    type: string
    binding: FieldUIBinding
    config: Config
    control: keyof typeof en
    expected: Config
  }[] = [
    {
      type: "text",
      binding: textFieldUI,
      config: { minLength: 2, maxLength: 9 },
      control: "settings.max_length",
      expected: { minLength: 2 },
    },
    {
      type: "number",
      binding: numberFieldUI,
      config: { min: 1, max: 9, integer: false },
      control: "settings.min",
      expected: { max: 9, integer: false },
    },
    {
      type: "checkbox",
      binding: checkboxFieldUI,
      config: { ...optionConfig, minSelections: 1 },
      control: "settings.min_selections",
      expected: optionConfig,
    },
    {
      type: "file",
      binding: fileFieldUI,
      config: { maxFiles: 1, maxSize: 2_000_000 },
      control: "settings.max_size",
      expected: { maxFiles: 1 },
    },
  ]
  it.each(cases)("$type: clearing it leaves no key", async (c) => {
    const { container, last } = mount(c.binding, c.config)
    await clear(control(container, name(c.control)))
    expect(last()).toStrictEqual(c.expected)
  })
})

describe("T026 / AC19: invalid drafts show the mapped issue and emit nothing", () => {
  it("text: minLength 5 with maxLength 3 shows invalid_range at minLength, emits nothing", async () => {
    const { container, onChange, last } = mount(textFieldUI, {})
    await type(control(container, name("settings.min_length")), "5")
    expect(last()).toStrictEqual({ minLength: 5 })
    const calls = onChange.mock.calls.length
    await type(control(container, name("settings.max_length")), "3")
    expect(onChange.mock.calls.length).toBe(calls)
    const message = t.text("issue.invalid_range", { min: 5, max: 3 })
    expect(describedBy(control(container, name("settings.min_length")))).toContain(message)
    expect(container.textContent).toContain(message)
  })

  it("the issue goes away and a config is emitted once the draft is fixed", async () => {
    const { container, last } = mount(textFieldUI, {})
    await type(control(container, name("settings.min_length")), "5")
    await type(control(container, name("settings.max_length")), "3")
    await clear(control(container, name("settings.max_length")))
    await type(control(container, name("settings.max_length")), "8")
    expect(last()).toStrictEqual({ minLength: 5, maxLength: 8 })
    expect(container.textContent).not.toContain(t.text("issue.invalid_range", { min: 5, max: 3 }))
  })

  it("number: min 5 with max 3 shows invalid_range and emits nothing", async () => {
    const { container, onChange } = mount(numberFieldUI, {})
    await type(control(container, name("settings.min")), "5")
    const calls = onChange.mock.calls.length
    await type(control(container, name("settings.max")), "3")
    expect(onChange.mock.calls.length).toBe(calls)
    expect(container.textContent).toContain(t.text("issue.invalid_range", { min: 5, max: 3 }))
  })

  it("checkbox: minSelections 3 with maxSelections 2 shows invalid_range at minSelections", async () => {
    const { container, onChange } = mount(checkboxFieldUI, optionConfig)
    await type(control(container, name("settings.min_selections")), "3")
    const calls = onChange.mock.calls.length
    await type(control(container, name("settings.max_selections")), "2")
    expect(onChange.mock.calls.length).toBe(calls)
    const message = t.text("issue.invalid_range", { min: 3, max: 2 })
    expect(describedBy(control(container, name("settings.min_selections")))).toContain(message)
  })

  it("choice: allowOther without an otherLabel shows required at otherLabel, emits nothing", async () => {
    const { container, onChange } = mount(choiceFieldUI, optionConfig)
    await click(control(container, name("settings.allow_other")))
    expect(onChange).not.toHaveBeenCalled()
    expect(describedBy(control(container, name("settings.other_label")))).toContain(
      name("issue.required"),
    )
  })
})

describe("T026 / AC19: unparsable numeric text blocks the whole panel until fixed", () => {
  it("shows notANumber at the control, emits nothing for other edits, resumes after the fix", async () => {
    const { container, onChange, last } = mount(textFieldUI, {})
    const min = control(container, name("settings.min_length"))
    await type(min, "abc")
    expect(describedBy(min)).toContain(name("settings.notANumber"))
    expect(onChange).not.toHaveBeenCalled()

    await type(control(container, name("settings.max_length")), "9")
    expect(onChange).not.toHaveBeenCalled()

    await clear(min)
    await type(min, "2")
    await clear(control(container, name("settings.max_length")))
    await type(control(container, name("settings.max_length")), "9")
    expect(last()).toStrictEqual({ minLength: 2, maxLength: 9 })
    expect(describedBy(min)).not.toContain(name("settings.notANumber"))
  })
})

describe("T026 / AC19: draft reset (a new config prop vs a clone of the last emission)", () => {
  it("a clone of the emitted config keeps the draft and its issues", async () => {
    const { container, last } = mount(textFieldUI, {})
    await type(control(container, name("settings.min_length")), "5")
    await type(control(container, name("settings.max_length")), "3")
    expect(last()).toStrictEqual({ minLength: 5 })
    await click(button(container, "host clone"))
    expect(control(container, name("settings.max_length")).value).toBe("3")
    expect(container.textContent).toContain(t.text("issue.invalid_range", { min: 5, max: 3 }))
  })

  it("a config that is not deep-equal to the last emission resets the draft and clears issues", async () => {
    const { container } = mount(textFieldUI, {}, { replacement: { minLength: 7 } })
    await type(control(container, name("settings.min_length")), "5")
    await type(control(container, name("settings.max_length")), "3")
    expect(container.textContent).toContain(t.text("issue.invalid_range", { min: 5, max: 3 }))
    await click(button(container, "host replace"))
    expect(control(container, name("settings.min_length")).value).toBe("7")
    expect(control(container, name("settings.max_length")).value).toBe("")
    expect(container.textContent).not.toContain(t.text("issue.invalid_range", { min: 5, max: 3 }))
  })

  it("a reset also clears local unparsable text", async () => {
    const { container } = mount(textFieldUI, {}, { replacement: { minLength: 7 } })
    await type(control(container, name("settings.min_length")), "abc")
    await click(button(container, "host replace"))
    expect(control(container, name("settings.min_length")).value).toBe("7")
    expect(container.textContent).not.toContain(name("settings.notANumber"))
  })
})

describe.each([
  { type: "choice", binding: choiceFieldUI },
  { type: "dropdown", binding: dropdownFieldUI },
  { type: "checkbox", binding: checkboxFieldUI },
])("T026 / AC20: $type option editor", ({ binding }) => {
  it("renaming one option changes only its label", async () => {
    const { container, last } = mount(binding, optionConfig)
    await type(control(container, optionName(2)), "!")
    expect(rowIds(last())).toEqual(["a", "b", "c"])
    expect(rowLabels(last())).toEqual(["Alpha", "Bravo!", "Charlie"])
  })

  it("keyboard move controls reorder by name; IDs stay with their options; focus stays", async () => {
    const { container, last } = mount(binding, optionConfig)
    const down = t.text("settings.move_down", { label: "Alpha" })
    await focus(button(container, down))
    await press("{Enter}")
    expect(rowIds(last())).toEqual(["b", "a", "c"])
    expect(rowLabels(last())).toEqual(["Bravo", "Alpha", "Charlie"])
    expect(document.activeElement).toBe(button(container, down))

    const up = t.text("settings.move_up", { label: "Charlie" })
    await focus(button(container, up))
    await press(" ")
    expect(rowIds(last())).toEqual(["b", "c", "a"])
    expect(document.activeElement).toBe(button(container, up))
  })

  it("removing an option keeps the other IDs and moves focus to the next row's label", async () => {
    const { container, last } = mount(binding, optionConfig)
    await click(button(container, t.text("settings.remove_option", { label: "Alpha" })))
    expect(rowIds(last())).toEqual(["b", "c"])
    expect(rowLabels(last())).toEqual(["Bravo", "Charlie"])
    expect(document.activeElement).toBe(control(container, optionName(1)))
    expect(control(container, optionName(1)).value).toBe("Bravo")
  })

  it("removing the last row moves focus to Add option; an empty list emits nothing", async () => {
    const { container, onChange } = mount(binding, { options: [options[0]], allowOther: false })
    await click(button(container, t.text("settings.remove_option", { label: "Alpha" })))
    expect(onChange).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(button(container, name("settings.add_option")))
  })

  it("an added option has a new idSchema-valid unique ID, blank is required until typed", async () => {
    const { container, onChange, last } = mount(binding, optionConfig)
    await click(button(container, name("settings.add_option")))
    expect(onChange).not.toHaveBeenCalled()
    expect(describedBy(control(container, optionName(4)))).toContain(name("issue.required"))

    await type(control(container, optionName(4)), "Delta")
    const ids = rowIds(last())
    expect(ids).toHaveLength(4)
    expect(ids.slice(0, 3)).toEqual(["a", "b", "c"])
    const added = ids[3]
    expect(idSchema.safeParse(added).success).toBe(true)
    expect(["a", "b", "c", "other"]).not.toContain(added)
    expect(rowLabels(last())).toEqual(["Alpha", "Bravo", "Charlie", "Delta"])
  })

  it("two added options get different IDs", async () => {
    const { container, last } = mount(binding, { options: [options[0]], allowOther: false })
    await click(button(container, name("settings.add_option")))
    await type(control(container, optionName(2)), "One")
    await click(button(container, name("settings.add_option")))
    await type(control(container, optionName(3)), "Two")
    expect(new Set(rowIds(last())).size).toBe(3)
  })
})

describe("T026 / R15, R17: Settings follow the locale and message overrides", () => {
  it("th: controls and the mapped issue use the Thai texts", async () => {
    const tth = createTranslator("th")
    const { container, last } = mount(textFieldUI, {}, { locale: "th" })
    await type(control(container, th["settings.min_length"]), "5")
    await type(control(container, th["settings.max_length"]), "3")
    expect(last()).toStrictEqual({ minLength: 5 })
    expect(container.textContent).toContain(tth.text("issue.invalid_range", { min: 5, max: 3 }))
    expect(container.querySelector("[lang], [data-songnoi]")).not.toBeNull()
  })

  it("a host override renames exactly the overridden control", () => {
    const { container } = mount(
      textFieldUI,
      {},
      { messages: { en: { "settings.min_length": "Fewest characters" } } },
    )
    expect(controlNames(container)).toEqual(
      ["Fewest characters", name("settings.max_length")].sort(),
    )
  })
})
