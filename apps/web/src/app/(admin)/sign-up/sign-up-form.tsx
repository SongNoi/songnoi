"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useState, type SubmitEvent } from "react"
import { adminAuthClient } from "@/modules/auth/admin/client"
import { ownerSignUpInput } from "@/modules/auth/admin/sign-up-input"
import { AlertSummary, AuthField, submitClass } from "../auth-field"

type Field = "name" | "email" | "password"
const FIELD_ERROR = {
  name: "nameRequired",
  email: "emailInvalid",
  password: "passwordLength",
} as const

export function SignUpForm() {
  const t = useTranslations("admin.auth.signUp")
  const tErrors = useTranslations("admin.errors")
  const router = useRouter()
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({})
  const [formError, setFormError] = useState<"closed" | "generic" | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    // The same schema as the server hook, so invalid input never reaches the server (R1).
    const parsed = ownerSignUpInput.safeParse(Object.fromEntries(new FormData(event.currentTarget)))
    if (!parsed.success) {
      const errors: Partial<Record<Field, string>> = {}
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as Field
        errors[field] = t(FIELD_ERROR[field])
      }
      setFieldErrors(errors)
      return
    }
    setFieldErrors({})
    setPending(true)
    const status = await adminAuthClient.signUp.email(parsed.data).then(
      (res) => res.error?.status ?? null,
      () => 0, // network failure
    )
    if (status === null) {
      router.replace("/")
      return
    }
    setPending(false)
    setFormError(status === 403 ? "closed" : "generic")
  }

  const messages = Object.values(fieldErrors)
  return (
    <form
      noValidate
      onSubmit={(event) => {
        void onSubmit(event)
      }}
      className="space-y-5"
    >
      <AlertSummary>
        {messages.length > 0 && (
          <ul className="list-disc space-y-1 pl-5">
            {messages.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
        {formError === "closed" && (
          <p>
            {t("closed")}{" "}
            {/* A plain link: rare path, and next/link needs the Next runtime (browser unit test). */}
            <a href="/sign-in" className="underline">
              {t("goToSignIn")}
            </a>
          </p>
        )}
        {formError === "generic" && <p>{tErrors("generic")}</p>}
      </AlertSummary>
      <AuthField
        id="sign-up-name"
        name="name"
        type="text"
        autoComplete="name"
        label={t("name")}
        error={fieldErrors.name}
      />
      <AuthField
        id="sign-up-email"
        name="email"
        type="email"
        autoComplete="email"
        label={t("email")}
        error={fieldErrors.email}
      />
      <AuthField
        id="sign-up-password"
        name="password"
        type="password"
        autoComplete="new-password"
        label={t("password")}
        hint={t("passwordHint")}
        error={fieldErrors.password}
      />
      <button type="submit" disabled={pending} className={submitClass}>
        {pending ? t("submitting") : t("submit")}
      </button>
    </form>
  )
}
