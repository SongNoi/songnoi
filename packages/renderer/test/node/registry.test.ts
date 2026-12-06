import { FieldDefinitionError, ratingField, textField } from "@songnoi/schema"
import { describe, expect, it } from "vitest"
import { createFieldUIRegistry, defineFieldUI } from "../../src/api"

// T008 — registry tests (AC3, R2). Parts never render here, so a stub stands in for a component.
const part = () => null
const bind = <D extends typeof textField | typeof ratingField>(field: D) =>
  defineFieldUI(field, { Render: part, Settings: part } as never)

describe("createFieldUIRegistry", () => {
  it("get, types and fields come from the bindings", () => {
    const text = bind(textField)
    const rating = bind(ratingField)
    const registry = createFieldUIRegistry([text, rating])
    expect(registry.get("text")).toBe(text)
    expect(registry.get("rating")).toBe(rating)
    expect(registry.get("hologram")).toBeUndefined()
    expect([...registry.types]).toEqual(["text", "rating"])
    expect(registry.fields.get("text")).toBe(textField)
    expect(Object.isFrozen(registry)).toBe(true)
  })

  it("defineFieldUI returns a frozen binding holding the field and its parts", () => {
    const binding = bind(textField)
    expect(binding.field).toBe(textField)
    expect(binding.Render).toBe(part)
    expect(Object.isFrozen(binding)).toBe(true)
  })

  it("AC3: two bindings of one type throw FieldDefinitionError with duplicate_field_type", () => {
    let thrown: unknown
    try {
      createFieldUIRegistry([bind(textField), bind(ratingField), bind(textField)])
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(FieldDefinitionError)
    const error = thrown as FieldDefinitionError
    expect(error.issues).toEqual([
      { code: "duplicate_field_type", params: { type: "text" }, path: [2, "type"] },
    ])
    // The message is the codes only, never display text.
    expect(error.message).toBe("duplicate_field_type")
  })
})
