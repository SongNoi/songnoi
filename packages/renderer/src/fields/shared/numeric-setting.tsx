import { useState } from "react"
import type { MessageKey } from "../../api"
import { inputClass } from "./controls"
import { parseNumberInput } from "./number-input"
import { type Panel, Setting } from "./settings"

/**
 * An optional numeric config key (R14). Empty omits the key. Text that is not a number shows
 * `settings.notANumber` here and blocks emission for the whole panel until fixed. `scale` maps the
 * shown unit to the stored one (MB to bytes).
 */
export function NumericSetting(props: {
  panel: Panel
  name: string
  label: MessageKey
  scale?: number
}) {
  const { panel, name, label, scale = 1 } = props
  const current = panel.draft[name]
  const [text, setText] = useState(typeof current === "number" ? String(current / scale) : "")
  const [invalid, setInvalid] = useState(false)
  const { t } = panel
  return (
    <Setting
      label={t.text(label)}
      t={t}
      issues={panel.issuesAt(name)}
      error={invalid ? t.text("settings.notANumber") : undefined}
    >
      {(aria) => (
        <input
          {...aria}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          className={inputClass}
          onChange={(event) => {
            setText(event.target.value)
            const parsed = parseNumberInput(event.target.value)
            setInvalid(!parsed.ok)
            panel.setBad(name, !parsed.ok)
            if (!parsed.ok) return
            const { value } = parsed
            // Round only a converted unit: a plain count of 2.5 must reach the core as 2.5.
            panel.patch({
              [name]: value === undefined || scale === 1 ? value : Math.round(value * scale),
            })
          }}
        />
      )}
    </Setting>
  )
}
