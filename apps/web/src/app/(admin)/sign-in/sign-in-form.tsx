"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useState, type SubmitEvent } from "react"
import { z } from "zod"
import { adminAuthClient } from "@/modules/auth/admin/client"
import { AlertSummary, AuthField, submitClass } from "../auth-field"

const signInInput = z.object({ email: z.email(), password: z.string().min(1) })
type Field = "email" | "password"
const FIELD_ERROR = { email: "emailInvalid", password: "passwordRequired" } as const
// shortcut: Better Auth's default window, used only if X-Retry-After is missing.
const DEFAULT_WAIT_SECONDS = 10

export function SignInForm() {
  const t = useTranslations("admin.auth.signIn")
  const tErrors = useTranslations("admin.errors")
  const router = useRouter()
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const parsed = signInInput.safeParse(Object.fromEntries(new FormData(event.currentTarget)))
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
    let retryAfter: string | null = null
    const status = await adminAuthClient.signIn
      .email(parsed.data, {
        onError: (ctx) => {
          retryAfter = ctx.response.headers.get("X-Retry-After")
        },
      })
      .then(
        (res) => res.error?.status ?? null,
        () => 0, // network failure
      )
    if (status === null) {
      router.replace("/")
      return
    }
    setPending(false)
    // One text for an unknown email and a wrong password (R5).
    if (status === 401) setFormError(t("invalidCredentials"))
    else if (status === 429)
      setFormError(t("rateLimited", { seconds: Number(retryAfter) || DEFAULT_WAIT_SECONDS }))
    else setFormError(tErrors("generic"))
  }

  const messages = [...Object.values(fieldErrors), ...(formError ? [formError] : [])]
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
      </AlertSummary>
      <AuthField
        id="sign-in-email"
        name="email"
        type="email"
        autoComplete="email"
        label={t("email")}
        error={fieldErrors.email}
      />
      <AuthField
        id="sign-in-password"
        name="password"
        type="password"
        autoComplete="current-password"
        label={t("password")}
        error={fieldErrors.password}
      />
      <button type="submit" disabled={pending} className={submitClass}>
        {pending ? t("submitting") : t("submit")}
      </button>
    </form>
  )
}
