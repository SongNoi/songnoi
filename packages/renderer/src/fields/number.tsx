import { useState } from "react"
import { numberField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { inputClass } from "./shared/controls"
import { NumericSetting } from "./shared/numeric-setting"
import { parseNumberInput } from "./shared/number-input"
import { CheckSetting, PanelBody, usePanel } from "./shared/settings"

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
  Settings: function NumberSettings(props) {
    const panel = usePanel(props, ["min", "max", "integer"])
    return (
      <PanelBody panel={panel}>
        <NumericSetting panel={panel} name="min" label="settings.min" />
        <NumericSetting panel={panel} name="max" label="settings.max" />
        <CheckSetting
          panel={panel}
          name="integer"
          label={props.t.text("settings.integer")}
          checked={panel.draft.integer === true}
        />
      </PanelBody>
    )
  },
})
