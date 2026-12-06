"use client"

import {
  Component,
  type SyntheticEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react"
import { type FormSchema, type Issue, validateResponse } from "@songnoi/schema"
import type { InputErrorKey, Upload } from "./define-field-ui"
import { ErrorSummary, type SummaryItem } from "./error-summary"
import type { FieldUIRegistry } from "./registry"
import { createTranslator, type Locale, type MessageKey, type MessageOverrides } from "./texts"

/** Props of `FormRenderer`. */
export interface FormRendererProps {
  /** A parsed form schema (the output of `parseFormSchema`). */
  schema: FormSchema
  /** Resolves each field `type` to its UI parts. */
  registry: FieldUIRegistry
  /** Chrome language. Default `"en"`. */
  locale?: Locale
  /** Per-locale text overrides; keys left out keep the shipped text. */
  messages?: MessageOverrides
  /** Called once per valid submit; a returned promise keeps the form busy until it settles. */
  onSubmit: (answers: Record<string, unknown>) => unknown
  /** Stores a picked file and resolves to its file ID; needed by file fields. */
  upload?: Upload
}

interface Entry {
  type: string
  value: unknown
  inputError?: InputErrorKey
}

type Field = FormSchema["fields"][number]

const FOCUSABLE = 'input:not([disabled]), select, textarea, button, [tabindex]:not([tabindex="-1"])'

// Development-only hint; plain browser ESM has no `process`, so the guard must not throw.
function warnUnsupported(type: string): void {
  if (typeof process !== "undefined" && process.env.NODE_ENV !== "production") {
    console.warn(`@songnoi/renderer: no usable field UI for type "${type}"`)
  }
}

function Notice({
  label,
  text,
  lang,
  warn,
}: {
  label: string
  text: string
  lang: string
  warn?: string
}) {
  useEffect(() => {
    if (warn !== undefined) warnUnsupported(warn)
  }, [warn])
  return (
    <div
      tabIndex={-1}
      data-sn-notice=""
      className="sn:rounded-md sn:border sn:border-amber-700 sn:p-3 sn:break-words sn:focus-visible:outline-2 sn:focus-visible:outline-offset-2 sn:focus-visible:outline-neutral-900"
    >
      <p lang={lang} className="sn:font-medium">
        {label}
      </p>
      <p>{text}</p>
    </div>
  )
}

/** Catches a throwing `Render` (React has no hook boundary), so one field never takes the form down. */
class FieldBoundary extends Component<
  { type: string; onFail: () => void; fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override componentDidCatch() {
    warnUnsupported(this.props.type)
    this.props.onFail()
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

const inputErrorKey = (error: InputErrorKey): MessageKey =>
  error === "invalid" || error === "invalid_date" ? `issue.${error}` : `input.${error}`

/** Renders `schema` with the UI parts in `registry`; validates with the same core (R3-R8). */
export function FormRenderer({
  schema,
  registry,
  locale = "en",
  messages,
  onSubmit,
  upload,
}: FormRendererProps) {
  const uid = useId()
  const t = useMemo(() => createTranslator(locale, messages), [locale, messages])
  const [values, setValues] = useState<Record<string, Entry>>({})
  // "dirty": changed, error not yet shown. "shown": error is live (blur after change, or submit).
  const [status, setStatus] = useState<Record<string, "dirty" | "shown">>({})
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())
  const [summary, setSummary] = useState<{ items: SummaryItem[] }>()
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)
  const summaryRef = useRef<HTMLDivElement>(null)

  const keyOf = (field: Field) => `${field.fieldId}:${field.type}`

  // Only entries whose field still exists with the same type count (R20, AC28).
  const answers = useMemo(() => {
    const set: Record<string, unknown> = {}
    for (const field of schema.fields) {
      const entry = values[field.fieldId]
      if (entry?.type === field.type && entry.value !== undefined) set[field.fieldId] = entry.value
    }
    return set
  }, [schema, values])
  const result = useMemo(
    () => validateResponse(schema, answers, registry.fields),
    [schema, answers, registry],
  )

  // The message to show for a field, or undefined when it is fine. A part's `inputError` wins (R7).
  const messageOf = (field: Field): string | undefined => {
    if (!registry.get(field.type) || failed.has(keyOf(field))) return t.text("input.unsupported")
    const entry = values[field.fieldId]
    if (entry?.type === field.type && entry.inputError)
      return t.text(inputErrorKey(entry.inputError))
    const issue: Issue | undefined = result.ok ? undefined : result.fields[field.fieldId]?.[0]
    return issue && t.issue(issue)
  }

  const ids = (index: number) => {
    const base = `${uid}-${String(index)}`
    return {
      input: `${base}-input`,
      label: `${base}-label`,
      help: `${base}-help`,
      error: `${base}-error`,
    }
  }

  const focusField = (fieldId: string) => {
    const wrapper = [
      ...(formRef.current?.querySelectorAll<HTMLElement>("[data-sn-field]") ?? []),
    ].find((el) => el.dataset.snField === fieldId)
    const target =
      wrapper?.querySelector<HTMLElement>(FOCUSABLE) ??
      wrapper?.querySelector<HTMLElement>("[data-sn-notice]")
    target?.focus()
  }

  useEffect(() => {
    summaryRef.current?.focus()
  }, [summary])

  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (busyRef.current) return
    const items: SummaryItem[] = []
    schema.fields.forEach((field, index) => {
      const message = messageOf(field)
      if (message === undefined) return
      items.push({
        key: field.fieldId,
        text: `${field.label}: ${message}`,
        fieldId: field.fieldId,
        href: `#${ids(index).input}`,
      })
    })
    if (!result.ok) {
      result.answerSet.forEach((issue, i) =>
        items.push({ key: `set-${String(i)}`, text: t.issue(issue) }),
      )
    }
    if (items.length > 0 || !result.ok) {
      setStatus(Object.fromEntries(schema.fields.map((field) => [field.fieldId, "shown" as const])))
      setSummary({ items })
      return
    }
    setSummary(undefined)
    const returned = onSubmit(result.answers)
    if (returned instanceof Promise) {
      busyRef.current = true
      setBusy(true)
      const done = () => {
        busyRef.current = false
        setBusy(false)
      }
      returned.then(done, done) // a rejection only ends the busy state; the host handles it (R8)
    }
  }

  return (
    <form
      ref={formRef}
      noValidate
      data-songnoi=""
      lang={locale}
      aria-busy={busy}
      aria-labelledby={`${uid}-title`}
      onSubmit={submit}
      className="sn:flex sn:flex-col sn:gap-6 sn:break-words"
    >
      <div>
        <h2
          id={`${uid}-title`}
          lang={schema.meta.language}
          className="sn:text-2xl sn:font-semibold"
        >
          {schema.meta.title}
        </h2>
        {schema.meta.description !== undefined && (
          <p lang={schema.meta.language} className="sn:mt-2 sn:whitespace-pre-line">
            {schema.meta.description}
          </p>
        )}
      </div>
      {summary && (
        <ErrorSummary
          ref={summaryRef}
          id={`${uid}-summary`}
          title={t.text("form.summary_title", { n: summary.items.length })}
          items={summary.items}
          onSelect={focusField}
        />
      )}
      {schema.fields.map((field, index) => {
        const id = ids(index)
        const binding = registry.get(field.type)
        const key = keyOf(field)
        const message = messageOf(field)
        const unsupported = !binding || failed.has(key)
        const shownMessage = !unsupported && status[field.fieldId] === "shown" ? message : undefined
        const entry = values[field.fieldId]
        const notice = (
          <Notice
            label={field.label}
            text={t.text("input.unsupported")}
            lang={schema.meta.language}
            warn={binding ? undefined : field.type}
          />
        )
        const blur = () => {
          setStatus((s) => (s[field.fieldId] === "dirty" ? { ...s, [field.fieldId]: "shown" } : s))
        }
        const describedBy = [field.help ? id.help : "", shownMessage ? id.error : ""]
          .filter(Boolean)
          .join(" ")
        const Render = binding?.Render
        return (
          <div
            key={key}
            data-sn-field={field.fieldId}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) blur()
            }}
          >
            {!Render || unsupported ? (
              notice
            ) : (
              <>
                {/* A div, not a <label>: a <label for> on a radio would select it (plan R17). */}
                <div
                  className="sn:mb-1 sn:font-medium"
                  onClick={() => {
                    focusField(field.fieldId)
                  }}
                >
                  <span id={id.label} lang={schema.meta.language}>
                    {field.label}
                  </span>
                  {field.required && (
                    <span aria-hidden="true" className="sn:ms-1 sn:text-sm sn:font-normal">
                      {t.text("form.required")}
                    </span>
                  )}
                </div>
                {field.help && (
                  <p id={id.help} lang={schema.meta.language} className="sn:mb-1 sn:text-sm">
                    {field.help}
                  </p>
                )}
                <FieldBoundary
                  type={field.type}
                  fallback={notice}
                  onFail={() => {
                    setFailed((set) => new Set(set).add(key))
                  }}
                >
                  <Render
                    fieldId={field.fieldId}
                    config={field.config}
                    value={entry?.type === field.type ? entry.value : undefined}
                    onChange={(value, inputError) => {
                      setValues((v) => ({
                        ...v,
                        [field.fieldId]: { type: field.type, value, inputError },
                      }))
                      setStatus((s) => (s[field.fieldId] ? s : { ...s, [field.fieldId]: "dirty" }))
                    }}
                    onBlur={blur}
                    locale={locale}
                    language={schema.meta.language}
                    t={t}
                    invalid={shownMessage !== undefined}
                    required={field.required}
                    ids={{
                      input: id.input,
                      label: id.label,
                      describedBy: describedBy || undefined,
                    }}
                    upload={upload}
                  />
                </FieldBoundary>
                {/* Reserves one line inline (not a class) so an error shown on blur cannot shift the next
                    control between mousedown and mouseup and swallow the click. */}
                <div
                  aria-live="polite"
                  style={{ minHeight: "1.75rem" }}
                  className="sn:mt-1 sn:text-sm sn:text-red-700"
                >
                  {shownMessage && <div id={id.error}>{shownMessage}</div>}
                </div>
              </>
            )}
          </div>
        )
      })}
      <div>
        <button
          type="submit"
          aria-disabled={busy}
          className="sn:rounded-md sn:bg-neutral-900 sn:px-4 sn:py-2 sn:text-white sn:focus-visible:outline-2 sn:focus-visible:outline-offset-2 sn:focus-visible:outline-neutral-900"
        >
          {t.text(busy ? "form.submitting" : "form.submit")}
        </button>
      </div>
    </form>
  )
}
