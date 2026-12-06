import { createFieldRegistry, parseFormSchema, textField, type FormSchema } from "@songnoi/schema"
import { boomField, ghostField, noteField } from "./plugin-field"

/** Every definition the fixtures use, so a schema can name a type the UI registry leaves unbound. */
export const allFields = createFieldRegistry([textField, noteField, ghostField, boomField])

export interface FieldInput {
  fieldId: string
  type?: string
  label: string
  help?: string
  required?: boolean
  config?: Record<string, unknown>
}

/** Parses a schema through the public `parseFormSchema`; throws when the fixture is wrong. */
export function schemaOf(
  fields: readonly FieldInput[],
  meta: { title?: string; description?: string; language?: string } = {},
): FormSchema {
  const parsed = parseFormSchema(
    {
      schemaVersion: 1,
      meta: { title: "Survey", language: "en", ...meta },
      fields: fields.map((field) => ({ type: "acme/note", ...field })),
    },
    allFields,
  )
  if (!parsed.ok) throw new Error(`fixture schema invalid: ${JSON.stringify(parsed.issues)}`)
  return parsed.schema
}
