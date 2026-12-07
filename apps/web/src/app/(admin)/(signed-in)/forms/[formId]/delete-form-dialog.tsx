"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useId, useRef, useState, useTransition } from "react"
import { deleteForm } from "@/modules/forms/actions"

// Same rule as the domain's normalizeName (R11), inlined: UI does not import domain.
const normalize = (s: string) => s.trim().normalize("NFC")

/**
 * Delete confirmation (R11, R19): a native modal <dialog>, which moves focus in, closes on Escape
 * and returns focus to the trigger. A form with versions needs its name typed; the server checks
 * again.
 */
export function DeleteFormDialog({
  formId,
  name,
  lang,
  needsName,
}: {
  formId: string
  name: string
  lang?: string
  needsName: boolean
}) {
  const t = useTranslations()
  const router = useRouter()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [typed, setTyped] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const matches = !needsName || normalize(typed) === normalize(name)

  function open() {
    setTyped("")
    setError(null)
    dialog.current?.showModal()
  }

  function confirm() {
    setError(null)
    startTransition(async () => {
      const result = await deleteForm({ formId, typedName: needsName ? typed : undefined })
      if (result.ok) {
        router.replace("/")
        return
      }
      const details = (result.error.details ?? {}) as { reason?: unknown }
      setError(
        result.error.code === "NOT_FOUND"
          ? t("admin.errors.notFound")
          : details.reason === "mismatch"
            ? t("admin.form.delete.mismatch")
            : t("admin.errors.generic"),
      )
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="rounded-md border border-red-700 px-4 py-2 font-medium text-red-800"
      >
        {t("admin.form.delete.open")}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        className="m-auto w-full max-w-lg rounded-lg p-6 backdrop:bg-black/40"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (matches && !pending) confirm()
          }}
        >
          <h2 id={`${id}-title`} className="text-xl font-semibold">
            {t("admin.form.delete.title")}
          </h2>
          <p id={`${id}-name-shown`} lang={lang} className="text-lg font-semibold break-words">
            {name}
          </p>
          <p>{t("admin.form.delete.body")}</p>
          {needsName && (
            <div className="space-y-1">
              <label htmlFor={`${id}-name`} className="block text-sm font-medium">
                {t("admin.form.delete.typeName")}
              </label>
              <input
                id={`${id}-name`}
                type="text"
                autoComplete="off"
                aria-describedby={`${id}-name-shown`}
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value)
                }}
                className="w-full rounded-md border border-neutral-400 bg-white px-3 py-2"
              />
            </div>
          )}
          <p role="alert" className="text-sm text-red-800">
            {error}
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="rounded-md border border-neutral-400 px-4 py-2"
            >
              {t("admin.form.delete.cancel")}
            </button>
            <button
              type="submit"
              disabled={!matches || pending}
              className="rounded-md bg-red-800 px-4 py-2 font-medium text-white disabled:opacity-60"
            >
              {pending ? t("admin.form.delete.pending") : t("admin.form.delete.confirm")}
            </button>
          </div>
        </form>
      </dialog>
    </>
  )
}
