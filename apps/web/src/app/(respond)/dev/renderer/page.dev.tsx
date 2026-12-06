import { builtInFields, createFieldRegistry, parseFormSchema } from "@songnoi/schema"
import { loadMessages } from "@/i18n/messages"
import { fixtures } from "./fixtures"
import { RendererDemo } from "./renderer-demo"

// Dev-only (`*.dev.tsx` is a page extension in `next dev` only, see next.config.ts): the
// renderer's exit page (spec R18). Fixture data only; no database, no network.
export default async function RendererDevPage({
  searchParams,
}: {
  searchParams: Promise<{ locale?: string }>
}) {
  const locale = (await searchParams).locale === "th" ? "th" : "en"
  const parsed = parseFormSchema(fixtures[locale], createFieldRegistry(builtInFields))
  if (!parsed.ok) throw new Error(`dev fixture is invalid: ${JSON.stringify(parsed.issues)}`)
  const { dev } = await loadMessages(locale)
  return <RendererDemo schema={parsed.schema} locale={locale} texts={dev} />
}
