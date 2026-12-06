import { describe, expect, it } from "vitest"
import * as api from "../../src/index"
import type {
  ChartProps,
  FieldUIBinding,
  FieldUIRegistry,
  FieldSettingsProps,
  FormRendererProps,
  Locale,
  MessageKey,
  MessageOverrides,
  RenderProps,
  RendererMessages,
  SettingsDraft,
  SettingsProps,
  Translator,
} from "../../src/api"

// Pins the exact runtime export list (R6, R15). Extend it when a task adds a runtime export.
const RUNTIME_EXPORTS: string[] = [
  "FieldSettings",
  "FormRenderer",
  "builtInFieldUIs",
  "checkboxFieldUI",
  "choiceFieldUI",
  "createFieldUIRegistry",
  "dateFieldUI",
  "defineFieldUI",
  "dropdownFieldUI",
  "fileFieldUI",
  "numberFieldUI",
  "ratingFieldUI",
  "textFieldUI",
  "textareaFieldUI",
]

describe("public API", () => {
  it("exports exactly the documented runtime names", () => {
    expect(Object.keys(api).sort()).toEqual([...RUNTIME_EXPORTS].sort())
  })

  it("exports the text types (compile-time check)", () => {
    const locale: Locale = "th"
    const key: MessageKey = "form.submit"
    const messages: Pick<RendererMessages, "form.submit"> = { "form.submit": "x" }
    const overrides: MessageOverrides = { [locale]: { [key]: messages["form.submit"] } }
    const t: Pick<Translator, "text"> = { text: () => "" }
    expect(Object.keys(overrides)).toEqual(["th"])
    expect(t.text(key)).toBe("")
  })

  it("exports the binding types (compile-time check)", () => {
    interface Sample {
      max: number
    }
    const names: [
      FieldUIBinding | undefined,
      FieldUIRegistry | undefined,
      RenderProps<Sample, number> | undefined,
      SettingsProps<Sample> | undefined,
      SettingsDraft<Sample> | undefined,
      ChartProps<Sample> | undefined,
      FieldSettingsProps | undefined,
      FormRendererProps | undefined,
    ] = [undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined]
    expect(names).toHaveLength(8)
  })
})
