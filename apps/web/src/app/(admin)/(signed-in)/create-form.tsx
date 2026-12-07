"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { createForm } from "@/modules/forms/actions"
import { TitleForm } from "./title-form"

/** Inline create (R6): lands on the new form's page. */
export function CreateForm() {
  const t = useTranslations("admin.forms.create")
  const router = useRouter()
  return (
    <TitleForm
      label={t("label")}
      hint={t("hint")}
      submit={t("submit")}
      pending={t("pending")}
      save={(title) => createForm({ title })}
      onSaved={({ id }) => {
        router.push(`/forms/${id}`)
      }}
    />
  )
}
