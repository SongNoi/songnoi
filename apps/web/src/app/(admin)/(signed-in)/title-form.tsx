"use client"

import { useTranslations } from "next-intl"
import { useId, useState, useTransition, type SubmitEvent } from "react"
import type { AppError } from "@/shared/kernel/app-error"
import type { ActionResult } from "@/shared/kernel/result"
import { submitClass } from "../auth-field"

/** The i18n key for a failed create or rename, and whether it belongs to the title input. */
export function titleErrorKey(error: AppError): { key: string; field: boolean } {
  const details = (error.details ?? {}) as { field?: unknown; reason?: unknown }
  if (error.code === "VALIDATION_FAILED" && details.field === "title") {
    const key = details.reason === "too_long" ? "tooLong" : "blank"
    return { key: `admin.forms.titleErrors.${key}`, field: true }
  }
  if (error.code === "VALIDATION_FAILED" && details.reason === "draft_unreadable") {
    return { key: "admin.form.rename.unreadable", field: false }
  }
  if (error.code === "NOT_FOUND") return { key: "admin.errors.notFound", field: false }
  return { key: "admin.errors.generic", field: false }
}

/** One labelled title input with its submit button; shared by create and rename (R6, R10, R19). */
export function TitleForm<T>({
  label,
  hint,
  submit,
  pending: pendingLabel,
  defaultValue,
  save,
  onSaved,
}: {
  label: string
  hint?: string
  submit: string
  pending: string
  defaultValue?: string
  save: (title: string) => Promise<ActionResult<T>>
  onSaved: (data: T) => void
}) {
  const t = useTranslations()
  const id = useId()
  const [error, setError] = useState<{ key: string; field: boolean } | null>(null)
  const [pending, startTransition] = useTransition()

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = (event.currentTarget.elements.namedItem("title") as HTMLInputElement).value
    // Saves a round trip; the server checks every title rule again (R6).
    if (title.trim() === "") {
      setError({ key: "admin.forms.titleErrors.blank", field: true })
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await save(title)
      if (result.ok) onSaved(result.data)
      else setError(titleErrorKey(result.error))
    })
  }

  const describedBy = [hint && `${id}-hint`, error?.field && `${id}-error`].filter(Boolean)
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-2">
      <label htmlFor={`${id}-title`} className="block text-sm font-medium">
        {label}
      </label>
      <div className="flex flex-wrap gap-3">
        <input
          id={`${id}-title`}
          name="title"
          type="text"
          defaultValue={defaultValue}
          autoComplete="off"
          aria-invalid={error?.field ? true : undefined}
          aria-describedby={describedBy.join(" ") || undefined}
          className="min-w-0 flex-1 basis-64 rounded-md border border-neutral-400 bg-white px-3 py-2 aria-invalid:border-red-700"
        />
        <button type="submit" disabled={pending} className={submitClass}>
          {pending ? pendingLabel : submit}
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-neutral-600">
          {hint}
        </p>
      )}
      {/* Always present, so the message is announced when it appears (R19). */}
      <p id={`${id}-error`} role="alert" className="text-sm text-red-800">
        {error ? t(error.key) : null}
      </p>
    </form>
  )
}
