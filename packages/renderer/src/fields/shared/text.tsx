import { useState } from "react"
import { countGraphemes, type textField } from "@songnoi/schema"
import type { FieldConfig } from "@songnoi/schema"
import type { RenderProps, SettingsProps } from "../../api"
import { inputClass } from "./controls"
import { NumericSetting } from "./numeric-setting"
import { PanelBody, usePanel } from "./settings"

type Props = RenderProps<FieldConfig<typeof textField>, string> & { multiline: boolean }

const count = (text: string) => countGraphemes(text.trim())

/** The `text` / `textarea` part: raw string out, `""` as unanswered, counter with `maxLength` (R9). */
export function TextControl(props: Props) {
  const { multiline, config, value, t, invalid, required, ids } = props
  const max = config.maxLength
  // Spoken only when the count crosses the limit, never on every keystroke (R9, AC11).
  const [announcement, setAnnouncement] = useState("")
  const text = value ?? ""
  const counterId = `${ids.input}-counter`
  const shared = {
    id: ids.input,
    value: text,
    "aria-labelledby": ids.label,
    "aria-invalid": invalid,
    "aria-required": required,
    "aria-describedby":
      [ids.describedBy, max === undefined ? "" : counterId].filter(Boolean).join(" ") || undefined,
    className: inputClass,
    onBlur: () => {
      props.onBlur()
    },
  }
  const change = (next: string) => {
    if (max !== undefined) {
      const was = count(text) > max
      const now = count(next) > max
      if (was !== now)
        setAnnouncement(t.text(now ? "field.counter.outside" : "field.counter.inside"))
    }
    props.onChange(next === "" ? undefined : next)
  }
  return (
    <>
      {multiline ? (
        <textarea
          {...shared}
          rows={4}
          onChange={(event) => {
            change(event.target.value)
          }}
        />
      ) : (
        <input
          {...shared}
          type="text"
          onChange={(event) => {
            change(event.target.value)
          }}
        />
      )}
      {max !== undefined && (
        <>
          <p
            id={counterId}
            className={`sn:mt-1 sn:text-sm ${count(text) > max ? "sn:text-red-700" : "sn:text-neutral-600"}`}
          >
            {t.text("field.counter", { count: count(text), max })}
          </p>
          <span aria-live="polite" className="sn:sr-only">
            {announcement}
          </span>
        </>
      )}
    </>
  )
}

/** The `text` / `textarea` Settings: the length limits. */
export function LengthSettings(props: SettingsProps<FieldConfig<typeof textField>>) {
  const panel = usePanel(props, ["minLength", "maxLength"])
  return (
    <PanelBody panel={panel}>
      <NumericSetting panel={panel} name="minLength" label="settings.min_length" />
      <NumericSetting panel={panel} name="maxLength" label="settings.max_length" />
    </PanelBody>
  )
}
