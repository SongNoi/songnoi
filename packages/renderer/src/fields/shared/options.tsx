import { Fragment, useRef } from "react"
import type { checkboxField, choiceField, FieldAnswer, FieldConfig } from "@songnoi/schema"
import type { RenderProps } from "../../api"
import { buttonClass, focusRing, inputClass } from "./controls"

type Props = RenderProps<FieldConfig<typeof checkboxField>, FieldAnswer<typeof choiceField>> & {
  kind: "choice" | "dropdown" | "checkbox"
}

const OTHER = "other" // the schema's reserved option ID for "Other"

function limitsHint(config: Props["config"], t: Props["t"]): string | undefined {
  const min = config.minSelections === 0 ? undefined : config.minSelections
  const max = config.maxSelections
  if (min !== undefined && max !== undefined)
    return t.text("field.checkbox.hint_range", { min, max })
  if (min !== undefined) return t.text("field.checkbox.hint_min", { min })
  if (max !== undefined) return t.text("field.checkbox.hint_max", { max })
  return undefined
}

/** The `choice`, `dropdown` and `checkbox` part: `{ optionIds, other? }`, "Other" last (R11). */
export function OptionsControl(props: Props) {
  const { kind, config, value, t, invalid, required, ids, language } = props
  const first = useRef<HTMLInputElement>(null)
  const selected = value?.optionIds ?? []
  const choices = [
    ...config.options,
    ...(config.allowOther ? [{ id: OTHER, label: config.otherLabel ?? OTHER }] : []),
  ]
  const otherText = value?.other ?? "" // only exists while "Other" is selected
  const hint = kind === "checkbox" ? limitsHint(config, t) : undefined
  const hintId = `${ids.input}-hint`
  const describedBy = [ids.describedBy, hint ? hintId : ""].filter(Boolean).join(" ") || undefined
  const shared = {
    "aria-labelledby": ids.label,
    "aria-describedby": describedBy,
    "aria-invalid": invalid,
  }
  const blur = () => {
    props.onBlur()
  }
  const emit = (optionIds: string[], other = otherText) => {
    if (optionIds.length === 0) props.onChange(undefined)
    else props.onChange(optionIds.includes(OTHER) ? { optionIds, other } : { optionIds })
  }
  const entry = (
    <input
      type="text"
      autoComplete="off"
      aria-label={config.otherLabel}
      value={otherText}
      aria-describedby={ids.describedBy}
      aria-invalid={invalid}
      className={`${inputClass} sn:mt-1`}
      onBlur={blur}
      onChange={(event) => {
        emit(selected, event.target.value)
      }}
    />
  )
  const showEntry = selected.includes(OTHER)

  if (kind === "dropdown") {
    return (
      <>
        <select
          {...shared}
          id={ids.input}
          aria-required={required}
          className={inputClass}
          value={selected[0] ?? ""}
          onBlur={blur}
          onChange={(event) => {
            emit(event.target.value === "" ? [] : [event.target.value])
          }}
        >
          <option value="">{t.text("field.select.placeholder")}</option>
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.label}
            </option>
          ))}
        </select>
        {showEntry && entry}
      </>
    )
  }

  const multiple = kind === "checkbox"
  return (
    <>
      <div
        {...(multiple ? { role: "group" } : { role: "radiogroup", "aria-required": required })}
        {...shared}
        className="sn:flex sn:flex-col sn:gap-2"
      >
        {choices.map((choice, index) => (
          <Fragment key={choice.id}>
            <label className="sn:flex sn:items-start sn:gap-2 sn:break-words">
              <input
                ref={index === 0 ? first : undefined}
                id={index === 0 ? ids.input : undefined}
                type={multiple ? "checkbox" : "radio"}
                name={multiple ? undefined : ids.input}
                aria-invalid={multiple ? invalid : undefined}
                className={`sn:mt-1 sn:size-4 ${focusRing}`}
                checked={selected.includes(choice.id)}
                onBlur={blur}
                onChange={(event) => {
                  if (!multiple) emit([choice.id])
                  else {
                    const next = new Set(selected)
                    if (event.target.checked) next.add(choice.id)
                    else next.delete(choice.id)
                    emit(choices.map((c) => c.id).filter((id) => next.has(id)))
                  }
                }}
              />
              <span lang={language}>{choice.label}</span>
            </label>
            {choice.id === OTHER && showEntry && entry}
          </Fragment>
        ))}
      </div>
      {hint && (
        <p id={hintId} className="sn:mt-1 sn:text-sm sn:text-neutral-600">
          {hint}
        </p>
      )}
      {kind === "choice" && !required && selected.length > 0 && (
        <button
          type="button"
          className={buttonClass}
          onClick={() => {
            props.onChange(undefined)
            first.current?.focus() // the button is about to disappear; keep focus in the field
          }}
        >
          {t.text("field.choice.clear")}
        </button>
      )}
    </>
  )
}
