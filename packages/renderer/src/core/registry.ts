import { createFieldRegistry, type FieldRegistry } from "@songnoi/schema"
import type { FieldUIBinding } from "./define-field-ui"

// The UI registry (spec R2): built from a plain list, built-ins and plugins alike.

/** A set of field UI bindings keyed by field `type`. */
export interface FieldUIRegistry {
  /** The binding registered for `type`, or `undefined`. */
  get(type: string): FieldUIBinding | undefined
  /** The registered types, in list order. */
  readonly types: readonly string[]
  /** The schema registry built from the same list, for validation. */
  readonly fields: FieldRegistry
}

/**
 * Creates a UI registry from `bindings`.
 *
 * @throws FieldDefinitionError (from `@songnoi/schema`) on a repeated or malformed `type`.
 */
export function createFieldUIRegistry(bindings: readonly FieldUIBinding[]): FieldUIRegistry {
  const fields = createFieldRegistry(bindings.map((binding) => binding.field))
  const byType = new Map(bindings.map((binding) => [binding.field.type, binding]))
  return Object.freeze({
    get: (type: string) => byType.get(type),
    types: fields.types,
    fields,
  })
}
