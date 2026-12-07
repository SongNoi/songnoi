"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { renameForm } from "@/modules/forms/actions"
import { TitleForm } from "../../title-form"

/** Inline rename of the draft title (R10). */
export function RenameForm({ formId, title }: { formId: string; title: string }) {
  const t = useTranslations("admin.form.rename")
  const router = useRouter()
  return (
    <TitleForm
      label={t("label")}
      submit={t("submit")}
      pending={t("pending")}
      defaultValue={title}
      save={(next) => renameForm({ formId, title: next })}
      onSaved={() => {
        router.refresh()
      }}
    />
  )
}
