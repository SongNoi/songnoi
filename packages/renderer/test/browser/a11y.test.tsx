import { act } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"
import {
  createFieldUIRegistry,
  FieldSettings,
  FormRenderer,
  type FieldUIBinding,
  type Locale,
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
import { typedSchema } from "../fixtures/typed-schema"
import {
  accessibleDescription,
  accessibleName,
  click,
  danglingIds,
  submitButton,
  type as typeText,
} from "./dom"
import { cleanup, render } from "./render-helper"

// T030 / AC23 (R17): the accessible name, description, required and invalid states of every
// built-in `Render` (through <FormRenderer>) and `Settings` panel (through <FieldSettings>), in
// `en` and `th`. Names and descriptions are computed from the DOM (`dom.ts`), texts by key.
afterEach(cleanup)

const registry = createFieldUIRegistry([
  textFieldUI,
  textareaFieldUI,
  numberFieldUI,
  ratingFieldUI,
  choiceFieldUI,
  dropdownFieldUI,
  checkboxFieldUI,
  dateFieldUI,
  fileFieldUI,
])

interface Loc {
  locale: Locale
  /** Form content is shown as written; each locale's form is written in its own language. */
  label: string
  help: string
  other: string
  options: { id: string; label: string }[]
}
const LOCALES: Loc[] = [
  {
    locale: "en",
    label: "Full name",
    help: "Use your legal name",
    other: "Something else",
    options: [
      { id: "a", label: "Alpha" },
      { id: "b", label: "Bravo" },
      { id: "c", label: "Charlie" },
    ],
  },
  {
    locale: "th",
    label: "ชื่อ-นามสกุล",
    help: "ใช้ชื่อตามบัตรประชาชน",
    other: "อื่น ๆ โปรดระบุ",
    options: [
      { id: "a", label: "ตัวเลือกแรก" },
      { id: "b", label: "ตัวเลือกสอง" },
      { id: "c", label: "ตัวเลือกสาม" },
    ],
  },
]
const chrome = (locale: Locale) => (locale === "th" ? th : en)

type Tr = ReturnType<typeof createTranslator>
/** Alternatives: the state counts as exposed when every element of any one alternative has it. */
type Alt = Element[][]

interface Case {
  type: string
  config: (loc: Loc) => Record<string, unknown>
  /** Elements named by the label text exactly. */
  named: (root: ParentNode) => Element[]
  /** Elements whose description must hold the help, the hints and the error. */
  described: (root: ParentNode) => Element[]
  required: (root: ParentNode) => Alt
  /** Roles that cannot carry `aria-required` (ARIA 1.2): required state is in the description. */
  requiredViaDescription?: true
  /** Empty when the role cannot carry `aria-invalid` (the error is then in the description). */
  invalid: (root: ParentNode) => Alt
  /** Hint and counter texts that belong to the field's description. */
  hints: (tr: Tr, loc: Loc) => string[]
  /** Inner controls, each named by its own visible text. */
  inner: (root: ParentNode, tr: Tr, loc: Loc) => { el: Element; name: string; hint?: string }[]
}

const all = (root: ParentNode, selector: string) => [...root.querySelectorAll(selector)]
const one = (root: ParentNode, selector: string): Element[] => all(root, selector).slice(0, 1)
const same = (els: Element[]): Alt => [els]
const FILE_GROUP = '[role="group"], fieldset'
const none = (): { el: Element; name: string }[] => []

const CASES: Case[] = [
  {
    type: "text",
    config: () => ({ maxLength: 20 }),
    named: (r) => one(r, 'input[type="text"]'),
    described: (r) => one(r, 'input[type="text"]'),
    required: (r) => same(one(r, 'input[type="text"]')),
    invalid: (r) => same(one(r, 'input[type="text"]')),
    hints: (tr) => [tr.text("field.counter", { count: 0, max: 20 })],
    inner: none,
  },
  {
    type: "textarea",
    config: () => ({ maxLength: 20 }),
    named: (r) => one(r, "textarea"),
    described: (r) => one(r, "textarea"),
    required: (r) => same(one(r, "textarea")),
    invalid: (r) => same(one(r, "textarea")),
    hints: (tr) => [tr.text("field.counter", { count: 0, max: 20 })],
    inner: none,
  },
  {
    type: "number",
    config: () => ({}),
    named: (r) => one(r, 'input[type="text"]'),
    described: (r) => one(r, 'input[type="text"]'),
    required: (r) => same(one(r, 'input[type="text"]')),
    invalid: (r) => same(one(r, 'input[type="text"]')),
    hints: () => [],
    inner: none,
  },
  {
    type: "rating",
    config: () => ({ max: 3 }),
    named: (r) => one(r, '[role="radiogroup"]'),
    described: (r) => one(r, '[role="radiogroup"]'),
    required: (r) => same(one(r, '[role="radiogroup"]')),
    invalid: (r) => same(one(r, '[role="radiogroup"]')),
    hints: () => [],
    inner: (r, tr) =>
      all(r, 'input[type="radio"]').map((el, i) => ({
        el,
        name: tr.text("field.rating.choice", { value: i + 1, max: 3 }),
      })),
  },
  {
    type: "choice",
    config: (loc) => ({ options: loc.options }),
    named: (r) => one(r, '[role="radiogroup"]'),
    described: (r) => one(r, '[role="radiogroup"]'),
    required: (r) => same(one(r, '[role="radiogroup"]')),
    invalid: (r) => same(one(r, '[role="radiogroup"]')),
    hints: () => [],
    inner: (r, _tr, loc) =>
      all(r, 'input[type="radio"]').map((el, i) => ({ el, name: loc.options[i]?.label ?? "?" })),
  },
  {
    type: "dropdown",
    config: (loc) => ({ options: loc.options }),
    named: (r) => one(r, "select"),
    described: (r) => one(r, "select"),
    required: (r) => same(one(r, "select")),
    invalid: (r) => same(one(r, "select")),
    hints: () => [],
    inner: none,
  },
  {
    type: "checkbox",
    config: (loc) => ({ options: loc.options, minSelections: 2, maxSelections: 3 }),
    named: (r) => one(r, '[role="group"]'),
    described: (r) => one(r, '[role="group"]'),
    required: (r) => same(one(r, '[role="group"]')),
    requiredViaDescription: true,
    invalid: (r) => same(one(r, '[role="group"]')),
    hints: (tr) => [tr.text("field.checkbox.hint_range", { min: 2, max: 3 })],
    inner: (r, _tr, loc) =>
      all(r, 'input[type="checkbox"]').map((el, i) => ({
        el,
        name: loc.options[i]?.label ?? "?",
      })),
  },
  {
    type: "date",
    config: () => ({ includeTime: true }),
    named: (r) => one(r, '[role="group"]'),
    described: (r) => one(r, '[role="group"]'),
    required: (r) => same(all(r, 'input[type="text"]')),
    invalid: (r) => same(all(r, 'input[type="text"]')),
    hints: (tr, loc) => [
      tr.text(loc.locale === "th" ? "field.date.hint_be" : "field.date.hint"),
      tr.text("field.time.hint"),
    ],
    inner: (r, tr, loc) => {
      const parts = all(r, 'input[type="text"]')
      const names = [
        tr.text("field.date.day"),
        tr.text("field.date.month"),
        tr.text(loc.locale === "th" ? "field.date.year_be" : "field.date.year"),
        tr.text("field.time.hour"),
        tr.text("field.time.minute"),
      ]
      return parts.map((el, i) => ({
        el,
        name: `${loc.label} ${names[i] ?? "?"}`,
        hint: tr.text(
          i < 3
            ? loc.locale === "th"
              ? "field.date.hint_be"
              : "field.date.hint"
            : "field.time.hint",
        ),
      }))
    },
  },
  {
    type: "file",
    config: () => ({}),
    named: (r) => one(r, FILE_GROUP),
    described: (r) => one(r, FILE_GROUP),
    required: (r) => same(one(r, FILE_GROUP)),
    requiredViaDescription: true,
    invalid: (r) => same(one(r, FILE_GROUP)),
    hints: () => [],
    inner: (r, tr) =>
      all(r, `:is(${FILE_GROUP}) button`)
        .slice(0, 1)
        .map((el) => ({ el, name: tr.text("field.file.choose", { n: 1 }) })),
  },
]

function mount(c: Case, loc: Loc, opts: { required: boolean }) {
  const schema = typedSchema(
    registry,
    [
      {
        fieldId: "q",
        type: c.type,
        label: loc.label,
        help: loc.help,
        ...(opts.required ? { required: true } : {}),
        config: c.config(loc),
      },
    ],
    loc.locale,
  )
  const container = render(
    <FormRenderer
      schema={schema}
      registry={registry}
      locale={loc.locale}
      upload={() => Promise.resolve("file-1")}
      onSubmit={() => undefined}
    />,
  )
  return { container, tr: createTranslator(loc.locale) }
}

const attr = (el: Element, name: string) => el.getAttribute(name)
const exposed = (alts: Alt, name: string) =>
  alts.some((els) => els.length > 0 && els.every((el) => attr(el, name) === "true"))

describe.each(CASES)("AC23: $type Render (through <FormRenderer>)", (c) => {
  describe.each(LOCALES)("$locale", (loc) => {
    it("is named by the label text exactly, with no required marker", () => {
      const { container } = mount(c, loc, { required: true })
      const named = c.named(container)
      expect(named.length).toBeGreaterThan(0)
      expect(named.map(accessibleName)).toEqual(named.map(() => loc.label))
    })

    it("names every inner control by its own visible text", () => {
      const { container, tr } = mount(c, loc, { required: false })
      const inner = c.inner(container, tr, loc)
      if (c.type === "rating") expect(inner).toHaveLength(3)
      if (c.type === "date") expect(inner).toHaveLength(5)
      expect(inner.map(({ el }) => accessibleName(el))).toEqual(inner.map(({ name }) => name))
    })

    it("ties the help and the hints to the field and leaves no dangling id", () => {
      const { container, tr } = mount(c, loc, { required: false })
      for (const el of c.described(container)) {
        const description = accessibleDescription(el)
        expect(description).toContain(loc.help)
        for (const hint of c.hints(tr, loc)) expect(description).toContain(hint)
      }
      for (const { el, hint } of c.inner(container, tr, loc)) {
        if (hint) expect(accessibleDescription(el)).toContain(hint)
      }
      expect(danglingIds(container)).toEqual([])
    })

    it("exposes required through aria-required or required, and optional does not", () => {
      const marker = chrome(loc.locale)["form.required"]
      const required = mount(c, loc, { required: true })
      const els = c.required(required.container)
      if (c.requiredViaDescription) {
        // AC23: role=group takes no aria-required; "required" is in the accessible description.
        for (const el of els.flat()) {
          expect(attr(el, "aria-required")).toBeNull()
          expect(accessibleDescription(el)).toContain(marker)
          // T041: the referenced text is hidden, so browse mode does not read "required" a second time.
          const ids = (attr(el, "aria-describedby") ?? "").split(/\s+/).filter(Boolean)
          const sources = ids
            .map((id) => document.getElementById(id))
            .filter((ref) => ref?.textContent.includes(marker))
          expect(sources.length).toBeGreaterThan(0)
          for (const ref of sources) expect(getComputedStyle(ref as Element).display).toBe("none")
        }
        expect(els.flat().length).toBeGreaterThan(0)
        expect(danglingIds(required.container)).toEqual([])
      } else {
        expect(
          els.some(
            (alt) =>
              alt.length > 0 &&
              alt.every((el) => attr(el, "aria-required") === "true" || el.matches(":required")),
          ),
        ).toBe(true)
      }
      cleanup()
      const optional = mount(c, loc, { required: false })
      for (const el of c.required(optional.container).flat()) {
        expect(attr(el, "aria-required")).not.toBe("true")
        expect(el.matches(":required")).toBe(false)
        expect(accessibleDescription(el)).not.toContain(marker)
      }
    })

    it("exposes the error through aria-invalid and the description after a failed submit", async () => {
      const { container, tr } = mount(c, loc, { required: true })
      await click(submitButton(container, chrome(loc.locale)["form.submit"]))
      const error = tr.text("issue.required")
      for (const el of c.described(container)) {
        const description = accessibleDescription(el)
        expect(description).toContain(error)
        expect(description).toContain(loc.help)
        for (const hint of c.hints(tr, loc)) expect(description).toContain(hint)
      }
      for (const { el } of c.inner(container, tr, loc)) {
        if (c.type === "date") expect(accessibleDescription(el)).toContain(error)
      }
      const invalid = c.invalid(container)
      if (invalid.length > 0) expect(exposed(invalid, "aria-invalid")).toBe(true)
      expect(danglingIds(container)).toEqual([])
    })

    it("does not mark a valid, untouched field invalid", () => {
      const { container } = mount(c, loc, { required: true })
      for (const el of c.invalid(container).flat())
        expect(attr(el, "aria-invalid")).not.toBe("true")
    })
  })
})

describe.each(["choice", "checkbox", "dropdown"] as const)(
  "AC23: $0 'Other' input is named by otherLabel",
  (type) => {
    describe.each(LOCALES)("$locale", (loc) => {
      const c = CASES.find((x) => x.type === type)
      if (!c) throw new Error(`no case ${type}`)
      const withOther = {
        ...c,
        config: () => ({ options: loc.options, allowOther: true, otherLabel: loc.other }),
      }

      async function chooseOther(container: HTMLElement) {
        if (type === "dropdown") {
          const select = container.querySelector("select")
          if (!select) throw new Error("no select")
          await act(async () => {
            await userEvent.selectOptions(select, "other")
          })
        } else {
          const pick = all(
            container,
            `input[type="${type === "choice" ? "radio" : "checkbox"}"]`,
          ).at(-1)
          if (!pick) throw new Error("no Other option")
          await click(pick)
        }
        const entry = all(container, 'input[type="text"]')[0]
        if (!entry) throw new Error("no Other input")
        return entry
      }

      it("names the revealed input by otherLabel and the option by otherLabel", async () => {
        const { container } = mount(withOther, loc, { required: false })
        const entry = await chooseOther(container)
        expect(accessibleName(entry)).toBe(loc.other)
        const names =
          type === "dropdown"
            ? all(container, "option").map((o) => o.textContent.trim())
            : all(container, "label").map((l) => accessibleName(l.querySelector("input") ?? l))
        expect(names.at(-1)).toBe(loc.other)
      })

      it("ties the field help and, when empty, the error and aria-invalid to the input", async () => {
        const { container, tr } = mount(withOther, loc, { required: true })
        const entry = await chooseOther(container)
        expect(accessibleDescription(entry)).toContain(loc.help)
        await click(submitButton(container, chrome(loc.locale)["form.submit"]))
        expect(accessibleDescription(entry)).toContain(tr.text("issue.other_text_required"))
        expect(attr(entry, "aria-invalid")).toBe("true")
      })
    })
  },
)

// --- Settings panels --------------------------------------------------------------------------

type Config = Readonly<Record<string, unknown>>
const FOCUSABLE = "input, select, textarea, button"

interface SettingsCase {
  type: string
  binding: FieldUIBinding
  config: (loc: Loc) => Config
  /** Expected names of every control, in message keys or literal strings. */
  names: (tr: Tr, loc: Loc) => string[]
  /** Numeric controls (by label key): unparsable text must expose aria-invalid + the error. */
  numeric: (keyof typeof en)[]
}

const optionNames = (tr: Tr, loc: Loc, extra: string[] = []): string[] => [
  ...loc.options
    .slice(0, 2)
    .flatMap((o, i) => [
      tr.text("settings.option_name", { n: i + 1 }),
      tr.text("settings.move_up", { label: o.label }),
      tr.text("settings.move_down", { label: o.label }),
      tr.text("settings.remove_option", { label: o.label }),
    ]),
  tr.text("settings.add_option"),
  tr.text("settings.allow_other"),
  tr.text("settings.other_label"),
  ...extra,
]
const optionConfig = (loc: Loc): Config => ({ options: loc.options.slice(0, 2), allowOther: false })

const SETTINGS: SettingsCase[] = [
  {
    type: "text",
    binding: textFieldUI,
    config: () => ({}),
    names: (tr) => [tr.text("settings.min_length"), tr.text("settings.max_length")],
    numeric: ["settings.min_length", "settings.max_length"],
  },
  {
    type: "textarea",
    binding: textareaFieldUI,
    config: () => ({}),
    names: (tr) => [tr.text("settings.min_length"), tr.text("settings.max_length")],
    numeric: ["settings.min_length", "settings.max_length"],
  },
  {
    type: "number",
    binding: numberFieldUI,
    config: () => ({}),
    names: (tr) => [tr.text("settings.min"), tr.text("settings.max"), tr.text("settings.integer")],
    numeric: ["settings.min", "settings.max"],
  },
  {
    type: "rating",
    binding: ratingFieldUI,
    config: () => ({ max: 5, icon: "star" }),
    names: (tr) => [
      tr.text("settings.rating_max"),
      tr.text("settings.icon_star"),
      tr.text("settings.icon_heart"),
    ],
    numeric: ["settings.rating_max"],
  },
  {
    type: "choice",
    binding: choiceFieldUI,
    config: optionConfig,
    names: optionNames,
    numeric: [],
  },
  {
    type: "dropdown",
    binding: dropdownFieldUI,
    config: optionConfig,
    names: optionNames,
    numeric: [],
  },
  {
    type: "checkbox",
    binding: checkboxFieldUI,
    config: optionConfig,
    names: (tr, loc) =>
      optionNames(tr, loc, [
        tr.text("settings.min_selections"),
        tr.text("settings.max_selections"),
      ]),
    numeric: ["settings.min_selections", "settings.max_selections"],
  },
  {
    type: "date",
    binding: dateFieldUI,
    config: () => ({}),
    names: (tr) => [tr.text("settings.include_time")],
    numeric: [],
  },
  {
    type: "file",
    binding: fileFieldUI,
    config: () => ({}),
    names: (tr) => [
      tr.text("settings.max_files"),
      tr.text("settings.max_size"),
      tr.text("settings.allowed_types"),
    ],
    numeric: ["settings.max_files", "settings.max_size"],
  },
]

function mountSettings(c: SettingsCase, loc: Loc) {
  const container = render(
    <FieldSettings
      binding={c.binding}
      config={c.config(loc)}
      locale={loc.locale}
      onChange={() => undefined}
    />,
  )
  return { container, tr: createTranslator(loc.locale) }
}

describe.each(SETTINGS)("AC23: $type Settings (through <FieldSettings>)", (c) => {
  describe.each(LOCALES)("$locale", (loc) => {
    it("names every control by its own visible text and no control is unnamed", () => {
      const { container, tr } = mountSettings(c, loc)
      const names = all(container, FOCUSABLE).map(accessibleName)
      expect(names.every((name) => name !== "")).toBe(true)
      expect([...names].sort()).toEqual([...c.names(tr, loc)].sort())
    })

    it("exposes the error text and aria-invalid on a numeric control given unparsable text", async () => {
      const { container, tr } = mountSettings(c, loc)
      for (const key of c.numeric) {
        const label = chrome(loc.locale)[key]
        const input = all(container, "input").find((el) => accessibleName(el) === label)
        if (!input) throw new Error(`no control named "${label}"`)
        await typeText(input, "abc")
        expect(attr(input, "aria-invalid")).toBe("true")
        expect(accessibleDescription(input)).toContain(tr.text("settings.notANumber"))
      }
      expect(danglingIds(container)).toEqual([])
    })
  })
})

function settingsCase(type: string): SettingsCase {
  const found = SETTINGS.find((s) => s.type === type)
  if (!found) throw new Error(`no settings case ${type}`)
  return found
}

function firstOf(root: ParentNode, selector: string): Element {
  const found = root.querySelector(selector)
  if (!found) throw new Error(`no ${selector}`)
  return found
}

describe.each(LOCALES)("AC23: Settings groups and hints in $locale", (loc) => {
  it("names the option list group and the rating icon radios' group", () => {
    const tr = createTranslator(loc.locale)
    const options = mountSettings(settingsCase("choice"), loc)
    expect(accessibleName(firstOf(options.container, '[role="group"]'))).toBe(
      tr.text("settings.options"),
    )
    cleanup()
    const rating = mountSettings(settingsCase("rating"), loc)
    expect(accessibleName(firstOf(rating.container, "fieldset"))).toBe(
      tr.text("settings.rating_icon"),
    )
  })

  it("puts the allowed-types hint in the description of its control", () => {
    const tr = createTranslator(loc.locale)
    const { container } = mountSettings(settingsCase("file"), loc)
    const input = all(container, "input").find(
      (el) => accessibleName(el) === tr.text("settings.allowed_types"),
    )
    expect(input && accessibleDescription(input)).toContain(tr.text("settings.allowed_types_hint"))
  })
})
