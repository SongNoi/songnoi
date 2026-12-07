import { getTranslations } from "next-intl/server"

/** The form list (R5 lands here). Empty state only until T028 adds the list. */
export default async function FormsPage() {
  const t = await getTranslations("admin.forms")
  return (
    <main className="space-y-6">
      <h1 className="text-3xl font-semibold">{t("title")}</h1>
      <section className="rounded-lg border border-dashed border-neutral-400 p-8 text-center">
        <h2 className="text-lg font-medium">{t("empty.title")}</h2>
        <p className="mt-2 text-neutral-600">{t("empty.body")}</p>
      </section>
    </main>
  )
}
