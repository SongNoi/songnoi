import { Fragment, useEffect, useId, useRef } from "react"
import type { checkboxField, choiceField, FieldAnswer, FieldConfig } from "@songnoi/schema"
import { generateId } from "@songnoi/schema"
import type { RenderProps, SettingsProps } from "../../api"
import { buttonClass, focusRing, inputClass } from "./controls"
import { NumericSetting } from "./numeric-setting"
import { CheckSetting, Issues, PanelBody, TextSetting, usePanel } from "./settings"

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
  // ARIA 1.2: role=group takes no aria-required, so a required checkbox group says so in its description;
  // the text is `hidden` so browse mode does not read it twice.
  const requiredId = `${ids.input}-required`
  const groupProps = multiple
    ? {
        role: "group",
        "aria-describedby": required
          ? [describedBy, requiredId].filter(Boolean).join(" ")
          : describedBy,
      }
    : { role: "radiogroup", "aria-required": required }
  return (
    <>
      {multiple && required && (
        <span id={requiredId} hidden>
          {t.text("form.required")}
        </span>
      )}
      <div {...shared} {...groupProps} className="sn:flex sn:flex-col sn:gap-2">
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

interface Option {
  id: string
  label: string
}

const step = `sn:px-2 sn:py-1 ${focusRing}` // small icon button next to an option

/** The `choice`, `dropdown` and `checkbox` Settings: option editor, "Other", checkbox limits (R14). */
export function OptionsSettings(
  props: SettingsProps<FieldConfig<typeof checkboxField>> & { limits: boolean },
) {
  const { t, limits } = props
  const panel = usePanel(props, [
    "options",
    "allowOther",
    "otherLabel",
    ...(limits ? ["minSelections", "maxSelections"] : []),
  ])
  const base = useId()
  const root = useRef<HTMLDivElement>(null)
  const focusKey = useRef<string | undefined>(undefined) // control to focus after the next render
  // The draft is type-shaped only (R14): trust the array, not its entries.
  const list: Option[] = Array.isArray(panel.draft.options) ? (panel.draft.options as Option[]) : []
  const issues = panel.issuesAt("options")

  useEffect(() => {
    if (focusKey.current === undefined) return
    const target = root.current?.querySelector<HTMLElement>(
      `[data-focus="${CSS.escape(focusKey.current)}"]`,
    )
    focusKey.current = undefined
    target?.focus()
  })

  const set = (next: Option[], focus?: string) => {
    focusKey.current = focus
    panel.patch({ options: next })
  }
  const move = (index: number, by: -1 | 1, id: string) => {
    const to = index + by
    const moved = list[index]
    const other = list[to]
    if (!moved || !other) return // first and last rows: the control is aria-disabled
    const next = [...list]
    next[index] = other
    next[to] = moved
    set(next, `${by < 0 ? "up" : "down"}:${id}`)
  }

  return (
    <PanelBody panel={panel}>
      <div
        ref={root}
        className="sn:flex sn:flex-col sn:gap-2"
        role="group"
        aria-label={t.text("settings.options")}
      >
        <ol className="sn:flex sn:flex-col sn:gap-2">
          {list.map((option, index) => {
            const label = option.label.trim() || t.text("settings.option_name", { n: index + 1 })
            const rowIssues = issues.filter((issue) => issue.path[1] === index)
            const errorId = `${base}-${option.id}-error`
            const last = index === list.length - 1
            return (
              <li key={option.id} className="sn:flex sn:flex-wrap sn:items-start sn:gap-2">
                <div className="sn:flex sn:min-w-48 sn:flex-1 sn:flex-col sn:gap-1">
                  <input
                    type="text"
                    autoComplete="off"
                    aria-label={t.text("settings.option_name", { n: index + 1 })}
                    aria-describedby={rowIssues.length > 0 ? errorId : undefined}
                    aria-invalid={rowIssues.length > 0 ? true : undefined}
                    data-focus={`label:${option.id}`}
                    value={option.label}
                    className={inputClass}
                    onChange={(event) => {
                      set(list.map((o) => (o === option ? { ...o, label: event.target.value } : o)))
                    }}
                  />
                  <Issues id={errorId} issues={rowIssues} t={t} />
                </div>
                {(
                  [
                    ["up", "settings.move_up", "▲", index === 0],
                    ["down", "settings.move_down", "▼", last],
                  ] as const
                ).map(([key, text, glyph, edge]) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={t.text(text, { label })}
                    title={t.text(text, { label })}
                    aria-disabled={edge}
                    data-focus={`${key}:${option.id}`}
                    className={`${buttonClass} ${step} sn:mt-0`}
                    onClick={() => {
                      move(index, key === "up" ? -1 : 1, option.id)
                    }}
                  >
                    <span aria-hidden="true">{glyph}</span>
                  </button>
                ))}
                <button
                  type="button"
                  aria-label={t.text("settings.remove_option", { label })}
                  title={t.text("settings.remove_option", { label })}
                  className={`${buttonClass} ${step} sn:mt-0`}
                  onClick={() => {
                    const next = list[index + 1]
                    set(
                      list.filter((o) => o !== option),
                      next ? `label:${next.id}` : "add",
                    )
                  }}
                >
                  <span aria-hidden="true">✕</span>
                </button>
              </li>
            )
          })}
        </ol>
        <Issues
          id={`${base}-list-error`}
          issues={issues.filter((i) => i.path[1] === undefined)}
          t={t}
        />
        <button
          type="button"
          data-focus="add"
          className={`${buttonClass} sn:self-start`}
          onClick={() => {
            const added = { id: generateId(), label: "" }
            set([...list, added], `label:${added.id}`)
          }}
        >
          {t.text("settings.add_option")}
        </button>
      </div>
      <CheckSetting
        panel={panel}
        name="allowOther"
        label={t.text("settings.allow_other")}
        checked={panel.draft.allowOther === true}
      />
      <TextSetting
        panel={panel}
        name="otherLabel"
        label={t.text("settings.other_label")}
        initial={typeof panel.draft.otherLabel === "string" ? panel.draft.otherLabel : ""}
        onText={(text) => {
          panel.patch({ otherLabel: text === "" ? undefined : text })
        }}
      />
      {limits && (
        <NumericSetting panel={panel} name="minSelections" label="settings.min_selections" />
      )}
      {limits && (
        <NumericSetting panel={panel} name="maxSelections" label="settings.max_selections" />
      )}
    </PanelBody>
  )
}
