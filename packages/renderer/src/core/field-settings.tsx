import { useMemo, useState } from "react"
import { createFieldRegistry, type FieldDefinition, parseFormSchema } from "@songnoi/schema"
import type { Issue } from "@songnoi/schema"
import type { FieldUIBinding } from "./define-field-ui"
import { createTranslator, type Locale, type MessageOverrides } from "./texts"

type Config = Readonly<Record<string, unknown>>

/** Props of `FieldSettings`. */
export interface FieldSettingsProps {
  /** The registry binding of the field type being configured. */
  binding: FieldUIBinding
  /** The field's current config. Pass `key={fieldId}` so another field starts fresh. */
  config: Config
  /** Gets only configs the core accepts (its parse output, defaults filled in). */
  onChange(config: Config): void
  /** Chrome language. */
  locale: Locale
  /** Per-locale text overrides. */
  messages?: MessageOverrides
}

type Parsed = { ok: true; config: Config } | { ok: false; issues: Issue[] }

const PREFIX = ["fields", 0, "config"]

/** Parses a candidate config with the core: a one-field form schema, issues made config-relative. */
function parseConfig(field: FieldDefinition, candidate: unknown): Parsed {
  const result = parseFormSchema(
    {
      schemaVersion: 1,
      meta: { title: "x", language: "en" },
      fields: [{ fieldId: "x", type: field.type, label: "x", config: candidate }],
    },
    createFieldRegistry([field]),
  )
  if (result.ok) return { ok: true, config: result.schema.fields[0]?.config ?? {} }
  const issues = result.issues
    .filter((issue) => PREFIX.every((segment, i) => issue.path[i] === segment))
    .map((issue) => ({ ...issue, path: issue.path.slice(PREFIX.length) }))
  return { ok: false, issues }
}

function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  return keys.every((key) => Object.hasOwn(right, key) && sameJson(left[key], right[key]))
}

/** The settings panel of one field type (admin-only); emits a config only when the core accepts it (R14). */
export function FieldSettings(props: FieldSettingsProps) {
  const { binding, config, locale, messages } = props
  const t = useMemo(() => createTranslator(locale, messages), [locale, messages])
  const [draft, setDraft] = useState<Config>(config)
  const [issues, setIssues] = useState<Issue[]>([])
  const [emitted, setEmitted] = useState<Config>(config)
  const [seen, setSeen] = useState<Config>(config)
  const [epoch, setEpoch] = useState(0)

  // A new config that is not what we last emitted (not just the host echoing it) starts over.
  if (config !== seen) {
    setSeen(config)
    if (!sameJson(config, emitted)) {
      setEmitted(config)
      setDraft(config)
      setIssues([])
      setEpoch(epoch + 1)
    }
  }

  const Settings = binding.Settings
  return (
    <div data-songnoi="" lang={locale}>
      <Settings
        key={epoch}
        value={draft}
        locale={locale}
        t={t}
        issues={issues}
        onChange={(candidate) => {
          setDraft(candidate)
          const parsed = parseConfig(binding.field, candidate)
          if (!parsed.ok) {
            setIssues(parsed.issues)
            return
          }
          setIssues([])
          setEmitted(parsed.config)
          props.onChange(parsed.config)
        }}
      />
    </div>
  )
}
