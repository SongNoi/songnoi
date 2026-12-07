import { getTranslations } from "next-intl/server"
import Link from "next/link"
import { listForms } from "@/modules/forms/queries"
import { LocalTime } from "../local-time"
import { requireAdminPage } from "../require-admin-page"
import { CreateForm } from "./create-form"

/** The form list (R5 lands here, R9). */
export default async function FormsPage() {
  const session = await requireAdminPage()
  const t = await getTranslations("admin.forms")
  const forms = await listForms(session.user.id, t("placeholderTitle"))
  return (
    <main className="space-y-6">
      <h1 className="text-3xl font-semibold">{t("title")}</h1>
      <CreateForm />
      {forms.length === 0 ? (
        <section className="rounded-lg border border-dashed border-neutral-400 p-8 text-center">
          <h2 className="text-lg font-medium">{t("empty.title")}</h2>
          <p className="mt-2 text-neutral-600">{t("empty.body")}</p>
        </section>
      ) : (
        <ul
          aria-label={t("listLabel")}
          className="divide-y divide-neutral-200 border-y border-neutral-200"
        >
          {forms.map((form) => (
            <li key={form.id} className="space-y-1 py-4">
              {/* Never truncated: a Thai cluster must not be split (R18). */}
              <Link
                href={`/forms/${form.id}`}
                lang={form.language ?? undefined}
                className="text-lg font-medium break-words underline-offset-4 hover:underline"
              >
                {form.title}
              </Link>
              <p className="flex flex-wrap gap-x-4 text-sm text-neutral-700">
                <span>{t(`status.${form.status.key}`, { version: form.status.version ?? 0 })}</span>
                <span>
                  {t("updated")} <LocalTime iso={form.updatedAt.toISOString()} />
                </span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
