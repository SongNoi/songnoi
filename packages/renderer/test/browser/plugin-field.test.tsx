import { validateResponse } from "@songnoi/schema"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createFieldUIRegistry, FormRenderer } from "../../src/api"
import { createTranslator } from "../../src/core/texts"
import { en } from "../../src/messages/en"
import { noteUI, plainUI } from "../fixtures/plugin-field"
import { schemaOf } from "../fixtures/schemas"
import { click, errorOf, inputOf, submitButton, type } from "./dom"
import { cleanup, render } from "./render-helper"

// T010, AC2 (render and submit part): a plugin field, defined with the public `defineField` and
// `defineFieldUI`, registered next to a `text` binding, renders, validates and submits.
afterEach(cleanup)

const registry = createFieldUIRegistry([plainUI, noteUI])
const schema = schemaOf([
  { fieldId: "plain", type: "text", label: "Plain text" },
  { fieldId: "plugin", type: "acme/note", label: "Plugin note", config: { minLength: 3 } },
])

describe("AC2: a third-party field through FormRenderer", () => {
  it("renders both bindings, validates the plugin's own rule and submits both answers", async () => {
    const onSubmit = vi.fn()
    const container = render(
      <FormRenderer schema={schema} registry={registry} onSubmit={onSubmit} />,
    )
    const submit = () => click(submitButton(container, en["form.submit"]))

    await type(inputOf(container, "Plain text"), "  hello ")
    await type(inputOf(container, "Plugin note"), "ab")
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(errorOf(inputOf(container, "Plugin note"))).toBe(
      createTranslator("en").issue({ code: "too_short", params: { min: 3 }, path: [] }),
    )

    await type(inputOf(container, "Plugin note"), "c")
    await submit()
    const expected = validateResponse(schema, { plain: "hello", plugin: "abc" }, registry.fields)
    expect(expected.ok).toBe(true)
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith(expected.ok ? expected.answers : undefined)
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({ plain: "hello", plugin: "abc" })
  })
})
