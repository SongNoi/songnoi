import { defineField, textField } from "@songnoi/schema"
import { defineFieldUI, type RenderProps } from "../../src/api"

// A third-party, text-like field built only from the public API (AC2): `defineField` for the core,
// `defineFieldUI` for the parts. The config and answer schemas are borrowed from the shipped
// `text` field so the renderer package needs no `zod` of its own.

/** A text-like field definition of the given `type` (`minLength` / `maxLength` as in `text`). */
export function textLikeField<const T extends string>(type: T) {
  return defineField({
    type,
    config: textField.config,
    answer: (config) => textField.answer(config),
    isUnanswered: (value) => typeof value === "string" && value.trim() === "",
    toCell: (answer) => answer,
    storedValues: (answer) => [answer],
    analytics: { storeAs: "text", summarize: "responses", groupable: false },
  })
}

/** A plain `<input>` wired to the renderer's props the way the built-in text part will be. */
export function TextInput(props: RenderProps<Record<string, unknown>, string>) {
  const { fieldId, value, invalid, required, ids } = props
  return (
    <input
      id={ids.input}
      name={fieldId}
      type="text"
      value={value ?? ""}
      aria-labelledby={ids.label}
      aria-describedby={ids.describedBy}
      aria-invalid={invalid ? true : undefined}
      aria-required={required ? true : undefined}
      onChange={(event) => {
        props.onChange(event.target.value === "" ? undefined : event.target.value)
      }}
      onBlur={() => {
        props.onBlur()
      }}
    />
  )
}

/** A `Render` that always throws, for the `FieldBoundary` tests (AC4). */
export function ThrowingRender(): never {
  throw new Error("fixture Render failed")
}

const none = () => null

export const noteField = textLikeField("acme/note")
export const noteUI = defineFieldUI(noteField, { Render: TextInput, Settings: none })

/** The shipped `text` core bound to the fixture UI: stands in for a built-in next to the plugin. */
export const plainUI = defineFieldUI(textField, { Render: TextInput, Settings: none })

/** Defined (so a schema may name it) but never bound in the UI registry (AC4, R3). */
export const ghostField = textLikeField("acme/ghost")

export const boomField = textLikeField("acme/boom")
export const boomUI = defineFieldUI(boomField, { Render: ThrowingRender, Settings: none })
