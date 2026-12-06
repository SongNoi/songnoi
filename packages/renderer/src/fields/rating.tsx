import { useId, useRef } from "react"
import { ratingField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { buttonClass, focusRing, Icon } from "./shared/controls"
import { NumericSetting } from "./shared/numeric-setting"
import { Issues, PanelBody, usePanel } from "./shared/settings"

export const ratingFieldUI = defineFieldUI(ratingField, {
  Render: function RatingRender(props) {
    const { config, value, t, invalid, required, ids } = props
    const first = useRef<HTMLInputElement>(null)
    return (
      <>
        <div
          role="radiogroup"
          aria-labelledby={ids.label}
          aria-describedby={ids.describedBy}
          aria-invalid={invalid}
          aria-required={required}
          className="sn:flex sn:flex-wrap sn:gap-1"
        >
          {Array.from({ length: config.max }, (_, index) => {
            const choice = index + 1
            return (
              <label
                key={choice}
                className="sn:cursor-pointer sn:rounded-md sn:has-[:focus-visible]:outline-2 sn:has-[:focus-visible]:outline-offset-2 sn:has-[:focus-visible]:outline-neutral-900"
              >
                <input
                  ref={index === 0 ? first : undefined}
                  id={index === 0 ? ids.input : undefined}
                  type="radio"
                  name={ids.input}
                  className="sn:sr-only"
                  checked={value === choice}
                  onChange={() => {
                    props.onChange(choice)
                  }}
                  onBlur={() => {
                    props.onBlur()
                  }}
                />
                <Icon name={config.icon} filled={value !== undefined && choice <= value} />
                <span className="sn:sr-only">
                  {t.text("field.rating.choice", { value: choice, max: config.max })}
                </span>
              </label>
            )
          })}
        </div>
        {!required && value !== undefined && (
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              props.onChange(undefined)
              first.current?.focus() // the button is about to disappear; keep focus in the field
            }}
          >
            {t.text("field.rating.clear")}
          </button>
        )}
      </>
    )
  },
  Settings: function RatingSettings(props) {
    const panel = usePanel(props, ["max", "icon"])
    const { t } = props
    const icon = panel.draft.icon === "heart" ? "heart" : "star"
    const group = useId()
    const icons = panel.issuesAt("icon")
    return (
      <PanelBody panel={panel}>
        <NumericSetting panel={panel} name="max" label="settings.rating_max" />
        <fieldset
          aria-describedby={icons.length > 0 ? `${group}-error` : undefined}
          className="sn:flex sn:flex-col sn:gap-1"
        >
          <legend className="sn:font-medium">{t.text("settings.rating_icon")}</legend>
          {(["star", "heart"] as const).map((name) => (
            <label key={name} className="sn:flex sn:items-center sn:gap-2">
              <input
                type="radio"
                name={group}
                checked={icon === name}
                className={`sn:size-4 ${focusRing}`}
                onChange={() => {
                  panel.patch({ icon: name })
                }}
              />
              {t.text(`settings.icon_${name}`)}
            </label>
          ))}
          <Issues id={`${group}-error`} issues={icons} t={t} />
        </fieldset>
      </PanelBody>
    )
  },
})
