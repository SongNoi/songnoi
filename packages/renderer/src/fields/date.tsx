import { useState } from "react"
import { dateField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { inputClass } from "./shared/controls"
import { CheckSetting, PanelBody, usePanel } from "./shared/settings"
import { type DateParts, isBuddhistEra, parseDateInput } from "./shared/date-input"

type Part = "day" | "month" | "year" | "hour" | "minute"

export const dateFieldUI = defineFieldUI(dateField, {
  Render: function DateRender(props) {
    const { config, locale, language, t, invalid, required, ids } = props
    // The typed text is the part's own state: a half-typed date has no answer to show (R12).
    const [parts, setParts] = useState<DateParts>({
      day: "",
      month: "",
      year: "",
      hour: "",
      minute: "",
    })
    const era = isBuddhistEra(language)
    const hintId = `${ids.input}-hint`
    const timeHintId = `${ids.input}-time-hint`
    const describe = (...own: string[]) =>
      [...own, ids.describedBy].filter(Boolean).join(" ") || undefined

    const input = (part: Part, text: string, width: string, id?: string) => {
      const labelId = `${ids.input}-${part}`
      const time = part === "hour" || part === "minute"
      return (
        <div className="sn:flex sn:flex-col">
          <label id={labelId} htmlFor={id ?? labelId + "-input"} className="sn:text-sm">
            {text}
          </label>
          <input
            id={id ?? labelId + "-input"}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={parts[part] ?? ""}
            aria-labelledby={`${ids.label} ${labelId}`}
            aria-describedby={describe(time ? timeHintId : hintId)}
            aria-invalid={invalid}
            aria-required={required}
            className={`${inputClass} ${width}`}
            onBlur={() => {
              props.onBlur()
            }}
            onChange={(event) => {
              const next = { ...parts, [part]: event.target.value }
              setParts(next)
              const parsed = parseDateInput(next, { language, includeTime: config.includeTime })
              if (parsed.ok) props.onChange(parsed.value)
              else props.onChange(undefined, parsed.error)
            }}
          />
        </div>
      )
    }

    const yearLabel = era && locale === "th" ? "field.date.year_be" : "field.date.year"
    return (
      <div
        role="group"
        aria-labelledby={ids.label}
        aria-describedby={describe(hintId, config.includeTime ? timeHintId : "")}
        className="sn:flex sn:flex-col sn:gap-2"
      >
        <p id={hintId} className="sn:text-sm sn:text-neutral-600">
          {t.text(era ? "field.date.hint_be" : "field.date.hint")}
        </p>
        <div className="sn:flex sn:flex-wrap sn:gap-2">
          {input("day", t.text("field.date.day"), "sn:w-20", ids.input)}
          {input("month", t.text("field.date.month"), "sn:w-20")}
          {input("year", t.text(yearLabel), "sn:w-28")}
        </div>
        {config.includeTime && (
          <>
            <p id={timeHintId} className="sn:text-sm sn:text-neutral-600">
              {t.text("field.time.label")}: {t.text("field.time.hint")}
            </p>
            <div className="sn:flex sn:flex-wrap sn:gap-2">
              {input("hour", t.text("field.time.hour"), "sn:w-20")}
              {input("minute", t.text("field.time.minute"), "sn:w-20")}
            </div>
          </>
        )}
      </div>
    )
  },
  Settings: function DateSettings(props) {
    const panel = usePanel(props, ["includeTime"])
    return (
      <PanelBody panel={panel}>
        <CheckSetting
          panel={panel}
          name="includeTime"
          label={props.t.text("settings.include_time")}
          checked={panel.draft.includeTime === true}
        />
      </PanelBody>
    )
  },
})
