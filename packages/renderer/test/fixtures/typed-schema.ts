import { parseFormSchema, type FormSchema } from "@songnoi/schema"
import type { FieldUIRegistry } from "../../src/api"

export interface TypedField {
  fieldId: string
  type: string
  label: string
  required?: boolean
  help?: string
  config?: Record<string, unknown>
}

/** Parses a schema of built-in types through `registry.fields`; throws when the fixture is wrong. */
export function typedSchema(
  registry: FieldUIRegistry,
  fields: readonly TypedField[],
  language = "en",
): FormSchema {
  const parsed = parseFormSchema(
    { schemaVersion: 1, meta: { title: "Survey", language }, fields },
    registry.fields,
  )
  if (!parsed.ok) throw new Error(`fixture schema invalid: ${JSON.stringify(parsed.issues)}`)
  return parsed.schema
}
