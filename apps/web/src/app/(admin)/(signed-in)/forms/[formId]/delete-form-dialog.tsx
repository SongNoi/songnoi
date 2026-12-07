"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useId, useRef, useTransition } from "react"
import { useForm, useWatch } from "react-hook-form"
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
  const [pending, startTransition] = useTransition()
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors },
  } = useForm({ defaultValues: { typedName: "" } })
  const typed = useWatch({ control, name: "typedName" })
  const matches = !needsName || normalize(typed) === normalize(name)

  function open() {
    reset({ typedName: "" })
    dialog.current?.showModal()
  }

  const confirm = handleSubmit(({ typedName }) => {
    startTransition(async () => {
      const result = await deleteForm({ formId, typedName: needsName ? typedName : undefined })
      if (result.ok) {
        router.replace("/")
        return
      }
      const details = (result.error.details ?? {}) as { reason?: unknown }
      const message =
        result.error.code === "NOT_FOUND"
          ? "admin.errors.notFound"
          : details.reason === "mismatch"
            ? "admin.form.delete.mismatch"
            : "admin.errors.generic"
      if (needsName && message === "admin.form.delete.mismatch") {
        setError("typedName", { type: "server", message }, { shouldFocus: true })
      } else {
        setError("root.server", { type: "server", message })
      }
    })
  })

  const fieldError = errors.typedName?.message
  const errorKey = fieldError ?? errors.root?.server?.message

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
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (matches && !pending) void confirm(event)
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
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={[`${id}-name-shown`, fieldError && `${id}-error`]
                  .filter(Boolean)
                  .join(" ")}
                {...register("typedName")}
                className="w-full rounded-md border border-neutral-600 bg-white px-3 py-2 aria-invalid:border-red-700"
              />
            </div>
          )}
          <p id={`${id}-error`} role="alert" className="text-sm text-red-800">
            {errorKey ? t(errorKey) : null}
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="rounded-md border border-neutral-600 px-4 py-2"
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
