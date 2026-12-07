"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { signOut } from "@/modules/owner/actions"

export function SignOutButton() {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [failed, setFailed] = useState(false)

  function onClick() {
    setFailed(false)
    startTransition(async () => {
      const result = await signOut(undefined)
      // Already signed out (e.g. expired session): sign-in is still the right place.
      if (result.ok || result.error.code === "UNAUTHORIZED") router.replace("/sign-in")
      else setFailed(true)
    })
  }

  return (
    <div className="ms-auto flex flex-wrap items-center gap-3">
      <span role="alert" className="text-sm text-red-800">
        {failed ? t("admin.errors.generic") : null}
      </span>
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="rounded-md border border-neutral-400 px-3 py-1.5 text-sm disabled:opacity-60"
      >
        {pending ? t("admin.auth.signOut.pending") : t("admin.auth.signOut.button")}
      </button>
    </div>
  )
}
