import { useState } from "react"
import { numberField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { inputClass } from "./shared/controls"
import { parseNumberInput } from "./shared/number-input"

export const numberFieldUI = defineFieldUI(numberField, {
  Render: function NumberRender(props) {
    const { value, invalid, required, ids } = props
    // The typed text is the part's own state: "1,2" has no number to show (R10).
    const [text, setText] = useState(value === undefined ? "" : String(value))
    return (
      <input
        id={ids.input}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        aria-labelledby={ids.label}
        aria-describedby={ids.describedBy}
        aria-invalid={invalid}
        aria-required={required}
        className={inputClass}
        onBlur={() => {
          props.onBlur()
        }}
        onChange={(event) => {
          setText(event.target.value)
          const parsed = parseNumberInput(event.target.value)
          if (parsed.ok) props.onChange(parsed.value)
          else props.onChange(undefined, parsed.error)
        }}
      />
    )
  },
  Settings: () => null, // filled in by the Settings task
})
