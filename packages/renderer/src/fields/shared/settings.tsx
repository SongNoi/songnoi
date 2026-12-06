import { type ReactNode, useId, useRef, useState } from "react"
import type { Issue } from "@songnoi/schema"
import type { SettingsDraft, SettingsProps, Translator } from "../../api"
import { focusRing, inputClass } from "./controls"

// What the Settings panels of the built-ins share (spec R14): the draft, the block on unparsable
// numeric text, issue placement and the labelled row.

export interface Panel {
  t: Translator
  draft: Readonly<Record<string, unknown>>
  /** Merges a change into the draft (`undefined` drops the key) and emits it unless blocked. */
  patch: (change: Readonly<Record<string, unknown>>) => void
  /** A numeric control reports unparsable text; while any does, nothing is emitted. */
  setBad: (key: string, bad: boolean) => void
  issuesAt: (key: string) => Issue[]
  /** Issues at no control of this panel. */
  rest: Issue[]
}

export function usePanel<C>(props: SettingsProps<C>, keys: readonly string[]): Panel {
  const { issues, t } = props
  const [draft, setDraft] = useState<Record<string, unknown>>({ ...props.value })
  const latest = useRef(draft)
  const bad = useRef(new Set<string>())
  return {
    t,
    draft,
    patch(change) {
      const next = Object.fromEntries(
        Object.entries({ ...latest.current, ...change }).filter(([, value]) => value !== undefined),
      )
      latest.current = next
      setDraft(next)
      // The panel's keys match the config's, which `SettingsDraft<C>` cannot express (type-shaped).
      if (bad.current.size === 0) props.onChange(next as SettingsDraft<C>)
    },
    setBad(key, isBad) {
      if (isBad) bad.current.add(key)
      else bad.current.delete(key)
    },
    issuesAt: (key) => issues.filter((issue) => issue.path[0] === key),
    rest: issues.filter((issue) => !keys.includes(String(issue.path[0]))),
  }
}

export function PanelBody({ panel, children }: { panel: Panel; children: ReactNode }) {
  const id = useId()
  return (
    <div className="sn:flex sn:flex-col sn:gap-4">
      {children}
      {panel.rest.length > 0 && (
        <p id={id} role="alert" className="sn:text-sm sn:text-red-800">
          {panel.rest.map((issue) => panel.t.issue(issue)).join(" ")}
        </p>
      )}
    </div>
  )
}

export function Issues(props: { id: string; issues: readonly Issue[]; t: Translator }) {
  if (props.issues.length === 0) return null
  return (
    <p id={props.id} className="sn:text-sm sn:text-red-800">
      {props.issues.map((issue) => props.t.issue(issue)).join(" ")}
    </p>
  )
}

interface Aria {
  id: string
  "aria-describedby": string | undefined
  "aria-invalid": true | undefined
}

/** A labelled control with its hint and its messages (issues, or a local `error`) described. */
export function Setting(props: {
  label: string
  t: Translator
  issues: readonly Issue[]
  error?: string | undefined
  hint?: string | undefined
  inline?: boolean // checkbox: the label follows the control
  children: (aria: Aria) => ReactNode
}) {
  const { label, t, issues, error, hint, inline, children } = props
  const id = useId()
  const message = [error, ...issues.map((issue) => t.issue(issue))].filter(Boolean).join(" ")
  const describedBy =
    [hint ? `${id}-hint` : "", message ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined
  const control = children({
    id,
    "aria-describedby": describedBy,
    "aria-invalid": message ? true : undefined,
  })
  const text = <label htmlFor={id}>{label}</label>
  return (
    <div className="sn:flex sn:flex-col sn:gap-1">
      {inline ? (
        <div className="sn:flex sn:items-center sn:gap-2">
          {control}
          {text}
        </div>
      ) : (
        <>
          <span className="sn:font-medium">{text}</span>
          {control}
        </>
      )}
      {hint && (
        <p id={`${id}-hint`} className="sn:text-sm sn:text-neutral-600">
          {hint}
        </p>
      )}
      {message && (
        <p id={`${id}-error`} className="sn:text-sm sn:text-red-800">
          {message}
        </p>
      )}
    </div>
  )
}

export function CheckSetting(props: {
  panel: Panel
  name: string
  label: string
  checked: boolean
}) {
  const { panel, name, label, checked } = props
  return (
    <Setting inline label={label} t={panel.t} issues={panel.issuesAt(name)}>
      {(aria) => (
        <input
          {...aria}
          type="checkbox"
          checked={checked}
          className={`sn:size-4 ${focusRing}`}
          onChange={(event) => {
            panel.patch({ [name]: event.target.checked })
          }}
        />
      )}
    </Setting>
  )
}

/** A text control that keeps what was typed itself; `onText` gets every edit. */
export function TextSetting(props: {
  panel: Panel
  name: string
  label: string
  initial: string
  hint?: string
  onText(text: string): void
}) {
  const { panel, name, label, initial, hint } = props
  const [text, setText] = useState(initial)
  return (
    <Setting label={label} t={panel.t} issues={panel.issuesAt(name)} hint={hint}>
      {(aria) => (
        <input
          {...aria}
          type="text"
          autoComplete="off"
          value={text}
          className={inputClass}
          onChange={(event) => {
            setText(event.target.value)
            props.onText(event.target.value)
          }}
        />
      )}
    </Setting>
  )
}
