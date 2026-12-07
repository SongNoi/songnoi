import { getTranslations } from "next-intl/server"
import { notFound } from "next/navigation"
import { getFormPage } from "@/modules/forms/queries"
import { LocalTime } from "../../../local-time"
import { requireAdminPage } from "../../../require-admin-page"
import { DeleteFormDialog } from "./delete-form-dialog"
import { PublishButton } from "./publish-button"
import { RenameForm } from "./rename-form"

/** One form: title, status, question count, rename, publish, versions and delete (R6, R10–R16). */
export default async function FormPage({ params }: { params: Promise<{ formId: string }> }) {
  const session = await requireAdminPage()
  const { formId } = await params
  const t = await getTranslations("admin")
  const form = await getFormPage(session.user.id, formId, t("forms.placeholderTitle"))
  if (!form) notFound()
  const lang = form.language ?? undefined
  return (
    <main className="space-y-8">
      <div className="space-y-2">
        <h1 lang={lang} className="text-3xl font-semibold break-words">
          {form.title}
        </h1>
        <p className="flex flex-wrap gap-x-4 text-neutral-700">
          <span>{t(`forms.status.${form.status.key}`, { version: form.status.version ?? 0 })}</span>
          {form.questionCount !== null && (
            <span>{t("form.questions", { count: form.questionCount })}</span>
          )}
        </p>
      </div>
      {form.unreadable ? (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-4">
          {t("form.rename.unreadable")}
        </p>
      ) : (
        <RenameForm formId={form.id} title={form.title} />
      )}
      <PublishButton formId={form.id} blocked={form.publishBlocked} />
      <section aria-labelledby="versions-title" className="space-y-2">
        <h2 id="versions-title" className="text-xl font-semibold">
          {t("form.versions.title")}
        </h2>
        {form.versions.length === 0 ? (
          <p className="text-neutral-700">{t("form.versions.none")}</p>
        ) : (
          <ol className="space-y-1">
            {form.versions.map((v) => (
              <li key={v.version} className="flex flex-wrap gap-x-3">
                <span className="font-medium">
                  {t("form.versions.entry", { version: v.version })}
                </span>
                <span lang={v.language ?? undefined} className="break-words">
                  {v.title}
                </span>
                <LocalTime iso={v.publishedAt.toISOString()} />
              </li>
            ))}
          </ol>
        )}
      </section>
      <DeleteFormDialog
        formId={form.id}
        name={form.confirmName}
        lang={form.confirmLanguage ?? undefined}
        needsName={form.hasVersions}
      />
    </main>
  )
}
