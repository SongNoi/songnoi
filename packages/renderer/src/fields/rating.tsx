import { useRef } from "react"
import { ratingField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { buttonClass, Icon } from "./shared/controls"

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
                className="sn:cursor-pointer sn:rounded-md sn:has-[:focus-visible]:outline-2 sn:has-[:focus-visible]:outline-offset-2"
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
  Settings: () => null, // filled in by the Settings task
})
